"""Verificadores técnicos do Detetive Veraz (só httpx + Python puro, sem chave obrigatória).

Cada função devolve um dicionário simples e NUNCA levanta exceção para quem chama:
falhas de rede viram {"ok": False, "erro": "..."} para o Detetive seguir com o que tiver.

Fontes:
- BrasilAPI (Receita Federal): https://brasilapi.com.br/api/cnpj/v1/{cnpj}
- RDAP: https://rdap.registro.br/domain/{dominio} (.br) e https://rdap.org/domain/{dominio}
- DNS-over-HTTPS do Google: https://dns.google/resolve?name=...&type=MX|TXT
- Google Safe Browsing v4 (opcional, com GOOGLE_SAFE_BROWSING_API_KEY)
"""
from __future__ import annotations

import ipaddress
import logging
import os
import re
import unicodedata
import urllib.parse
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from typing import Any

import httpx

log = logging.getLogger("escudo.lab.verificadores")

USER_AGENT = "VerazJovemDetetive/1.0 (projeto educativo)"
DIAS_DOMINIO_NOVO = 90

PROVEDORES_GRATUITOS = {
    "gmail.com", "googlemail.com", "hotmail.com", "hotmail.com.br", "outlook.com", "outlook.com.br",
    "live.com", "msn.com", "yahoo.com", "yahoo.com.br", "ymail.com", "icloud.com", "me.com",
    "bol.com.br", "uol.com.br", "terra.com.br", "ig.com.br", "protonmail.com", "proton.me",
    "gmx.com", "zoho.com", "aol.com", "mail.com", "yandex.com",
}

ENCURTADORES = {
    "bit.ly", "tinyurl.com", "t.co", "goo.gl", "ow.ly", "is.gd", "buff.ly", "cutt.ly", "rebrand.ly",
    "shorturl.at", "tiny.cc", "rb.gy", "encurtador.com.br", "abre.ai", "l1nk.dev", "s.id", "t.ly",
    "linktr.ee", "bitly.com", "shre.ink", "u.to", "v.gd", "x.gd",
}

TLDS_ALTO_RISCO = {
    "xyz", "top", "click", "link", "online", "site", "store", "shop", "buzz", "rest", "icu", "monster",
    "cyou", "cfd", "sbs", "lol", "quest", "fun", "live", "work", "info", "tk", "ml", "ga", "cf", "gq", "zip",
    "mov", "country", "kim", "loan", "win", "bid", "vip",
}

# Marcas muito imitadas em golpes no Brasil (comparação de domínio, não é lista de "confiáveis").
MARCAS_IMITADAS = {
    "amazon": "amazon.com.br", "mercadolivre": "mercadolivre.com.br", "magazineluiza": "magazineluiza.com.br",
    "magalu": "magazineluiza.com.br", "americanas": "americanas.com.br", "shopee": "shopee.com.br",
    "nubank": "nubank.com.br", "itau": "itau.com.br", "bradesco": "bradesco.com.br", "santander": "santander.com.br",
    "caixa": "caixa.gov.br", "bancodobrasil": "bb.com.br", "picpay": "picpay.com", "mercadopago": "mercadopago.com.br",
    "correios": "correios.com.br", "gov": "gov.br", "receita": "gov.br", "detran": "detran.pi.gov.br",
    "whatsapp": "whatsapp.com", "instagram": "instagram.com", "facebook": "facebook.com", "netflix": "netflix.com",
    "google": "google.com", "microsoft": "microsoft.com", "apple": "apple.com", "ifood": "ifood.com.br",
    "serasa": "serasa.com.br", "inter": "bancointer.com.br", "c6bank": "c6bank.com.br", "pagbank": "pagbank.com.br",
    "linkedin": "linkedin.com", "gupy": "gupy.io", "ciee": "ciee.org.br", "sine": "gov.br",
}

SEGUNDO_NIVEL_COMUM = {"com", "net", "org", "gov", "edu", "co", "art", "blog", "eco", "ind", "inf", "mil", "jus", "leg", "mp", "tv"}

RE_EMAIL = re.compile(r"\b[A-Za-z0-9._%+\-]+@[A-Za-z0-9](?:[A-Za-z0-9\-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9\-]+)*\.[A-Za-z]{2,24}\b")
RE_URL = re.compile(r"\b(?:https?://|www\.)[^\s<>\"')\]]+", re.IGNORECASE)
RE_DOMINIO_SOLTO = re.compile(
    r"(?<![@\w.\-])(?:[a-z0-9](?:[a-z0-9\-]{0,61}[a-z0-9])?\.)+(?:com|net|org|br|xyz|top|online|site|store|shop|info|io|app|link|click|live|me|co|vip|ly|gd|at|cc|ai|dev|id|gl|to|tk|ml|ga|cf|gq|icu|buzz|club|pro|biz|us|sbs|cfd|rest|lol)(?:\.br)?\b(?:/[^\s<>\"')\]]*)?",
    re.IGNORECASE,
)
RE_CNPJ = re.compile(r"\b\d{2}\.?\d{3}\.?\d{3}/?\d{4}-?\d{2}\b")


# ---------------------------------------------------------------- utilidades


def _sem_acento(texto: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", texto) if unicodedata.category(c) != "Mn")


def cnpj_valido(cnpj: str) -> bool:
    d = re.sub(r"\D", "", cnpj or "")
    if len(d) != 14 or d == d[0] * 14:
        return False

    def dv(base: str, pesos: list[int]) -> int:
        soma = sum(int(n) * p for n, p in zip(base, pesos))
        r = soma % 11
        return 0 if r < 2 else 11 - r

    p1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
    p2 = [6] + p1
    return dv(d[:12], p1) == int(d[12]) and dv(d[:13], p2) == int(d[13])


def dominio_registravel(host: str) -> str:
    """'vagas.rh.empresax.com.br' -> 'empresax.com.br'; 'a.b.golpe.xyz' -> 'golpe.xyz'."""
    host = (host or "").strip().lower().rstrip(".")
    if host.startswith("www."):
        host = host[4:]
    partes = [p for p in host.split(".") if p]
    if len(partes) <= 2:
        return ".".join(partes)
    if len(partes[-1]) == 2 and partes[-2] in SEGUNDO_NIVEL_COMUM:
        return ".".join(partes[-3:])
    return ".".join(partes[-2:])


def host_da_url(url: str) -> str:
    bruto = url.strip()
    if not re.match(r"^[a-z][a-z0-9+.\-]*://", bruto, re.IGNORECASE):
        bruto = "http://" + bruto
    try:
        host = urllib.parse.urlsplit(bruto).hostname or ""
    except ValueError:
        return ""
    return host.lower().rstrip(".")


def _levenshtein(a: str, b: str) -> int:
    if a == b:
        return 0
    if not a or not b:
        return max(len(a), len(b))
    anterior = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        atual = [i]
        for j, cb in enumerate(b, 1):
            atual.append(min(anterior[j] + 1, atual[j - 1] + 1, anterior[j - 1] + (ca != cb)))
        anterior = atual
    return anterior[-1]


_PARECIDAS = (("rn", "m"), ("vv", "w"), ("0", "o"), ("1", "l"), ("3", "e"), ("4", "a"), ("5", "s"), ("@", "a"))


def _trocar_parecidas(nome: str) -> str:
    for de, para in _PARECIDAS:
        nome = nome.replace(de, para)
    return nome


def _sanear_dominio(dominio: str) -> str:
    d = (dominio or "").strip().lower().rstrip(".")
    if not re.fullmatch(r"(?:[a-z0-9](?:[a-z0-9\-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}", d):
        return ""
    return d


# ---------------------------------------------------------------- extração


def extrair_indicadores_texto(texto: str) -> dict[str, list[str]]:
    """E-mails, URLs, domínios e CNPJs presentes num texto (sem duplicatas, na ordem)."""
    texto = texto or ""
    emails: list[str] = []
    for m in RE_EMAIL.finditer(texto):
        e = m.group(0).lower().strip(".")
        if e not in emails:
            emails.append(e)

    sem_emails = RE_EMAIL.sub(" ", texto)
    urls: list[str] = []
    for m in RE_URL.finditer(sem_emails):
        u = m.group(0).rstrip(".,;:!?")
        if u not in urls:
            urls.append(u)
    resto = RE_URL.sub(" ", sem_emails)
    for m in RE_DOMINIO_SOLTO.finditer(resto):
        u = m.group(0).rstrip(".,;:!?")
        if u not in urls:
            urls.append(u)

    dominios: list[str] = []
    for e in emails:
        d = _sanear_dominio(e.split("@", 1)[1])
        if d and d not in dominios:
            dominios.append(d)
    for u in urls:
        d = _sanear_dominio(dominio_registravel(host_da_url(u)))
        if d and d not in dominios:
            dominios.append(d)

    cnpjs: list[str] = []
    for m in RE_CNPJ.finditer(texto):
        d = re.sub(r"\D", "", m.group(0))
        if cnpj_valido(d) and d not in cnpjs:
            cnpjs.append(d)

    return {"emails": emails[:5], "urls": urls[:8], "dominios": dominios[:5], "cnpjs": cnpjs[:3]}


def mascarar_pii(texto: str) -> str:
    """Troca CPF, telefone pessoal e senhas por [OCULTADO]. Mantém e-mail, link e CNPJ."""
    if not texto:
        return ""
    saida = re.sub(r"(?i)\b(senha|password|pin|c[oó]digo de verifica[cç][aã]o)\s*[:=]?\s*\S+", r"\1: [OCULTADO]", texto)
    saida = re.sub(r"\b\d{3}\.\d{3}\.\d{3}-\d{2}\b", "[OCULTADO]", saida)

    def _numero(m: re.Match[str]) -> str:
        bruto = m.group(0)
        d = re.sub(r"\D", "", bruto)
        if len(d) == 14:  # CNPJ: dado da empresa, fica
            return bruto
        if len(d) == 11 and _cpf_valido(d):
            return "[OCULTADO]"
        if 10 <= len(d) <= 13 and not d.startswith(("0800", "0300", "4004", "3003")):
            return "[OCULTADO]"
        return bruto

    saida = re.sub(r"(?<![\d/])\+?\(?\d{2,3}\)?[\s.\-]?9?\d{4}[\s.\-]?\d{4}(?![\d/])|\b\d{11}\b", _numero, saida)
    return saida


def _cpf_valido(d: str) -> bool:
    if len(d) != 11 or d == d[0] * 11:
        return False
    for n in (9, 10):
        soma = sum(int(d[i]) * (n + 1 - i) for i in range(n))
        r = (soma * 10) % 11
        if (0 if r == 10 else r) != int(d[n]):
            return False
    return True


# ---------------------------------------------------------------- análise de URL (Python puro)


def analisar_url_suspeita(url: str) -> dict[str, Any]:
    """Sinais estruturais de link suspeito, sem acessar a internet."""
    host = host_da_url(url)
    sinais: list[str] = []
    pontos = 0
    if not host:
        return {"url": url, "host": "", "dominio": "", "sinais": ["Não foi possível ler o endereço do link."], "risco": "atencao"}

    registravel = dominio_registravel(host)
    partes_host = host.split(".")
    tld = partes_host[-1]

    try:
        ipaddress.ip_address(host)
        sinais.append("O link usa um número IP no lugar de um nome de site.")
        pontos += 3
    except ValueError:
        pass

    if registravel in ENCURTADORES or host in ENCURTADORES:
        sinais.append("Link encurtado: esconde o endereço verdadeiro do site.")
        pontos += 2
    if tld in TLDS_ALTO_RISCO:
        sinais.append(f"Termina em .{tld}, final muito usado em sites descartáveis de golpe.")
        pontos += 1
    subdominios = len(partes_host) - len(registravel.split("."))
    if subdominios >= 3:
        sinais.append("Tem muitos subdomínios antes do site principal (truque para parecer oficial).")
        pontos += 1
    if host.startswith("xn--") or ".xn--" in host:
        sinais.append("Usa letras especiais disfarçadas (punycode) que imitam outro site.")
        pontos += 3
    if url.lower().startswith("http://"):
        sinais.append("O link não usa conexão protegida (https).")
        pontos += 1
    if "@" in url.split("//", 1)[-1].split("/", 1)[0]:
        sinais.append("O link tem '@' no endereço, truque para esconder o site de destino.")
        pontos += 2

    # Imitação de marca: marca no subdomínio/nome, mas o site principal é outro.
    nome_principal = _sem_acento(registravel.split(".")[0]).replace("-", "")
    tokens_host = set(re.split(r"[.\-]", _sem_acento(host)))
    eh_oficial = any(registravel == o or registravel.endswith("." + o) for o in MARCAS_IMITADAS.values())
    imitada = None
    for marca, oficial in ([] if eh_oficial else MARCAS_IMITADAS.items()):
        if len(marca) < 5 or nome_principal == marca:
            continue
        if marca in tokens_host:
            imitada = (marca, oficial, "nome da marca usado fora do site oficial")
        elif _trocar_parecidas(nome_principal) == marca:
            imitada = (marca, oficial, "letras parecidas trocadas, como 'rn' no lugar de 'm'")
        elif _levenshtein(nome_principal, marca) == 1:
            imitada = (marca, oficial, "troca de uma letra")
        elif len(marca) >= 6 and nome_principal.startswith(marca):
            imitada = (marca, oficial, "marca com palavra extra colada")
        if imitada:
            break
    if imitada:
        marca, oficial, como = imitada
        sinais.append(f"Parece imitar '{marca}' ({como}). O site oficial é {oficial}.")
        pontos += 3

    risco = "alerta" if pontos >= 3 else "atencao" if pontos >= 1 else "ok"
    return {
        "url": url[:300],
        "host": host,
        "dominio": registravel,
        "sinais": sinais,
        "risco": risco,
        "imita_marca": imitada[1] if imitada else None,
    }


# ---------------------------------------------------------------- consultas online


def consultar_cnpj_brasilapi(cnpj: str, client: httpx.Client) -> dict[str, Any]:
    d = re.sub(r"\D", "", cnpj or "")
    if not cnpj_valido(d):
        return {"ok": False, "cnpj": d, "erro": "CNPJ com dígitos verificadores inválidos (número inventado ou digitado errado)."}
    try:
        resp = client.get(f"https://brasilapi.com.br/api/cnpj/v1/{d}", headers={"User-Agent": USER_AGENT}, timeout=8.0)
    except httpx.HTTPError as exc:
        return {"ok": False, "cnpj": d, "erro": f"BrasilAPI indisponível ({type(exc).__name__})."}
    if resp.status_code == 404:
        return {"ok": False, "cnpj": d, "nao_encontrado": True, "erro": "CNPJ não encontrado na Receita Federal."}
    if resp.status_code != 200:
        return {"ok": False, "cnpj": d, "erro": f"BrasilAPI respondeu HTTP {resp.status_code}."}
    try:
        j = resp.json()
    except ValueError:
        return {"ok": False, "cnpj": d, "erro": "Resposta inválida da BrasilAPI."}
    abertura = str(j.get("data_inicio_atividade") or "")
    idade_anos = None
    try:
        dt = datetime.strptime(abertura[:10], "%Y-%m-%d").replace(tzinfo=timezone.utc)
        idade_anos = round((datetime.now(timezone.utc) - dt).days / 365.25, 1)
    except ValueError:
        pass
    situacao = str(j.get("descricao_situacao_cadastral") or "").upper()
    return {
        "ok": True,
        "cnpj": d,
        "razao_social": str(j.get("razao_social") or ""),
        "nome_fantasia": str(j.get("nome_fantasia") or ""),
        "situacao": situacao or "NÃO INFORMADA",
        "ativa": situacao == "ATIVA",
        "abertura": abertura[:10],
        "idade_anos": idade_anos,
        "municipio": str(j.get("municipio") or ""),
        "uf": str(j.get("uf") or ""),
        "atividade": str(j.get("cnae_fiscal_descricao") or ""),
    }


def consultar_rdap_dominio(dominio: str, client: httpx.Client) -> dict[str, Any]:
    d = _sanear_dominio(dominio_registravel(dominio))
    if not d:
        return {"ok": False, "dominio": dominio, "erro": "Domínio inválido."}
    url = f"https://rdap.registro.br/domain/{d}" if d.endswith(".br") else f"https://rdap.org/domain/{d}"
    try:
        resp = client.get(url, headers={"User-Agent": USER_AGENT, "Accept": "application/rdap+json"}, timeout=8.0, follow_redirects=True)
    except httpx.HTTPError as exc:
        return {"ok": False, "dominio": d, "erro": f"RDAP indisponível ({type(exc).__name__})."}
    if resp.status_code == 404:
        return {"ok": False, "dominio": d, "nao_registrado": True, "erro": "Domínio não encontrado no registro (pode nem existir)."}
    if resp.status_code != 200:
        return {"ok": False, "dominio": d, "erro": f"RDAP respondeu HTTP {resp.status_code}."}
    try:
        j = resp.json()
    except ValueError:
        return {"ok": False, "dominio": d, "erro": "Resposta RDAP inválida."}
    criado = ""
    for ev in j.get("events") or []:
        if str(ev.get("eventAction", "")).lower() == "registration":
            criado = str(ev.get("eventDate") or "")
            break
    idade_dias = None
    if criado:
        try:
            dt = datetime.fromisoformat(criado.replace("Z", "+00:00"))
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            idade_dias = max(0, (datetime.now(timezone.utc) - dt).days)
        except ValueError:
            pass
    return {
        "ok": True,
        "dominio": d,
        "criado_em": criado[:10],
        "idade_dias": idade_dias,
        "recente": idade_dias is not None and idade_dias < DIAS_DOMINIO_NOVO,
        "fonte": url,
    }


def _doh(nome: str, tipo: str, client: httpx.Client) -> list[str]:
    resp = client.get(
        "https://dns.google/resolve",
        params={"name": nome, "type": tipo},
        headers={"User-Agent": USER_AGENT, "Accept": "application/dns-json"},
        timeout=6.0,
    )
    resp.raise_for_status()
    j = resp.json()
    return [str(a.get("data", "")).strip().strip('"') for a in (j.get("Answer") or []) if a.get("data")]


def consultar_dns_email(dominio: str, client: httpx.Client) -> dict[str, Any]:
    d = _sanear_dominio(dominio)
    if not d:
        return {"ok": False, "dominio": dominio, "erro": "Domínio inválido."}
    try:
        mx = _doh(d, "MX", client)
        txt = _doh(d, "TXT", client)
        dmarc_txt = _doh(f"_dmarc.{d}", "TXT", client)
    except (httpx.HTTPError, ValueError) as exc:
        return {"ok": False, "dominio": d, "erro": f"Consulta DNS indisponível ({type(exc).__name__})."}
    spf = next((t.replace('" "', "") for t in txt if t.lower().startswith("v=spf1")), "")
    dmarc = next((t.replace('" "', "") for t in dmarc_txt if t.lower().startswith("v=dmarc1")), "")
    return {
        "ok": True,
        "dominio": d,
        "mx": [m.split()[-1].rstrip(".") if " " in m else m.rstrip(".") for m in mx][:4],
        "tem_mx": bool(mx),
        "spf": spf[:200],
        "dmarc": dmarc[:200],
    }


def consultar_safe_browsing(urls: list[str], client: httpx.Client) -> dict[str, Any]:
    """Google Safe Browsing v4. Sem chave configurada devolve {"ok": False, "sem_chave": True}."""
    chave = os.getenv("GOOGLE_SAFE_BROWSING_API_KEY", "").strip()
    if not chave or not urls:
        return {"ok": False, "sem_chave": not chave, "ameacas": []}
    lista = []
    for u in urls[:10]:
        lista.append({"url": u if re.match(r"^https?://", u, re.I) else "http://" + u})
    payload = {
        "client": {"clientId": "veraz-jovem", "clientVersion": "1.0"},
        "threatInfo": {
            "threatTypes": ["MALWARE", "SOCIAL_ENGINEERING", "UNWANTED_SOFTWARE", "POTENTIALLY_HARMFUL_APPLICATION"],
            "platformTypes": ["ANY_PLATFORM"],
            "threatEntryTypes": ["URL"],
            "threatEntries": lista,
        },
    }
    try:
        resp = client.post(f"https://safebrowsing.googleapis.com/v4/threatMatches:find?key={chave}", json=payload, timeout=8.0)
    except httpx.HTTPError as exc:
        return {"ok": False, "erro": f"Safe Browsing indisponível ({type(exc).__name__}).", "ameacas": []}
    if resp.status_code != 200:
        return {"ok": False, "erro": f"Safe Browsing respondeu HTTP {resp.status_code}.", "ameacas": []}
    ameacas = [
        {"url": (m.get("threat") or {}).get("url", ""), "tipo": m.get("threatType", "")}
        for m in (resp.json().get("matches") or [])
    ]
    return {"ok": True, "ameacas": ameacas}


# ---------------------------------------------------------------- orquestração


def _evidencia(fonte: str, item: str, resumo: str, nivel: str) -> dict[str, str]:
    return {"fonte": fonte, "item": item, "resumo": resumo, "nivel": nivel}


def investigar_indicadores(
    indicadores: dict[str, list[str]],
    client: httpx.Client,
    *,
    empresa_alegada: str = "",
) -> dict[str, Any]:
    """Roda todas as checagens técnicas em paralelo e devolve dados brutos + evidências legíveis."""
    emails = indicadores.get("emails", [])[:3]
    urls = indicadores.get("urls", [])[:5]
    cnpjs = indicadores.get("cnpjs", [])[:2]

    dominios_email = []
    for e in emails:
        d = _sanear_dominio(e.split("@", 1)[-1])
        if d and d not in dominios_email:
            dominios_email.append(d)
    dominios_todos: list[str] = []
    for d in dominios_email + [dominio_registravel(host_da_url(u)) for u in urls] + indicadores.get("dominios", []):
        d = _sanear_dominio(d)
        if d and d not in dominios_todos and d not in ENCURTADORES:
            dominios_todos.append(d)
    dominios_rdap = [d for d in dominios_todos if d not in PROVEDORES_GRATUITOS][:3]
    dominios_dns = [d for d in dominios_email if d not in PROVEDORES_GRATUITOS][:2]

    analises_url = [analisar_url_suspeita(u) for u in urls]

    with ThreadPoolExecutor(max_workers=8) as pool:
        f_cnpj = [pool.submit(consultar_cnpj_brasilapi, c, client) for c in cnpjs]
        f_rdap = [pool.submit(consultar_rdap_dominio, d, client) for d in dominios_rdap]
        f_dns = [pool.submit(consultar_dns_email, d, client) for d in dominios_dns]
        f_sb = pool.submit(consultar_safe_browsing, urls, client) if urls else None
        cnpj_res = [f.result() for f in f_cnpj]
        rdap_res = [f.result() for f in f_rdap]
        dns_res = [f.result() for f in f_dns]
        sb_res = f_sb.result() if f_sb else {"ok": False, "ameacas": []}

    evidencias: list[dict[str, str]] = []

    empresa_txt = (empresa_alegada or "").strip()
    for e in emails:
        dom = e.split("@", 1)[-1]
        if dom in PROVEDORES_GRATUITOS:
            if empresa_txt:
                evidencias.append(_evidencia(
                    "Análise do e-mail", e,
                    f"Diz ser de '{empresa_txt}', mas usa e-mail gratuito (@{dom}). Empresas costumam usar o próprio domínio.",
                    "alerta",
                ))
            else:
                evidencias.append(_evidencia("Análise do e-mail", e, f"E-mail gratuito (@{dom}): qualquer pessoa cria em minutos.", "atencao"))

    for r in rdap_res:
        if r.get("ok") and r.get("idade_dias") is not None:
            if r["recente"]:
                evidencias.append(_evidencia("RDAP (registro de domínios)", r["dominio"],
                                             f"Domínio criado há só {r['idade_dias']} dia(s) ({r['criado_em']}). Sites de golpe costumam ser novos.", "alerta"))
            else:
                anos = r["idade_dias"] // 365
                tempo = f"{anos} ano(s)" if anos >= 1 else f"{r['idade_dias']} dias"
                evidencias.append(_evidencia("RDAP (registro de domínios)", r["dominio"],
                                             f"Domínio existe desde {r['criado_em']} (cerca de {tempo}).", "info"))
        elif r.get("nao_registrado"):
            evidencias.append(_evidencia("RDAP (registro de domínios)", r["dominio"], r["erro"], "alerta"))

    for r in dns_res:
        if not r.get("ok"):
            continue
        if not r["tem_mx"]:
            evidencias.append(_evidencia("DNS (MX/SPF/DMARC)", r["dominio"], "Esse domínio não tem servidor de e-mail configurado (MX): e-mails dele são estranhos.", "alerta"))
        else:
            faltando = [n for n, v in (("SPF", r["spf"]), ("DMARC", r["dmarc"])) if not v]
            if faltando:
                evidencias.append(_evidencia("DNS (MX/SPF/DMARC)", r["dominio"],
                                             f"Recebe e-mail, mas não tem {' nem '.join(faltando)} (proteções contra e-mail falsificado).", "atencao"))
            else:
                evidencias.append(_evidencia("DNS (MX/SPF/DMARC)", r["dominio"], "Domínio com e-mail configurado e proteções SPF e DMARC.", "ok"))

    for r in cnpj_res:
        if r.get("ok"):
            nivel = "info" if r["ativa"] else "alerta"
            nome = r["nome_fantasia"] or r["razao_social"]
            evidencias.append(_evidencia("BrasilAPI (Receita Federal)", r["cnpj"],
                                         f"{nome} — situação {r['situacao']}, aberta em {r['abertura']} ({r['municipio']}/{r['uf']}).", nivel))
        else:
            evidencias.append(_evidencia("BrasilAPI (Receita Federal)", r.get("cnpj", ""), r.get("erro", "CNPJ não confirmado."),
                                         "alerta" if r.get("nao_encontrado") or "inválidos" in r.get("erro", "") else "info"))

    for a in analises_url:
        if a["sinais"]:
            evidencias.append(_evidencia("Analisador de links", a["host"] or a["url"], " ".join(a["sinais"]), a["risco"]))
        else:
            evidencias.append(_evidencia("Analisador de links", a["host"], "Sem sinais estruturais de link disfarçado.", "ok"))

    for amea in sb_res.get("ameacas", []):
        evidencias.append(_evidencia("Google Safe Browsing", amea["url"], f"Link está na lista global de ameaças ({amea['tipo']}).", "alerta"))

    return {
        "indicadores": {"emails": emails, "urls": urls, "cnpjs": cnpjs, "dominios": dominios_todos},
        "cnpj": cnpj_res,
        "rdap": rdap_res,
        "dns": dns_res,
        "urls": analises_url,
        "safe_browsing": sb_res,
        "evidencias": evidencias,
    }
