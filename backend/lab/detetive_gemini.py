"""Detetive Veraz: checador conversacional multimodal (Gemini + verificadores técnicos reais).

Fluxo de cada turno da conversa:
1. Extração multimodal (Gemini Visão, saída JSON): lê a print e/ou o texto e separa empresa
   alegada, e-mail do remetente, links, CNPJ, pedido principal e o que está faltando.
2. Enriquecimento técnico em paralelo (verificadores_tecnicos): BrasilAPI (CNPJ), RDAP
   (idade do domínio), DNS (MX/SPF/DMARC), analisador de links e Safe Browsing.
3. Síntese investigativa com Google Search Grounding: cruza conversa + print + resultados
   técnicos, procura o canal oficial e devolve veredito, tabela comparativa e fontes.

Sem GEMINI_API_KEY (ou se o Gemini falhar) o Detetive continua com regras locais +
verificadores técnicos, no mesmo formato de resposta.

Privacidade: nada é gravado em disco. Imagem e histórico vivem só nesta requisição; o
estado da conversa fica no navegador do usuário e some ao limpar o chat.
"""
from __future__ import annotations

import base64
import json
import logging
import os
import re
import time
from typing import Any

import httpx

from lab.verificadores_tecnicos import (
    PROVEDORES_GRATUITOS,
    extrair_indicadores_texto,
    investigar_indicadores,
    mascarar_pii,
)

log = logging.getLogger("escudo.lab.detetive")

DEFAULT_GEMINI_MODEL = "gemini-2.5-flash"
DEFAULT_GEMINI_MODEL_RESERVA = "gemini-2.5-flash-lite"
RETRY_ESPERA_S = 1.2
VEREDITOS = ("ALTO_RISCO", "ATENCAO", "COMPATIVEL_OFICIAL", "INCONCLUSIVO")
STATUS_ITEM = ("alerta", "atencao", "ok", "info")
MAX_TURNOS_HISTORICO = 12
MAX_CHARS_TURNO = 2000

AVISO_PRIVACIDADE = (
    "Dica de privacidade: risque ou não envie senhas, CPF nem fotos de documentos. "
    "Nada fica salvo no servidor."
)
AVISO_EDUCATIVO = "Análise educativa: nenhuma IA dá certeza absoluta. Na dúvida, confirme pelo canal oficial."

ACOES_PADRAO = [
    "Não responda nem clique em links da mensagem antes de confirmar.",
    "Não envie documentos, selfies, senhas ou códigos recebidos por SMS.",
    "Confirme pelo site ou telefone oficial da empresa (busque você mesmo, não use o link da mensagem).",
    "Fale com alguém do seu Círculo de Confiança antes de pagar ou enviar qualquer coisa.",
]

# Sinais de golpe em português (triagem local, sem rede). (regex, rótulo, peso)
SINAIS_LOCAIS: list[tuple[str, str, int]] = [
    (r"\btaxa\b|\buniforme\b|\bcadastro pago\b|\bpague\b|\bpagamento\b.*\bvaga\b", "cobrança de taxa", 2),
    (r"\bpix\b|\btransfer[eê]ncia\b|\bdep[oó]sito\b", "pedido de dinheiro (Pix/depósito)", 2),
    (r"\bselfie\b|\brg\b|\bdocumento\b|\bcnh\b|\bfoto do (seu )?documento\b", "pedido de documentos", 2),
    (r"\bsenha\b|\bc[oó]digo\b.*\b(sms|whats|verifica)", "pedido de senha ou código", 3),
    (r"sem entrevista|aprovad[oa] (direto|sem)|foi selecionad[oa]", "aprovação sem seleção", 2),
    (r"\burgente\b|\bagora\b|\bhoje ainda\b|\b[uú]ltim[ao]s? (vagas|horas)\b|\bprazo\b.*\bhoje\b", "pressa", 1),
    (r"n[aã]o conta|segredo|n[aã]o fala (pra|para) ningu[eé]m", "pedido de segredo", 2),
    (r"troquei de n[uú]mero|n[uú]mero novo|celular novo", "número novo", 2),
    (r"ganhe r\$|saldo|renda extra|lucro garantido|curtir v[ií]deos", "ganho fácil", 2),
]


# ---------------------------------------------------------------- utilidades


def _chaves_gemini() -> list[str]:
    brutas: list[str] = []
    lista_env = os.getenv("GEMINI_API_KEYS", "")
    if lista_env:
        brutas.extend(p.strip() for p in lista_env.split(",") if p.strip())
    unica = os.getenv("GEMINI_API_KEY", "").strip()
    if unica:
        brutas.append(unica)
    chaves: list[str] = []
    for k in brutas:
        if k not in chaves:
            chaves.append(k)
    return chaves


def _chave_gemini() -> str:
    chaves = _chaves_gemini()
    return chaves[0] if chaves else ""


def _modelo() -> str:
    return os.getenv("VERAZ_GEMINI_MODEL", DEFAULT_GEMINI_MODEL).strip() or DEFAULT_GEMINI_MODEL


# Emojis e pictogramas (o app usa ícones de linha; a IA às vezes devolve emojis).
_RE_EMOJI = re.compile(
    "[\U0001F000-\U0001FAFF☀-➿⬀-⯿⏩-⏺ℹ▶◀️‍]"
)


def sem_emoji(texto: str) -> str:
    return re.sub(r"[ \t]{2,}", " ", _RE_EMOJI.sub("", texto)).strip()


def _txt(valor: Any, limite: int = 600, limpar: bool = True) -> str:
    """Texto curto e limpo. limpar=False para o que o usuário mandou (emoji pode ser pista de golpe)."""
    if valor is None:
        return ""
    s = str(valor).strip()
    return (sem_emoji(s) if limpar else s)[:limite]


def _lista_txt(valor: Any, limite_itens: int = 6, limite_chars: int = 300) -> list[str]:
    if isinstance(valor, str):
        valor = [valor]
    if not isinstance(valor, list):
        return []
    saida = []
    for v in valor:
        s = _txt(v, limite_chars)
        if s and s not in saida:
            saida.append(s)
    return saida[:limite_itens]


def _url_valida(u: str) -> bool:
    return bool(re.match(r"^https?://[^\s]+$", u or "", re.IGNORECASE))


def reparar_json_cortado(texto: str) -> dict[str, Any] | None:
    """Recupera um JSON cortado no meio (resposta truncada): volta até o último ponto
    completo (depois de uma vírgula ou de um } / ] fechado) e fecha as chaves abertas."""
    inicio = texto.find("{")
    if inicio < 0:
        return None
    s = texto[inicio:]
    pilha: list[str] = []
    cortes: list[tuple[int, list[str]]] = []
    em_string = escape = False
    for i, ch in enumerate(s):
        if em_string:
            if escape:
                escape = False
            elif ch == "\\":
                escape = True
            elif ch == '"':
                em_string = False
            continue
        if ch == '"':
            em_string = True
        elif ch in "{[":
            pilha.append("}" if ch == "{" else "]")
        elif ch in "}]":
            if pilha:
                pilha.pop()
            cortes.append((i + 1, list(pilha)))
        elif ch == ",":
            cortes.append((i, list(pilha)))
    for pos, aberta in reversed(cortes[-40:]):
        tentativa = s[:pos].rstrip().rstrip(",") + "".join(reversed(aberta))
        try:
            obj = json.loads(tentativa)
        except json.JSONDecodeError:
            continue
        if isinstance(obj, dict):
            return obj
    return None


def extrair_json(texto: str) -> dict[str, Any] | None:
    """Acha o primeiro objeto JSON num texto (aceita bloco ```json ... ``` e JSON cortado)."""
    if not texto:
        return None
    bloco = re.search(r"```(?:json)?\s*(\{.*?\})\s*```", texto, re.DOTALL)
    candidato = bloco.group(1) if bloco else None
    if candidato is None:
        inicio = texto.find("{")
        fim = texto.rfind("}")
        if inicio < 0:
            return None
        candidato = texto[inicio : fim + 1] if fim > inicio else texto[inicio:]
    try:
        obj = json.loads(candidato)
    except json.JSONDecodeError:
        obj = reparar_json_cortado(texto)
    return obj if isinstance(obj, dict) else None


def normalizar_historico(historico: Any) -> list[dict[str, str]]:
    if not isinstance(historico, list):
        return []
    saida = []
    for turno in historico[-MAX_TURNOS_HISTORICO:]:
        if not isinstance(turno, dict):
            continue
        papel = "detetive" if turno.get("papel") == "detetive" else "usuario"
        texto = _txt(turno.get("texto"), MAX_CHARS_TURNO, limpar=False)
        if texto:
            saida.append({"papel": papel, "texto": mascarar_pii(texto) if papel == "usuario" else texto})
    return saida


def _texto_resposta_gemini(dados: dict[str, Any]) -> tuple[str, list[dict[str, str]], list[str]]:
    candidatos = dados.get("candidates") or []
    if not candidatos:
        return "", [], []
    cand = candidatos[0]
    textos = [str(p.get("text", "")) for p in (cand.get("content") or {}).get("parts", []) if p.get("text") and not p.get("thought")]
    fontes: list[dict[str, str]] = []
    vistas: set[str] = set()
    grounding = cand.get("groundingMetadata") or {}
    for chunk in grounding.get("groundingChunks") or []:
        web = chunk.get("web") or {}
        link = str(web.get("uri") or "").strip()
        titulo = _txt(web.get("title") or link, 160)
        # A busca devolve vários trechos do mesmo site: mostra cada site uma vez só.
        if link and _url_valida(link) and link not in vistas and titulo.lower() not in vistas:
            vistas.update({link, titulo.lower()})
            fontes.append({"titulo": titulo, "url": link})
    buscas = [str(q) for q in (grounding.get("webSearchQueries") or [])][:6]
    return "\n".join(textos).strip(), fontes, buscas


def _modelos_em_ordem() -> list[str]:
    reserva = os.getenv("VERAZ_GEMINI_MODEL_RESERVA", DEFAULT_GEMINI_MODEL_RESERVA).strip()
    modelos = [_modelo()]
    if reserva and reserva not in modelos:
        modelos.append(reserva)
    return modelos


def _chamar_gemini(payload: dict[str, Any], client: httpx.Client, timeout: float) -> tuple[dict[str, Any] | None, str | None]:
    """Chama o Gemini com rotação automática de chaves e fallback de modelo em 429/403/5xx."""
    erro = "Gemini indisponível."
    chaves = _chaves_gemini()
    if not chaves:
        return None, erro
    tentativas = [(m, k) for m in _modelos_em_ordem() for k in chaves]
    for i, (modelo, chave) in enumerate(tentativas):
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{modelo}:generateContent?key={chave}"
        try:
            resp = client.post(url, json=payload, timeout=timeout)
        except httpx.TimeoutException:
            erro = "Gemini demorou demais para responder."
            continue
        except httpx.HTTPError as exc:
            return None, f"Gemini indisponível ({type(exc).__name__})."
        if resp.status_code == 200:
            try:
                return resp.json(), None
            except ValueError:
                return None, "Resposta inválida do Gemini."
        detalhe = ""
        try:
            detalhe = resp.json().get("error", {}).get("message", "")
        except ValueError:
            pass
        log.warning("Gemini %s (chave #%d) HTTP %s: %s", modelo, (i % len(chaves)) + 1, resp.status_code, detalhe[:200])
        erro = f"Gemini respondeu HTTP {resp.status_code}."
        if resp.status_code not in (400, 403, 429, 500, 502, 503, 504):
            return None, erro
        if i + 1 < len(tentativas) and RETRY_ESPERA_S > 0 and resp.status_code in (429, 500, 502, 503, 504):
            time.sleep(min(0.4, RETRY_ESPERA_S))
    return None, erro


# ---------------------------------------------------------------- passo 1: extração


PROMPT_EXTRACAO = """Você é o leitor de evidências do Detetive Veraz (projeto educativo para jovens, pt-BR).
Leia a print anexada (se houver) e a mensagem do usuário. NÃO julgue ainda; só extraia fatos visíveis.
Responda SOMENTE com JSON neste formato (use "" ou [] quando não aparecer):
{
  "resumo_imagem": "1 a 3 frases: quem diz ser quem, por qual canal, o que oferece e o que pede (cite valores)",
  "tipo_mensagem": "email | whatsapp | sms | rede_social | vaga | site | outro",
  "empresa_alegada": "nome da empresa/instituição que a mensagem diz representar",
  "remetente_nome": "nome exibido do remetente",
  "email_remetente": "endereço completo com @, só se estiver visível por inteiro",
  "links": ["urls ou domínios visíveis"],
  "cnpj": "CNPJ se aparecer",
  "pedido_principal": "o que pedem que a pessoa faça (pagar, enviar documento, clicar, etc.)",
  "valores": ["valores em dinheiro citados"],
  "informacoes_faltantes": ["dados importantes que NÃO dá para ver, ex.: endereço completo do e-mail cortado"]
}
Regras: nunca copie CPF, RG, telefone pessoal, senha ou código; escreva [OCULTADO] no lugar.
Se o nome do remetente aparece mas o e-mail com @ não, deixe email_remetente vazio e cite isso em informacoes_faltantes."""


def _parte_imagem(imagem: bytes | None, mime: str) -> list[dict[str, Any]]:
    if not imagem:
        return []
    return [{"inline_data": {"mime_type": mime or "image/png", "data": base64.b64encode(imagem).decode("ascii")}}]


def extrair_evidencias_gemini(
    *, mensagem: str, imagem: bytes | None, mime: str, client: httpx.Client
) -> tuple[dict[str, Any] | None, str | None]:
    partes = _parte_imagem(imagem, mime)
    partes.append({"text": PROMPT_EXTRACAO + (f"\n\nMensagem do usuário: \"{mensagem}\"" if mensagem else "")})
    payload = {
        "contents": [{"role": "user", "parts": partes}],
        "generationConfig": {
            "temperature": 0.1,
            "maxOutputTokens": 1500,
            "responseMimeType": "application/json",
            "thinkingConfig": {"thinkingBudget": 0},
        },
    }
    dados, erro = _chamar_gemini(payload, client, timeout=25.0)
    if erro or not dados:
        return None, erro
    texto, _, _ = _texto_resposta_gemini(dados)
    obj = extrair_json(texto)
    if obj is None:
        return None, "Gemini não devolveu a extração em JSON."
    return sanear_extracao(obj), None


def sanear_extracao(obj: dict[str, Any]) -> dict[str, Any]:
    return {
        "resumo_imagem": mascarar_pii(_txt(obj.get("resumo_imagem"), 700)),
        "tipo_mensagem": _txt(obj.get("tipo_mensagem"), 30),
        "empresa_alegada": _txt(obj.get("empresa_alegada"), 120),
        "remetente_nome": _txt(obj.get("remetente_nome"), 120),
        "email_remetente": _txt(obj.get("email_remetente"), 160).lower(),
        "links": _lista_txt(obj.get("links"), 8, 300),
        "cnpj": _txt(obj.get("cnpj"), 30),
        "pedido_principal": mascarar_pii(_txt(obj.get("pedido_principal"), 300)),
        "valores": _lista_txt(obj.get("valores"), 5, 40),
        "informacoes_faltantes": _lista_txt(obj.get("informacoes_faltantes"), 5, 200),
    }


def mesclar_contexto(anterior: dict[str, Any] | None, novo: dict[str, Any] | None) -> dict[str, Any]:
    """Junta o que o Detetive já sabia (turnos anteriores) com o que acabou de ler."""
    base = sanear_extracao(anterior or {})
    if not novo:
        return base
    for chave, valor in novo.items():
        if chave == "informacoes_faltantes":
            base[chave] = valor  # o que falta é sempre o da leitura mais recente
        elif isinstance(valor, list):
            base[chave] = list(dict.fromkeys([*base.get(chave, []), *valor]))[:8]
        elif valor:
            if chave == "resumo_imagem" and base.get(chave) and valor not in base[chave]:
                base[chave] = f"{base[chave]} {valor}"[:900]
            else:
                base[chave] = valor
    return base


# ---------------------------------------------------------------- triagem local


def sinais_locais(texto: str) -> list[dict[str, Any]]:
    baixo = (texto or "").lower()
    achados = []
    for padrao, rotulo, peso in SINAIS_LOCAIS:
        if re.search(padrao, baixo):
            achados.append({"rotulo": rotulo, "peso": peso})
    return achados


def _texto_para_regras(mensagem: str, historico: list[dict[str, str]], contexto: dict[str, Any]) -> str:
    partes = [t["texto"] for t in historico if t["papel"] == "usuario"]
    partes += [mensagem, contexto.get("resumo_imagem", ""), contexto.get("pedido_principal", "")]
    return " ".join(p for p in partes if p)


def veredito_por_regras(
    *,
    mensagem: str,
    historico: list[dict[str, str]],
    contexto: dict[str, Any],
    tecnico: dict[str, Any],
) -> dict[str, Any]:
    """Veredito sem Gemini: sinais de texto + evidências técnicas (mesmo formato da IA)."""
    texto = _texto_para_regras(mensagem, historico, contexto)
    sinais = sinais_locais(texto)
    peso = sum(s["peso"] for s in sinais)
    evid = tecnico.get("evidencias", [])
    alertas = [e for e in evid if e["nivel"] == "alerta"]
    oks = [e for e in evid if e["nivel"] == "ok"]
    ind = tecnico.get("indicadores", {})

    perguntas: list[str] = []
    menciona_email = re.search(r"e-?mail|rh\b|recursos humanos", texto.lower())
    if menciona_email and not ind.get("emails"):
        perguntas.append("Qual é o endereço de e-mail completo do remetente (a parte depois do @)? Toque no nome do remetente para ver.")
    if re.search(r"vaga|emprego|aprendiz|est[aá]gio|sele[cç][aã]o", texto.lower()) and not any(
        "candidat" in t["texto"].lower() for t in historico
    ):
        perguntas.append("Você chegou a se candidatar a essa vaga em algum site oficial?")
    if not texto.strip() and not ind.get("urls"):
        perguntas.append("Me mande a print ou cole o texto da mensagem que você recebeu.")

    if peso >= 4 or (alertas and peso >= 2) or len(alertas) >= 2:
        veredito = "ALTO_RISCO"
    elif peso >= 2 or alertas:
        veredito = "ATENCAO"
    elif oks and not sinais:
        veredito = "COMPATIVEL_OFICIAL"
    else:
        veredito = "INCONCLUSIVO"

    precisa = bool(perguntas) and veredito in ("ATENCAO", "INCONCLUSIVO")
    comparacao = _comparacao_basica(contexto, tecnico, sinais)
    resumo = contexto.get("resumo_imagem") or (
        f"Li a mensagem que você mandou. Sinais encontrados: {', '.join(s['rotulo'] for s in sinais)}." if sinais
        else "Li a mensagem que você mandou e não achei sinais fortes de golpe no texto."
    )
    return {
        "status": "precisa_info" if precisa else "veredito",
        "resumo": resumo,
        "veredito": veredito,
        "perguntas_usuario": perguntas[:3],
        "comparacao": comparacao,
        "raio_x_ia": _raio_x_padrao(texto),
        "acoes_recomendadas": ACOES_PADRAO[:3] if veredito != "COMPATIVEL_OFICIAL" else [
            "Mesmo assim, confirme pelo site oficial antes de enviar dados.",
            "Nunca pague taxa para participar de seleção de emprego.",
        ],
        "fontes": [],
        "sinais_locais": [s["rotulo"] for s in sinais],
    }


def _comparacao_basica(contexto: dict[str, Any], tecnico: dict[str, Any], sinais: list[dict[str, Any]]) -> list[dict[str, str]]:
    linhas: list[dict[str, str]] = []
    empresa = contexto.get("empresa_alegada", "")
    cnpj_ok = next((c for c in tecnico.get("cnpj", []) if c.get("ok")), None)
    if empresa or cnpj_ok:
        linhas.append({
            "item": "Empresa",
            "encontrado": empresa or "—",
            "oficial": f"{cnpj_ok['razao_social']} ({cnpj_ok['situacao']})" if cnpj_ok else "Não confirmado",
            "status": "info" if cnpj_ok and cnpj_ok.get("ativa") else "atencao",
        })
    for email in tecnico.get("indicadores", {}).get("emails", [])[:2]:
        dom = email.split("@")[-1]
        gratuito = dom in PROVEDORES_GRATUITOS
        linhas.append({
            "item": "E-mail remetente",
            "encontrado": email,
            "oficial": "Empresas usam o próprio domínio" if gratuito else f"@{dom}",
            "status": "alerta" if gratuito and empresa else "atencao" if gratuito else "info",
        })
    for a in tecnico.get("urls", [])[:2]:
        linhas.append({
            "item": "Link",
            "encontrado": a.get("host") or a.get("url", ""),
            "oficial": a.get("imita_marca") or "—",
            "status": a.get("risco", "info"),
        })
    pedidos = [s["rotulo"] for s in sinais if s["rotulo"] in ("cobrança de taxa", "pedido de documentos", "pedido de dinheiro (Pix/depósito)")]
    if pedidos:
        linhas.append({
            "item": "O que pedem",
            "encontrado": ", ".join(pedidos),
            "oficial": "Seleções sérias não cobram taxa nem pedem documento por mensagem",
            "status": "alerta",
        })
    return linhas


def _raio_x_padrao(texto: str) -> str:
    baixo = (texto or "").lower()
    if re.search(r"voz|[aá]udio|liga[cç][aã]o", baixo):
        return "Golpistas usam IA para clonar vozes com poucos segundos de áudio tirado das redes. Voz parecida não prova quem está falando."
    if re.search(r"v[ií]deo|famoso|celebridade|influenciador", baixo):
        return "Vídeos com rosto de famosos podem ser montados por IA (deepfake) para vender produtos ou investimentos falsos."
    return "Com IA, golpistas escrevem textos formais sem erros e copiam logos de empresas em segundos. Texto bonito não prova que a mensagem é oficial."


# ---------------------------------------------------------------- passo 3: síntese com busca


PROMPT_SINTESE = """Você é o Detetive Veraz, investigador educativo de golpes digitais para jovens brasileiros (pt-BR, linguagem simples, frases curtas).
Use a BUSCA DO GOOGLE para achar: site oficial da empresa citada, e-mail/canal oficial de vagas ou atendimento, e alertas recentes de golpe com esse nome.
Cruze isso com a conversa, a leitura da print e os RESULTADOS TÉCNICOS REAIS abaixo (não invente dados técnicos diferentes deles).

Regras:
- Se faltar um dado essencial para decidir (ex.: e-mail completo do remetente, link, nome da empresa), use status "precisa_info" e faça no máximo 2 perguntas curtas e práticas. Não chute.
- Nunca afirme certeza absoluta: não use "100%", "com certeza", "é golpe", "é seguro". Prefira "muito provável", "sinais fortes", "compatível".
- "comparacao": compare o que veio na mensagem com o que é oficial (status: alerta | atencao | ok | info).
- "fontes": só links que você encontrou de verdade na busca.
- "raio_x_ia": 2 frases sobre como golpistas usam IA nesse tipo de fraude.
- "alerta_compartilhavel": aviso curto para mandar no grupo da família, SEM nome, telefone, CPF ou dados da vítima.
- SEJA CURTO: resumo com até 3 frases; "comparacao" com no máximo 5 linhas; cada campo da tabela com até 25 palavras; até 4 ações; até 5 fontes.

Responda SOMENTE com JSON:
{
  "status": "precisa_info | veredito",
  "resumo": "resumo claro do que a mensagem diz e do que você investigou",
  "veredito": "ALTO_RISCO | ATENCAO | COMPATIVEL_OFICIAL | INCONCLUSIVO",
  "perguntas_usuario": [],
  "comparacao": [{"item": "", "encontrado": "", "oficial": "", "status": ""}],
  "raio_x_ia": "",
  "acoes_recomendadas": [],
  "fontes": [{"titulo": "", "url": ""}],
  "alerta_compartilhavel": ""
}"""


def sintetizar_com_gemini(
    *,
    mensagem: str,
    historico: list[dict[str, str]],
    contexto: dict[str, Any],
    tecnico: dict[str, Any],
    imagem: bytes | None,
    mime: str,
    client: httpx.Client,
) -> tuple[dict[str, Any] | None, list[dict[str, str]], list[str], str | None]:
    contents: list[dict[str, Any]] = []
    for turno in historico:
        contents.append({"role": "model" if turno["papel"] == "detetive" else "user", "parts": [{"text": turno["texto"]}]})

    tecnico_resumido = {
        "evidencias": tecnico.get("evidencias", []),
        "cnpj": tecnico.get("cnpj", []),
        "rdap": tecnico.get("rdap", []),
        "dns": tecnico.get("dns", []),
        "links": [{k: a.get(k) for k in ("host", "dominio", "risco", "sinais", "imita_marca")} for a in tecnico.get("urls", [])],
        "safe_browsing": tecnico.get("safe_browsing", {}).get("ameacas", []),
    }
    partes = _parte_imagem(imagem, mime)
    partes.append({"text": "\n\n".join([
        PROMPT_SINTESE,
        f"MENSAGEM ATUAL DO USUÁRIO: \"{mensagem or '(só enviou a print)'}\"",
        "LEITURA DA PRINT/CONVERSA (acumulada): " + json.dumps(contexto, ensure_ascii=False),
        "RESULTADOS TÉCNICOS REAIS: " + json.dumps(tecnico_resumido, ensure_ascii=False)[:6000],
    ])})
    contents.append({"role": "user", "parts": partes})

    payload = {
        "contents": contents,
        "tools": [{"google_search": {}}],
        "generationConfig": {
            "temperature": 0.2,
            "maxOutputTokens": 8192,
            "thinkingConfig": {"thinkingBudget": 1024},
        },
    }
    dados, erro = _chamar_gemini(payload, client, timeout=45.0)
    if erro or not dados:
        return None, [], [], erro
    texto, fontes_grounding, buscas = _texto_resposta_gemini(dados)
    obj = extrair_json(texto)
    if obj is None:
        return None, fontes_grounding, buscas, "Gemini não devolveu o veredito em JSON."
    return obj, fontes_grounding, buscas, None


def sanear_resposta(obj: dict[str, Any], *, fallback: dict[str, Any]) -> dict[str, Any]:
    status = obj.get("status") if obj.get("status") in ("precisa_info", "veredito") else "veredito"
    veredito = str(obj.get("veredito") or "").upper().strip()
    if veredito not in VEREDITOS:
        veredito = fallback["veredito"]
    comparacao = []
    for linha in obj.get("comparacao") or []:
        if not isinstance(linha, dict):
            continue
        st = str(linha.get("status") or "info").lower()
        comparacao.append({
            "item": _txt(linha.get("item"), 60),
            "encontrado": mascarar_pii(_txt(linha.get("encontrado"), 200)),
            "oficial": _txt(linha.get("oficial"), 360),
            "status": st if st in STATUS_ITEM else "info",
        })
    fontes = []
    for f in obj.get("fontes") or []:
        if isinstance(f, dict) and _url_valida(str(f.get("url", ""))):
            fontes.append({"titulo": _txt(f.get("titulo") or f.get("url"), 160), "url": _txt(f.get("url"), 500)})
    perguntas = _lista_txt(obj.get("perguntas_usuario"), 2, 240)
    if status == "precisa_info" and not perguntas:
        status = "veredito"
    return {
        "status": status,
        "resumo": mascarar_pii(_txt(obj.get("resumo"), 900)) or fallback["resumo"],
        "veredito": veredito,
        "perguntas_usuario": perguntas,
        "comparacao": comparacao[:8] or fallback["comparacao"],
        "raio_x_ia": _txt(obj.get("raio_x_ia"), 400) or fallback["raio_x_ia"],
        "acoes_recomendadas": _lista_txt(obj.get("acoes_recomendadas"), 5, 200) or fallback["acoes_recomendadas"],
        "fontes": fontes[:6],
        "alerta_compartilhavel": mascarar_pii(_txt(obj.get("alerta_compartilhavel"), 500)),
    }


def alerta_padrao(veredito: str, contexto: dict[str, Any], sinais: list[str]) -> str:
    empresa = contexto.get("empresa_alegada") or "uma empresa"
    if veredito == "ALTO_RISCO":
        pedido = f" pedindo {', '.join(sinais[:2])}" if sinais else ""
        return (f"ALERTA Veraz Jovem: está circulando mensagem em nome de {empresa}{pedido}. "
                "Não envie dados nem pague nada. Confirme sempre no site ou telefone oficial.")
    if veredito == "ATENCAO":
        return (f"ATENÇÃO: chegou mensagem em nome de {empresa}. Antes de responder, "
                "confirme no canal oficial. Ninguém sério cobra taxa para vaga.")
    return "Dica Veraz Jovem: antes de enviar dados por mensagem, confirme no site oficial e fale com alguém de confiança."


# ---------------------------------------------------------------- orquestração


def conversar(
    *,
    mensagem: str = "",
    imagem: bytes | None = None,
    mime_imagem: str = "image/png",
    historico: Any = None,
    contexto_anterior: dict[str, Any] | None = None,
    http_client: httpx.Client | None = None,
) -> dict[str, Any]:
    """Um turno da conversa com o Detetive Veraz."""
    t0 = time.perf_counter()
    mensagem = mascarar_pii(_txt(mensagem, MAX_CHARS_TURNO, limpar=False))
    hist = normalizar_historico(historico)
    avisos: list[str] = []
    usou_gemini = False
    buscas: list[str] = []

    criou = http_client is None
    client = http_client or httpx.Client(follow_redirects=True)
    try:
        # Passo 1 — leitura multimodal
        extracao = None
        if _chave_gemini() and (imagem or mensagem):
            extracao, erro = extrair_evidencias_gemini(mensagem=mensagem, imagem=imagem, mime=mime_imagem, client=client)
            if erro:
                avisos.append(f"Leitura com IA indisponível agora: {erro}")
        elif imagem and not _chave_gemini():
            avisos.append("Sem a chave do Gemini configurada, não consigo ler a print. Cole o texto da mensagem.")
        contexto = mesclar_contexto(contexto_anterior, extracao)

        # Indicadores: texto do usuário (todos os turnos) + leitura da print
        textos_usuario = " ".join([t["texto"] for t in hist if t["papel"] == "usuario"] + [mensagem])
        ind = extrair_indicadores_texto(" ".join([
            textos_usuario, contexto.get("email_remetente", ""), " ".join(contexto.get("links", [])), contexto.get("cnpj", ""),
        ]))

        # Passo 2 — verificações técnicas reais em paralelo
        tecnico = investigar_indicadores(ind, client, empresa_alegada=contexto.get("empresa_alegada", ""))

        # Veredito de regras (fallback e base para a IA)
        base = veredito_por_regras(mensagem=mensagem, historico=hist, contexto=contexto, tecnico=tecnico)

        # Passo 3 — síntese com Google Search Grounding
        resposta = base
        fontes_grounding: list[dict[str, str]] = []
        if _chave_gemini():
            obj, fontes_grounding, buscas, erro = sintetizar_com_gemini(
                mensagem=mensagem, historico=hist, contexto=contexto, tecnico=tecnico,
                imagem=imagem, mime=mime_imagem, client=client,
            )
            if obj is not None:
                resposta = sanear_resposta(obj, fallback=base)
                usou_gemini = True
            elif erro:
                avisos.append(f"Investigação com busca na web indisponível: {erro} Usei as regras locais.")
    finally:
        if criou:
            client.close()

    # Fontes: as da busca do Google (groundingMetadata) primeiro, depois as citadas no JSON
    fontes = list(fontes_grounding)
    for f in resposta.get("fontes", []):
        if f["url"] not in {x["url"] for x in fontes} and f["titulo"].lower() not in {x["titulo"].lower() for x in fontes}:
            fontes.append(f)
    for c in tecnico.get("cnpj", []):
        if c.get("ok"):
            fontes.append({"titulo": f"BrasilAPI · CNPJ {c['cnpj']}", "url": f"https://brasilapi.com.br/api/cnpj/v1/{c['cnpj']}"})
    for r in tecnico.get("rdap", []):
        if r.get("ok") and r.get("fonte"):
            fontes.append({"titulo": f"RDAP · {r['dominio']}", "url": r["fonte"]})

    alerta = resposta.get("alerta_compartilhavel") or alerta_padrao(resposta["veredito"], contexto, base.get("sinais_locais", []))

    return {
        "status": resposta["status"],
        "resumo": resposta["resumo"],
        "veredito": resposta["veredito"],
        "perguntas_usuario": resposta["perguntas_usuario"],
        "comparacao": resposta["comparacao"],
        "evidencias_tecnicas": tecnico["evidencias"],
        "raio_x_ia": resposta["raio_x_ia"],
        "acoes_recomendadas": resposta["acoes_recomendadas"],
        "fontes": fontes[:8],
        "alerta_compartilhavel": mascarar_pii(alerta),
        "contexto": contexto,
        "indicadores": tecnico["indicadores"],
        "buscas_realizadas": buscas,
        "sinais_locais": base.get("sinais_locais", []),
        "modo": "gemini" if usou_gemini else "regras_locais",
        "avisos": avisos,
        "aviso_privacidade": AVISO_PRIVACIDADE,
        "aviso": AVISO_EDUCATIVO,
        "latencia_ms": int(round((time.perf_counter() - t0) * 1000)),
    }
