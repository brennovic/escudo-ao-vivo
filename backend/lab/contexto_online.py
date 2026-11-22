"""Verificação de contexto e origem de vídeos na internet (modo experimental online).

Upgrades implementados:
1. Busca reversa visual real via Google Cloud Vision API (WEB_DETECTION) usando Base64
   direto (sem hospedar URL pública), reaproveitando GOOGLE_VISION_API_KEY ou GOOGLE_FACTCHECK_API_KEY.
2. Entidades visuais reconhecidas alimentam automaticamente o Google Fact Check e Google News
   mesmo quando o usuário não digita nenhuma descrição.
3. Transcrição com openai/whisper-base aceitando WAV extraído direto no navegador (sem ffmpeg).
4. Extrator de palavras-chave em português (remove stopwords/preenchimento) para melhorar
   drasticamente os acertos no Google Fact Check e Google News RSS.
"""
from __future__ import annotations

import base64
import json
import logging
import os
import re
import tempfile
import time
import urllib.parse
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import cv2
import httpx
import numpy as np

from lab.ia_online import (
    carregar_audio_mono_16k,
    extrair_frames_video_bytes,
    ffmpeg_disponivel,
)
from lab.textos import AVISO_FIXO

log = logging.getLogger("escudo.lab.contexto_online")

USER_AGENT = "VerazJovemLab/1.1 (https://github.com/escudo-ao-vivo; contato@verazjovem.local)"
DEFAULT_WHISPER_MODEL = "openai/whisper-base"
DEFAULT_GEMINI_MODEL = "gemini-2.5-flash"
DEFAULT_GEMINI_MODEL_RESERVA = "gemini-2.5-flash-lite"
EXT_APENAS_AUDIO = {".wav", ".mp3", ".ogg", ".m4a"}
STATUS_AFIRMACAO_VALIDOS = {"CONFIRMADO", "CONTESTADO", "FORA_DE_CONTEXTO", "SEM_FONTE"}
_whisper_pipe = None

STOPWORDS_PT = {
    "a", "o", "as", "os", "um", "uma", "uns", "umas", "de", "do", "da", "dos", "das",
    "em", "no", "na", "nos", "nas", "por", "para", "pra", "com", "sem", "sob", "sobre",
    "entre", "que", "quem", "qual", "quais", "onde", "quando", "como", "porque", "porquê",
    "mas", "porém", "então", "entao", "também", "tambem", "muito", "muita", "mais", "menos",
    "esse", "essa", "esses", "essas", "este", "esta", "isso", "isto", "aquele", "aquela",
    "aqui", "ali", "lá", "la", "agora", "hoje", "ontem", "foi", "era", "são", "sao", "está",
    "esta", "estão", "estao", "vai", "vão", "vao", "ter", "tem", "tinha", "fazer", "fez",
    "diz", "disse", "olha", "gente", "pessoal", "galera", "vídeo", "video", "foto", "imagem",
    "compartilha", "compartilhem", "urgente", "atenção", "atencao", "veja", "olhem",
    "seu", "sua", "seus", "suas", "meu", "minha", "nosso", "nossa", "dele", "dela",
    "eles", "elas", "ele", "ela", "você", "voce", "vocês", "voces", "nós", "nos",
    "não", "nao", "sim", "já", "ja", "só", "so", "até", "ate", "mesmo", "ainda",
}


def extrair_palavras_chave(texto: str, max_palavras: int = 8) -> str:
    """Limpa stopwords e preenchimentos para gerar uma query enxuta e eficaz em português."""
    if not texto or not texto.strip():
        return ""
    tokens = re.findall(r"[A-Za-zÀ-ÖØ-öø-ÿ0-9]{2,}", texto)
    selecionadas: list[str] = []
    vistas: set[str] = set()

    # 1ª passada: prioriza termos capitalizados / números / siglas (nomes próprios, locais, anos)
    for idx, tok in enumerate(tokens):
        low = tok.lower()
        if low in STOPWORDS_PT or low in vistas:
            continue
        eh_entidade = (idx > 0 and tok[0].isupper()) or tok.isupper() or any(c.isdigit() for c in tok)
        if eh_entidade:
            selecionadas.append(tok)
            vistas.add(low)
            if len(selecionadas) >= max_palavras:
                return " ".join(selecionadas)

    # 2ª passada: completa com termos relevantes na ordem original
    for tok in tokens:
        low = tok.lower()
        if low in STOPWORDS_PT or low in vistas or len(low) < 3:
            continue
        selecionadas.append(tok)
        vistas.add(low)
        if len(selecionadas) >= max_palavras:
            break

    return " ".join(selecionadas) if selecionadas else " ".join(tokens[:max_palavras])


def transcrever_audio_local(conteudo: bytes, extensao: str) -> str | None:
    """Transcreve fala em português com Whisper local (openai/whisper-base por padrão)."""
    global _whisper_pipe
    try:
        audio, sr = carregar_audio_mono_16k(conteudo, extensao)
        if audio.size < sr * 0.8:
            return None
        if _whisper_pipe is None:
            from transformers import pipeline

            modelo = os.getenv("VERAZ_WHISPER_MODEL", DEFAULT_WHISPER_MODEL)
            log.info("Carregando Whisper local para transcrição pt-BR: %s", modelo)
            _whisper_pipe = pipeline("automatic-speech-recognition", model=modelo, device=-1)
        trecho = audio[: sr * 90]
        kwargs_pipe: dict[str, Any] = {
            "generate_kwargs": {"language": "portuguese", "task": "transcribe"},
        }
        if trecho.size > sr * 30:
            kwargs_pipe["return_timestamps"] = True
        res = _whisper_pipe({"array": trecho, "sampling_rate": sr}, **kwargs_pipe)
        texto = str(res.get("text", "")).strip()
        return texto or None
    except Exception as exc:
        log.warning("Transcrição automática indisponível: %s", exc)
        return None


DEFAULT_VISION_FREE_LIMIT = 900  # Margem de segurança dentro da cota gratuita (1.000 req/mês)


def _consumir_cota_gratuita_vision() -> tuple[bool, int, int]:
    """Controla localmente o limite mensal gratuito do Cloud Vision para evitar cobranças."""
    limite = max(1, int(os.getenv("GOOGLE_VISION_FREE_LIMIT", str(DEFAULT_VISION_FREE_LIMIT))))
    mes_atual = datetime.now(timezone.utc).strftime("%Y-%m")
    arquivo_cota = Path(tempfile.gettempdir()) / "veraz_cloud_vision_quota.json"
    dados: dict[str, Any] = {"mes": mes_atual, "usado": 0}
    try:
        if arquivo_cota.is_file():
            lido = json.loads(arquivo_cota.read_text(encoding="utf-8"))
            if lido.get("mes") == mes_atual:
                dados["usado"] = int(lido.get("usado", 0))
    except Exception:
        pass

    if dados["usado"] >= limite:
        return False, dados["usado"], limite

    dados["usado"] += 1
    try:
        arquivo_cota.write_text(json.dumps(dados), encoding="utf-8")
    except Exception:
        pass
    return True, dados["usado"], limite


def consultar_google_vision_web(
    frame_bgr: np.ndarray,
    client: httpx.Client,
) -> tuple[list[dict[str, str]], list[str], str | None]:
    """Busca reversa visual via Google Cloud Vision API (WEB_DETECTION) com Base64 direto.

    Retorna (paginas_encontradas, entidades_visuais, aviso_erro_opcional).
    """
    api_key = os.getenv("GOOGLE_VISION_API_KEY", "").strip()
    if not api_key:
        return [], [], None

    permitido, usado, limite = _consumir_cota_gratuita_vision()
    if not permitido:
        return (
            [],
            [],
            f"Trava do plano gratuito atingida ({usado}/{limite} chamadas este mês). A busca continuou com Fact Check, Notícias e Wikipédia sem gerar custos.",
        )

    h, w = frame_bgr.shape[:2]
    escala = min(1.0, 640.0 / max(w, h, 1))
    redim = cv2.resize(
        frame_bgr,
        (max(1, int(w * escala)), max(1, int(h * escala))),
        interpolation=cv2.INTER_AREA,
    )
    ok, buf = cv2.imencode(".jpg", redim, [cv2.IMWRITE_JPEG_QUALITY, 82])
    if not ok:
        return [], [], None

    img_b64 = base64.b64encode(buf.tobytes()).decode("ascii")
    url = f"https://vision.googleapis.com/v1/images:annotate?key={api_key}"
    payload = {
        "requests": [
            {
                "image": {"content": img_b64},
                "features": [{"type": "WEB_DETECTION", "maxResults": 8}],
            }
        ]
    }
    resp = client.post(url, json=payload, timeout=10.0)
    if resp.status_code == 403:
        detalhe = ""
        try:
            detalhe = resp.json().get("error", {}).get("message", "")
        except Exception:
            pass
        return (
            [],
            [],
            f"Google Cloud Vision negou acesso (403: {detalhe or 'PERMISSION_DENIED'}). Confira em Credenciais se a API Key pertence ao mesmo projeto e permite Cloud Vision API sem restrição de referenciador HTTP.",
        )
    resp.raise_for_status()
    dados = resp.json()
    respostas = dados.get("responses", [])
    if not respostas:
        return [], [], None
    web = respostas[0].get("webDetection", {}) or {}

    paginas: list[dict[str, str]] = []
    urls_vistas: set[str] = set()
    for page in web.get("pagesWithMatchingImages", [])[:6]:
        page_url = str(page.get("url", "")).strip()
        if not page_url or page_url in urls_vistas:
            continue
        urls_vistas.add(page_url)
        titulo = str(page.get("pageTitle") or page_url).strip()
        titulo = re.sub(r"<[^>]+>", "", titulo)
        tipo = "correspondência exata" if page.get("fullMatchingImages") else "correspondência parcial"
        paginas.append(
            {
                "titulo": titulo,
                "url": page_url,
                "correspondencia": tipo,
            }
        )

    entidades: list[str] = []
    for guess in web.get("bestGuessLabels", []):
        lbl = str(guess.get("label", "")).strip()
        if lbl and lbl not in entidades:
            entidades.append(lbl)
    for ent in web.get("webEntities", [])[:5]:
        desc = str(ent.get("description", "")).strip()
        score = float(ent.get("score", 0.0) or 0.0)
        if desc and score >= 0.45 and desc not in entidades:
            entidades.append(desc)

    return paginas, entidades[:5], None


def consultar_google_factcheck(query: str, client: httpx.Client) -> list[dict[str, Any]]:
    """Consulta a Google Fact Check Tools API (requer GOOGLE_FACTCHECK_API_KEY)."""
    api_key = os.getenv("GOOGLE_FACTCHECK_API_KEY", "").strip()
    if not api_key or not query.strip():
        return []
    url = "https://factchecktools.googleapis.com/v1alpha1/claims:search"
    params = {
        "query": query[:200],
        "languageCode": "pt",
        "pageSize": 5,
        "key": api_key,
    }
    resp = client.get(url, params=params, timeout=8.0)
    resp.raise_for_status()
    dados = resp.json()
    saida: list[dict[str, Any]] = []
    for claim in dados.get("claims", []):
        texto_alegacao = claim.get("text", "")
        for rev in claim.get("claimReview", []):
            saida.append(
                {
                    "alegacao": texto_alegacao,
                    "avaliacao": rev.get("textualRating", "Sem classificação"),
                    "publicador": (rev.get("publisher") or {}).get("name", "Agência de checagem"),
                    "titulo": rev.get("title", texto_alegacao),
                    "data": rev.get("reviewDate") or claim.get("claimDate") or "Data não informada",
                    "url": rev.get("url", ""),
                }
            )
    return saida[:5]


def consultar_noticias_rss(query: str, client: httpx.Client) -> list[dict[str, str]]:
    """Busca matérias jornalísticas recentes e históricas no Google News RSS (sem chave de API)."""
    if not query.strip():
        return []
    q_enc = urllib.parse.quote(query[:180])
    url = f"https://news.google.com/rss/search?q={q_enc}&hl=pt-BR&gl=BR&ceid=BR:pt-419"
    resp = client.get(url, headers={"User-Agent": USER_AGENT}, timeout=8.0)
    resp.raise_for_status()

    root = ET.fromstring(resp.text)
    itens: list[dict[str, str]] = []
    for item in root.findall("./channel/item")[:6]:
        titulo = (item.findtext("title") or "").strip()
        link = (item.findtext("link") or "").strip()
        pub_date = (item.findtext("pubDate") or "Data não informada").strip()
        source_el = item.find("source")
        fonte = (source_el.text or "Notícia").strip() if source_el is not None else "Notícia"
        if titulo and link:
            itens.append(
                {
                    "titulo": titulo,
                    "fonte": fonte,
                    "data": pub_date,
                    "url": link,
                }
            )
    return itens


def consultar_wikipedia_pt(query: str, client: httpx.Client) -> list[dict[str, str]]:
    """Consulta contexto enciclopédico na Wikipedia PT (sem chave de API)."""
    if not query.strip():
        return []
    url = "https://pt.wikipedia.org/w/api.php"
    params = {
        "action": "query",
        "list": "search",
        "srsearch": query[:140],
        "srlimit": 3,
        "format": "json",
    }
    resp = client.get(url, params=params, headers={"User-Agent": USER_AGENT}, timeout=6.0)
    resp.raise_for_status()
    dados = resp.json()
    saida: list[dict[str, str]] = []
    for hit in dados.get("query", {}).get("search", []):
        titulo = str(hit.get("title", "")).strip()
        if not titulo:
            continue
        page_url = f"https://pt.wikipedia.org/wiki/{urllib.parse.quote(titulo.replace(' ', '_'))}"
        saida.append(
            {
                "titulo": titulo,
                "fonte": "Wikipedia (pt)",
                "data": str(hit.get("timestamp", ""))[:10] or "Sem data",
                "url": page_url,
            }
        )
    return saida


def gerar_miniaturas_keyframes(frames_bgr: list[np.ndarray], max_itens: int = 3) -> list[str]:
    """Gera miniaturas JPEG pequenas (base64 data URL) para o usuário ver quais cenas foram extraídas."""
    if not frames_bgr:
        return []
    indices = np.unique(np.linspace(0, len(frames_bgr) - 1, min(max_itens, len(frames_bgr)), dtype=int))
    miniaturas: list[str] = []
    for idx in indices:
        frame = frames_bgr[int(idx)]
        h, w = frame.shape[:2]
        escala = min(1.0, 240.0 / max(w, h, 1))
        thumb = cv2.resize(frame, (max(1, int(w * escala)), max(1, int(h * escala))), interpolation=cv2.INTER_AREA)
        ok, buf = cv2.imencode(".jpg", thumb, [cv2.IMWRITE_JPEG_QUALITY, 70])
        if ok:
            miniaturas.append("data:image/jpeg;base64," + base64.b64encode(buf.tobytes()).decode("ascii"))
    return miniaturas


def consultar_youtube_videos(
    query: str,
    client: httpx.Client,
    max_itens: int = 4,
) -> list[dict[str, str]]:
    """Busca vídeos originais ou relacionados no YouTube Data API v3 (10.000 unidades/dia grátis)."""
    api_key = (
        os.getenv("YOUTUBE_API_KEY", "").strip()
        or os.getenv("GOOGLE_FACTCHECK_API_KEY", "").strip()
    )
    if not api_key or not query.strip():
        return []

    params = {
        "part": "snippet",
        "q": query.strip(),
        "type": "video",
        "maxResults": str(max_itens),
        "relevanceLanguage": "pt",
        "key": api_key,
    }
    resp = client.get(
        "https://www.googleapis.com/youtube/v3/search",
        params=params,
        timeout=8.0,
    )
    if resp.status_code in (400, 403):
        # YouTube Data API v3 ainda não ativada no projeto Google Cloud — segue silenciosamente
        log.info("YouTube Data API v3 não habilitada para esta chave (HTTP %s).", resp.status_code)
        return []
    resp.raise_for_status()
    dados = resp.json()
    saida: list[dict[str, str]] = []
    for item in dados.get("items", []):
        vid = (item.get("id") or {}).get("videoId", "")
        snip = item.get("snippet") or {}
        if not vid:
            continue
        saida.append(
            {
                "titulo": str(snip.get("title") or "Vídeo no YouTube"),
                "canal": str(snip.get("channelTitle") or "YouTube"),
                "data": str(snip.get("publishedAt") or "")[:10],
                "url": f"https://www.youtube.com/watch?v={vid}",
            }
        )
    return saida


def _limpar_citacoes(texto: str) -> str:
    """Remove marcações internas [cite: 1, 2] que o grounding às vezes insere."""
    return re.sub(r"\s*\[cite:[^\]]*\]", "", texto or "").strip()


def _extrair_json_flex(texto: str) -> dict[str, Any] | None:
    """Extrai um objeto JSON da resposta do Gemini (mesmo cercado por ```json ... ```)."""
    if not texto:
        return None
    limpo = texto.strip()
    m = re.search(r"```(?:json)?\s*(\{.*?\})\s*```", limpo, flags=re.DOTALL)
    if m:
        limpo = m.group(1)
    else:
        i = limpo.find("{")
        f = limpo.rfind("}")
        if i >= 0 and f > i:
            limpo = limpo[i : f + 1]
    try:
        obj = json.loads(limpo)
        return obj if isinstance(obj, dict) else None
    except json.JSONDecodeError:
        pass

    # Recuperação defensiva se o JSON vier truncado: extrai ao menos "resumo" e "transcricao_ia"
    m_res = re.search(r'"resumo"\s*:\s*"((?:\\.|[^"\\])+)', limpo)
    m_tr = re.search(r'"transcricao_ia"\s*:\s*"((?:\\.|[^"\\])+)', limpo)
    if m_res or m_tr:
        def _unesc(s: str) -> str:
            return s.replace('\\"', '"').replace("\\n", "\n").strip()

        return {
            "resumo": _unesc(m_res.group(1)) if m_res else "",
            "transcricao_ia": _unesc(m_tr.group(1)) if m_tr else "",
            "afirmacoes": [],
        }
    return None


def _associar_fontes_por_relevancia(
    afirmacao: dict[str, Any],
    fontes_grounding: list[dict[str, str]],
) -> list[dict[str, str]]:
    """Associa URLs reais do Google Search Grounding a cada afirmação falada."""
    saida: list[dict[str, str]] = []
    vistas: set[str] = set()

    # 1. Se o modelo retornou URLs explícitas válidas (http/https), valida e mantém
    for f in afirmacao.get("fontes") or []:
        if isinstance(f, dict):
            u = str(f.get("url") or "").strip()
            t = str(f.get("titulo") or u).strip()
            if u.startswith(("http://", "https://")) and u not in vistas:
                vistas.add(u)
                saida.append({"titulo": t[:120], "url": u})
    url_simples = str(afirmacao.get("fonte_url") or "").strip()
    if url_simples.startswith(("http://", "https://")) and url_simples not in vistas:
        vistas.add(url_simples)
        titulo_simples = str(afirmacao.get("fonte_titulo") or url_simples).strip()
        saida.append({"titulo": titulo_simples[:120], "url": url_simples})

    # 2. Cruza com as fontes reais verificadas pelo Google Search Grounding
    if fontes_grounding:
        texto_alvo = " ".join(
            [
                str(afirmacao.get("fala") or ""),
                str(afirmacao.get("explicacao") or ""),
                str(afirmacao.get("fonte_titulo") or ""),
            ]
        ).lower()
        tokens_alvo = {
            tok
            for tok in re.findall(r"[a-zà-öø-ÿ0-9]{4,}", texto_alvo)
            if tok not in STOPWORDS_PT
        }
        ranqueadas: list[tuple[int, dict[str, str]]] = []
        for fg in fontes_grounding:
            if fg["url"] in vistas:
                continue
            alvo_fg = f"{fg['titulo']} {fg['url']}".lower()
            score = sum(1 for tok in tokens_alvo if tok in alvo_fg)
            if score > 0:
                ranqueadas.append((score, fg))
        ranqueadas.sort(key=lambda x: x[0], reverse=True)
        for _, fg in ranqueadas[:3]:
            vistas.add(fg["url"])
            saida.append(fg)

        # Se ainda não vinculou nenhuma fonte real, anexa até 2 principais do grounding
        if not saida:
            for fg in fontes_grounding[:2]:
                if fg["url"] not in vistas:
                    vistas.add(fg["url"])
                    saida.append(fg)

    return saida[:4]


def _chaves_gemini() -> list[str]:
    """Retorna lista deduplicada de chaves Gemini (GEMINI_API_KEYS + GEMINI_API_KEY)."""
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


def analisar_contexto_com_gemini(
    *,
    frame_bgr: np.ndarray | None,
    descricao: str,
    transcricao: str | None,
    entidades_visuais: list[str],
    client: httpx.Client,
    audio_wav_bytes: bytes | None = None,
) -> dict[str, Any] | None:
    """Usa Gemini + Google Search Grounding para identificar origem, contexto e fonte de cada afirmação falada."""
    chaves = _chaves_gemini()
    if not chaves:
        return None

    modelo_principal = os.getenv("VERAZ_GEMINI_MODEL", DEFAULT_GEMINI_MODEL).strip() or DEFAULT_GEMINI_MODEL
    modelo_reserva = os.getenv("VERAZ_GEMINI_MODEL_RESERVA", DEFAULT_GEMINI_MODEL_RESERVA).strip() or DEFAULT_GEMINI_MODEL_RESERVA
    modelos_tentar = [modelo_principal]
    if modelo_reserva and modelo_reserva not in modelos_tentar:
        modelos_tentar.append(modelo_reserva)

    partes: list[dict[str, Any]] = []

    if frame_bgr is not None and frame_bgr.size > 0:
        h, w = frame_bgr.shape[:2]
        escala = min(1.0, 512.0 / max(w, h, 1))
        redim = cv2.resize(
            frame_bgr,
            (max(1, int(w * escala)), max(1, int(h * escala))),
            interpolation=cv2.INTER_AREA,
        )
        ok, buf = cv2.imencode(".jpg", redim, [cv2.IMWRITE_JPEG_QUALITY, 80])
        if ok:
            partes.append(
                {
                    "inline_data": {
                        "mime_type": "image/jpeg",
                        "data": base64.b64encode(buf.tobytes()).decode("ascii"),
                    }
                }
            )

    # Se Whisper não transcreveu mas temos o áudio WAV (<= 6 MB), envia o áudio direto para o Gemini ouvir
    enviou_audio_gemini = False
    if not transcricao and audio_wav_bytes and len(audio_wav_bytes) <= 6 * 1024 * 1024:
        partes.append(
            {
                "inline_data": {
                    "mime_type": "audio/wav",
                    "data": base64.b64encode(audio_wav_bytes).decode("ascii"),
                }
            }
        )
        enviou_audio_gemini = True

    linhas_prompt = [
        "Você é um assistente educacional de verificação de fatos e origem do Veraz Jovem (pt-BR).",
        "Analise TUDO o que é falado no áudio/transcrição e/ou escrito na descrição (e na imagem, quando houver) e USE A BUSCA DO GOOGLE (Google Search) para:",
        "1) Descobrir a origem e o contexto verdadeiro do conteúdo;",
        "2) Separar CADA afirmação factual ou dado importante falado/citado e pesquisar a fonte oficial/jornalística/científica de cada um.",
        "Regras obrigatórias:",
        "- Responda em português claro e objetivo; nunca afirme '100% real', '100% falso' ou '100% seguro'.",
        "- Separe no máximo 4 afirmações principais (as mais importantes), com explicação curta de 1 a 2 frases.",
        "- Para cada afirmação, classifique o status em: CONFIRMADO, CONTESTADO, FORA_DE_CONTEXTO ou SEM_FONTE.",
        "- NÃO coloque URLs longas nem [cite: ...] no JSON (as URLs oficiais são anexadas automaticamente pelo sistema); informe apenas o nome curto do veículo em 'fonte_titulo' (ex.: 'Metrópoles', 'CNN Brasil', 'G1').",
        "- Devolva EXCLUSIVAMENTE um JSON válido neste formato:",
        "{",
        '  "resumo": "Resumo claro em 3 a 4 linhas sobre a origem e o contexto do conteúdo.",',
        '  "transcricao_ia": "Se recebeu áudio sem transcrição prévia, escreva aqui a transcrição literal em pt-BR; caso contrário string vazia.",',
        '  "afirmacoes": [',
        "    {",
        '      "fala": "Trecho ou afirmação específica falada/escrita",',
        '      "status": "CONFIRMADO | CONTESTADO | FORA_DE_CONTEXTO | SEM_FONTE",',
        '      "explicacao": "O que as fontes confiáveis mostram sobre essa afirmação (1 a 2 frases).",',
        '      "fonte_titulo": "Nome curto do veículo ou órgão (ex.: Metrópoles, CNN Brasil)"',
        "    }",
        "  ]",
        "}",
    ]
    if transcricao:
        linhas_prompt.append(
            f'Transcrição literal da fala do vídeo/áudio (verifique cada afirmação dita aqui): "{transcricao}"'
        )
    elif enviou_audio_gemini:
        linhas_prompt.append(
            "Áudio anexado diretamente: transcreva tudo o que é falado em 'transcricao_ia' e verifique a fonte de cada afirmação falada."
        )
    if descricao.strip():
        linhas_prompt.append(f"Descrição/legenda informada pelo usuário: {descricao.strip()}")
    if entidades_visuais:
        linhas_prompt.append(f"Entidades visuais detectadas no quadro: {', '.join(entidades_visuais[:5])}")

    partes.append({"text": "\n".join(linhas_prompt)})

    payload = {
        "contents": [{"parts": partes}],
        "tools": [{"google_search": {}}],
        "generationConfig": {
            "temperature": 0.2,
            "maxOutputTokens": 2048,
            "thinkingConfig": {"thinkingBudget": 0},
        },
    }

    dados: dict[str, Any] | None = None
    modelo_usado = modelo_principal
    ultimo_erro: str | None = None

    tentativas_gem = [(m, k) for m in modelos_tentar for k in chaves]
    for idx_t, (modelo, chave) in enumerate(tentativas_gem):
        modelo_usado = modelo
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{modelo}:generateContent?key={chave}"
        try:
            resp = client.post(url, json=payload, timeout=28.0)
        except Exception as exc:
            ultimo_erro = f"Falha de rede no Gemini ({type(exc).__name__})."
            continue

        if resp.status_code in (400, 403, 429, 500, 503):
            detalhe = ""
            try:
                detalhe = resp.json().get("error", {}).get("message", "")
            except Exception:
                pass
            ultimo_erro = f"Gemini indisponível (HTTP {resp.status_code}: {detalhe or modelo})."
            log.warning(
                "Gemini contexto %s (chave #%d) falhou (HTTP %s); tentando próxima chave/modelo.",
                modelo,
                (idx_t % len(chaves)) + 1,
                resp.status_code,
            )
            if idx_t + 1 < len(tentativas_gem) and resp.status_code in (429, 500, 503):
                time.sleep(0.3)
            continue

        resp.raise_for_status()
        dados = resp.json()
        ultimo_erro = None
        break

    if dados is None:
        return {
            "modelo": modelo_usado,
            "texto": "",
            "transcricao_ia": "",
            "afirmacoes": [],
            "fontes": [],
            "erro": ultimo_erro or "Gemini indisponível no momento.",
        }

    candidatos = dados.get("candidates") or []
    if not candidatos:
        return None
    cand = candidatos[0]
    textos = [
        str(p.get("text", "")).strip()
        for p in (cand.get("content") or {}).get("parts", [])
        if p.get("text")
    ]
    texto_bruto_resp = "\n".join(t for t in textos if t).strip()

    # Coleta todas as fontes reais verificadas pelo Google Search Grounding
    fontes: list[dict[str, str]] = []
    vistas: set[str] = set()
    grounding = cand.get("groundingMetadata") or {}
    for chunk in grounding.get("groundingChunks") or []:
        web = chunk.get("web") or {}
        link = str(web.get("uri") or "").strip()
        titulo = str(web.get("title") or link).strip()
        if link and link not in vistas:
            vistas.add(link)
            fontes.append({"titulo": titulo, "url": link})

    parsed = _extrair_json_flex(texto_bruto_resp)
    afirmacoes_saida: list[dict[str, Any]] = []
    transcricao_ia = ""
    if parsed:
        texto_final = _limpar_citacoes(str(parsed.get("resumo") or "")) or _limpar_citacoes(texto_bruto_resp)
        transcricao_ia = _limpar_citacoes(str(parsed.get("transcricao_ia") or ""))
        for af in parsed.get("afirmacoes") or []:
            if not isinstance(af, dict):
                continue
            fala = _limpar_citacoes(str(af.get("fala") or ""))
            explicacao = _limpar_citacoes(str(af.get("explicacao") or ""))
            if not fala and not explicacao:
                continue
            st = str(af.get("status") or "SEM_FONTE").strip().upper()
            if st not in STATUS_AFIRMACAO_VALIDOS:
                st = "SEM_FONTE"
            fontes_af = _associar_fontes_por_relevancia(af, fontes)
            afirmacoes_saida.append(
                {
                    "fala": fala[:320],
                    "status": st,
                    "explicacao": explicacao[:500],
                    "fontes": fontes_af,
                }
            )
    else:
        texto_final = _limpar_citacoes(texto_bruto_resp)

    if not texto_final and not fontes and not afirmacoes_saida:
        return None
    return {
        "modelo": modelo_usado,
        "texto": texto_final,
        "transcricao_ia": transcricao_ia,
        "afirmacoes": afirmacoes_saida[:10],
        "fontes": fontes[:10],
        "erro": None,
    }


def _garantir_env_carregado() -> None:
    """Garante leitura de backend/.env mesmo sem reiniciar ou sem python-dotenv."""
    env_path = Path(__file__).resolve().parents[1] / ".env"
    if not env_path.is_file():
        return
    try:
        for linha in env_path.read_text(encoding="utf-8-sig").splitlines():
            linha = linha.strip()
            if not linha or linha.startswith("#") or "=" not in linha:
                continue
            chave, valor = linha.split("=", 1)
            chave = chave.strip()
            valor = valor.strip().strip('"').strip("'")
            if chave and valor and not os.getenv(chave):
                os.environ[chave] = valor
    except Exception:
        pass


def verificar_contexto_online(
    *,
    descricao: str = "",
    conteudo_arquivo: bytes | None = None,
    extensao: str = "",
    audio_wav_bytes: bytes | None = None,
    transcrever_audio: bool = False,
    http_client: httpx.Client | None = None,
) -> dict[str, Any]:
    """Pesquisa contexto, busca reversa visual, fonte de cada afirmação falada, checagens e notícias."""
    _garantir_env_carregado()
    t0 = time.perf_counter()
    miniaturas: list[str] = []
    transcricao: str | None = None
    frames: list[np.ndarray] = []
    ext_low = (extensao or "").lower()

    if conteudo_arquivo and ext_low and ext_low not in EXT_APENAS_AUDIO:
        try:
            frames = extrair_frames_video_bytes(conteudo_arquivo, ext_low, max_frames=5)
            miniaturas = gerar_miniaturas_keyframes(frames, max_itens=3)
        except Exception as exc:
            log.warning("Falha ao extrair keyframes para contexto: %s", exc)

    wav_para_gemini: bytes | None = audio_wav_bytes
    if not wav_para_gemini and conteudo_arquivo and ext_low == ".wav":
        wav_para_gemini = conteudo_arquivo

    # Se há chave Gemini e WAV <= 6 MB, pula o Whisper local (~55s na CPU)
    # e deixa o Gemini multimodal transcrever + checar tudo em 1 chamada (~4s)!
    chaves_gem = _chaves_gemini()
    usar_audio_nativo_gemini = bool(
        transcrever_audio and chaves_gem and wav_para_gemini and len(wav_para_gemini) <= 6 * 1024 * 1024
    )

    if transcrever_audio and not usar_audio_nativo_gemini:
        if audio_wav_bytes:
            transcricao = transcrever_audio_local(audio_wav_bytes, ".wav")
        elif conteudo_arquivo and ext_low and (ext_low == ".wav" or ffmpeg_disponivel()):
            transcricao = transcrever_audio_local(conteudo_arquivo, ext_low)

    checagens: list[dict[str, Any]] = []
    noticias: list[dict[str, str]] = []
    videos_youtube: list[dict[str, str]] = []
    busca_reversa: list[dict[str, str]] = []
    entidades_visuais: list[str] = []
    analise_gemini: dict[str, Any] | None = None
    erros_fontes: list[str] = []
    frame_principal: np.ndarray | None = frames[len(frames) // 2] if frames else None

    criou_cliente = http_client is None
    client = http_client or httpx.Client(follow_redirects=True)
    try:
        # 1. Roda Cloud Vision e Gemini (áudio + imagem + busca Google) EM PARALELO
        def _rodar_vision():
            if frame_principal is None:
                return [], [], None
            return consultar_google_vision_web(frame_principal, client)

        def _rodar_gemini():
            if not (frame_principal is not None or descricao.strip() or transcricao or wav_para_gemini is not None):
                return None
            return analisar_contexto_com_gemini(
                frame_bgr=frame_principal,
                descricao=descricao,
                transcricao=transcricao,
                entidades_visuais=[],
                client=client,
                audio_wav_bytes=wav_para_gemini if transcrever_audio else None,
            )

        if criou_cliente:
            with ThreadPoolExecutor(max_workers=2) as pool:
                fut_vis = pool.submit(_rodar_vision)
                fut_gem = pool.submit(_rodar_gemini)
                try:
                    busca_reversa, entidades_visuais, aviso_vision = fut_vis.result()
                    if aviso_vision:
                        erros_fontes.append(aviso_vision)
                except Exception as exc:
                    erros_fontes.append(f"Busca reversa visual indisponível ({type(exc).__name__})")
                try:
                    analise_gemini = fut_gem.result()
                except Exception as exc:
                    erros_fontes.append(f"Análise Gemini indisponível ({type(exc).__name__})")
        else:
            try:
                busca_reversa, entidades_visuais, aviso_vision = _rodar_vision()
                if aviso_vision:
                    erros_fontes.append(aviso_vision)
            except Exception as exc:
                erros_fontes.append(f"Busca reversa visual indisponível ({type(exc).__name__})")
            try:
                analise_gemini = _rodar_gemini()
            except Exception as exc:
                erros_fontes.append(f"Análise Gemini indisponível ({type(exc).__name__})")

        if analise_gemini and analise_gemini.get("erro"):
            erros_fontes.append(str(analise_gemini["erro"]))
            analise_gemini = None
        elif analise_gemini and not transcricao and analise_gemini.get("transcricao_ia"):
            transcricao = str(analise_gemini["transcricao_ia"]).strip() or None

        texto_bruto = " ".join(part for part in (descricao.strip(), transcricao or "") if part).strip()
        if not texto_bruto and entidades_visuais:
            texto_bruto = " ".join(entidades_visuais[:3])

        termo_busca = extrair_palavras_chave(texto_bruto, max_palavras=8)

        # 2. Buscas textuais (Fact Check + YouTube + Google News) em paralelo
        if termo_busca:
            query_yt = (transcricao or termo_busca).strip()[:120]

            def _rodar_fc():
                return consultar_google_factcheck(termo_busca, client)

            def _rodar_yt():
                return consultar_youtube_videos(query_yt, client)

            def _rodar_news():
                n = consultar_noticias_rss(termo_busca, client)
                return n if n else consultar_wikipedia_pt(termo_busca, client)

            if criou_cliente:
                with ThreadPoolExecutor(max_workers=3) as pool:
                    f_fc = pool.submit(_rodar_fc)
                    f_yt = pool.submit(_rodar_yt)
                    f_nw = pool.submit(_rodar_news)
                    try:
                        checagens = f_fc.result()
                    except Exception as exc:
                        erros_fontes.append(f"Google Fact Check indisponível ({type(exc).__name__})")
                    try:
                        videos_youtube = f_yt.result()
                    except Exception as exc:
                        log.info("Busca no YouTube indisponível (%s).", type(exc).__name__)
                    try:
                        noticias = f_nw.result()
                    except Exception as exc:
                        erros_fontes.append(f"Busca de notícias indisponível ({type(exc).__name__})")
            else:
                try:
                    checagens = _rodar_fc()
                except Exception as exc:
                    erros_fontes.append(f"Google Fact Check indisponível ({type(exc).__name__})")
                try:
                    videos_youtube = _rodar_yt()
                except Exception as exc:
                    log.info("Busca no YouTube indisponível (%s).", type(exc).__name__)
                try:
                    noticias = _rodar_news()
                except Exception as exc:
                    erros_fontes.append(f"Busca de notícias indisponível ({type(exc).__name__})")
    finally:
        if criou_cliente:
            client.close()

    afirmacoes_fontes = (analise_gemini or {}).get("afirmacoes") or []
    total_fontes = (
        len(checagens)
        + len(noticias)
        + len(busca_reversa)
        + len(videos_youtube)
        + len(afirmacoes_fontes)
        + (1 if analise_gemini else 0)
    )
    if not termo_busca and not busca_reversa and not analise_gemini:
        resumo = (
            "Envie uma breve descrição do que aparece ou é dito no vídeo (ou ative a transcrição de áudio / Cloud Vision) "
            "para pesquisar checagens e notícias sobre a origem da cena."
        )
    elif total_fontes == 0 and erros_fontes:
        resumo = (
            "Não foi possível consultar todas as fontes na internet agora. "
            "Na dúvida, não compartilhe o vídeo antes de verificar em veículos confiáveis."
        )
    elif total_fontes == 0:
        resumo = (
            "Nenhuma checagem, correspondência visual ou notícia foi encontrada para esses termos. "
            "Tente descrever quem aparece, o lugar ou a frase principal dita no vídeo."
        )
    else:
        partes_resumo = []
        if afirmacoes_fontes:
            partes_resumo.append(f"{len(afirmacoes_fontes)} afirmação(ões) checada(s) com fonte")
        if busca_reversa:
            partes_resumo.append(f"{len(busca_reversa)} página(s) visual(is)")
        if videos_youtube:
            partes_resumo.append(f"{len(videos_youtube)} vídeo(s) no YouTube")
        if checagens:
            partes_resumo.append(f"{len(checagens)} checagem(ns) de fatos")
        if noticias:
            partes_resumo.append(f"{len(noticias)} notícia(s)/referência(s)")
        resumo = (
            f"Encontramos {', '.join(partes_resumo)}. "
            "Confira as fontes originais abaixo para ver de onde veio cada informação falada."
        )

    return {
        "termo_pesquisado": termo_busca,
        "transcricao_audio": transcricao,
        "entidades_visuais": entidades_visuais,
        "keyframes_preview": miniaturas,
        "resumo": resumo,
        "afirmacoes_fontes": afirmacoes_fontes,
        "analise_gemini": analise_gemini,
        "videos_youtube": videos_youtube,
        "checagens_fatos": checagens,
        "noticias_relacionadas": noticias,
        "busca_reversa_visual": busca_reversa,
        "fontes_externas_erro": erros_fontes,
        "o_que_fazer": [
            "Confira cada afirmação falada junto à fonte original antes de acreditar ou compartilhar.",
            "Compare a data das notícias e páginas encontradas com a data em que o vídeo está circulando agora.",
            "Confirme por outro canal e use a Palavra-Segredo da família se houver pedido de dinheiro ou dados.",
        ],
        "latencia_ms": int(round((time.perf_counter() - t0) * 1000)),
        "aviso": AVISO_FIXO,
    }
