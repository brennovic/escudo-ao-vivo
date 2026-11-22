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
        trecho = audio[: sr * 30]
        res = _whisper_pipe(
            {"array": trecho, "sampling_rate": sr},
            generate_kwargs={"language": "portuguese", "task": "transcribe"},
        )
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


def analisar_contexto_com_gemini(
    *,
    frame_bgr: np.ndarray | None,
    descricao: str,
    transcricao: str | None,
    entidades_visuais: list[str],
    client: httpx.Client,
) -> dict[str, Any] | None:
    """Usa Gemini + Google Search Grounding para identificar a origem e o contexto real do vídeo."""
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        return None

    modelo = os.getenv("VERAZ_GEMINI_MODEL", DEFAULT_GEMINI_MODEL).strip() or DEFAULT_GEMINI_MODEL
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

    linhas_prompt = [
        "Você é um assistente educacional de verificação de contexto do Veraz Jovem (pt-BR).",
        "Leia com atenção a transcrição da fala do vídeo (e a imagem/descrição, quando presentes) e USE A BUSCA DO GOOGLE (Google Search) para pesquisar de onde veio esse vídeo, quem fala ou criou o conteúdo original (ex.: vídeo de YouTube, criador, meme/piada fora de contexto, entrevista ou notícia antiga) e qual é o contexto verdadeiro.",
        "Regras obrigatórias: responda em português claro e objetivo (4 a 6 linhas); cite explicitamente o que a transcrição diz e o que você encontrou na busca; nunca afirme '100% real' nem '100% falso'; se não localizar a fonte exata, explique o que encontrou e oriente a confirmar por outro canal.",
    ]
    if transcricao:
        linhas_prompt.append(f"Transcrição literal da fala do vídeo (use isso como base principal da pesquisa): \"{transcricao}\"")
    if descricao.strip():
        linhas_prompt.append(f"Descrição/legenda informada pelo usuário: {descricao.strip()}")
    if entidades_visuais:
        linhas_prompt.append(f"Entidades visuais detectadas no quadro: {', '.join(entidades_visuais[:5])}")

    partes.append({"text": "\n".join(linhas_prompt)})

    url = f"https://generativelanguage.googleapis.com/v1beta/models/{modelo}:generateContent?key={api_key}"
    payload = {
        "contents": [{"parts": partes}],
        "tools": [{"google_search": {}}],
        "generationConfig": {
            "temperature": 0.2,
            "maxOutputTokens": 1800,
            "thinkingConfig": {"thinkingBudget": 256},
        },
    }
    resp = client.post(url, json=payload, timeout=20.0)
    if resp.status_code in (400, 403, 429):
        detalhe = ""
        try:
            detalhe = resp.json().get("error", {}).get("message", "")
        except Exception:
            pass
        log.warning("Gemini contexto indisponível (HTTP %s): %s", resp.status_code, detalhe)
        return {
            "modelo": modelo,
            "texto": "",
            "fontes": [],
            "erro": f"Gemini indisponível (HTTP {resp.status_code}: {detalhe or 'verifique GEMINI_API_KEY'}).",
        }
    resp.raise_for_status()
    dados = resp.json()

    candidatos = dados.get("candidates") or []
    if not candidatos:
        return None
    cand = candidatos[0]
    textos = [
        str(p.get("text", "")).strip()
        for p in (cand.get("content") or {}).get("parts", [])
        if p.get("text")
    ]
    texto_final = "\n".join(t for t in textos if t).strip()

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

    if not texto_final and not fontes:
        return None
    return {
        "modelo": modelo,
        "texto": texto_final,
        "fontes": fontes[:6],
        "erro": None,
    }


def verificar_contexto_online(
    *,
    descricao: str = "",
    conteudo_arquivo: bytes | None = None,
    extensao: str = "",
    audio_wav_bytes: bytes | None = None,
    transcrever_audio: bool = False,
    http_client: httpx.Client | None = None,
) -> dict[str, Any]:
    """Pesquisa contexto, busca reversa visual, checagens de fatos e notícias relacionadas."""
    t0 = time.perf_counter()
    miniaturas: list[str] = []
    transcricao: str | None = None
    frames: list[np.ndarray] = []

    if conteudo_arquivo and extensao:
        try:
            frames = extrair_frames_video_bytes(conteudo_arquivo, extensao, max_frames=5)
            miniaturas = gerar_miniaturas_keyframes(frames, max_itens=3)
        except Exception as exc:
            log.warning("Falha ao extrair keyframes para contexto: %s", exc)

    if transcrever_audio:
        if audio_wav_bytes:
            transcricao = transcrever_audio_local(audio_wav_bytes, ".wav")
        elif conteudo_arquivo and extensao and (extensao.lower() == ".wav" or ffmpeg_disponivel()):
            transcricao = transcrever_audio_local(conteudo_arquivo, extensao)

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
        # 1. Busca reversa visual primeiro (suas entidades visuais podem enriquecer a busca textual!)
        if frame_principal is not None:
            try:
                busca_reversa, entidades_visuais, aviso_vision = consultar_google_vision_web(
                    frame_principal, client
                )
                if aviso_vision:
                    erros_fontes.append(aviso_vision)
            except Exception as exc:
                erros_fontes.append(f"Busca reversa visual indisponível ({type(exc).__name__})")

        texto_bruto = " ".join(part for part in (descricao.strip(), transcricao or "") if part).strip()
        if not texto_bruto and entidades_visuais:
            texto_bruto = " ".join(entidades_visuais[:3])

        termo_busca = extrair_palavras_chave(texto_bruto, max_palavras=8)

        # 2. Buscas textuais (Fact Check + YouTube + Google News + Wikipedia fallback)
        if termo_busca:
            try:
                checagens = consultar_google_factcheck(termo_busca, client)
            except Exception as exc:
                erros_fontes.append(f"Google Fact Check indisponível ({type(exc).__name__})")

            try:
                # Para YouTube, prioriza trecho literal da fala transcrita quando disponível
                query_yt = (transcricao or termo_busca).strip()[:120]
                videos_youtube = consultar_youtube_videos(query_yt, client)
            except Exception as exc:
                log.info("Busca no YouTube indisponível (%s).", type(exc).__name__)

            try:
                noticias = consultar_noticias_rss(termo_busca, client)
            except Exception as exc:
                erros_fontes.append(f"Busca de notícias indisponível ({type(exc).__name__})")

            if not noticias:
                try:
                    noticias = consultar_wikipedia_pt(termo_busca, client)
                except Exception as exc:
                    erros_fontes.append(f"Wikipedia indisponível ({type(exc).__name__})")

        # 3. Síntese inteligente de origem/contexto com Gemini + Google Search (se GEMINI_API_KEY ativa)
        if frame_principal is not None or texto_bruto:
            try:
                analise_gemini = analisar_contexto_com_gemini(
                    frame_bgr=frame_principal,
                    descricao=descricao,
                    transcricao=transcricao,
                    entidades_visuais=entidades_visuais,
                    client=client,
                )
                if analise_gemini and analise_gemini.get("erro"):
                    erros_fontes.append(str(analise_gemini["erro"]))
                    analise_gemini = None
            except Exception as exc:
                erros_fontes.append(f"Análise Gemini indisponível ({type(exc).__name__})")
    finally:
        if criou_cliente:
            client.close()

    total_fontes = (
        len(checagens)
        + len(noticias)
        + len(busca_reversa)
        + len(videos_youtube)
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
        resumo = (
            f"Encontramos {len(busca_reversa)} página(s) visual(is), "
            f"{len(videos_youtube)} vídeo(s) no YouTube, "
            f"{len(checagens)} checagem(ns) de fatos e {len(noticias)} notícia(s)/referência(s). "
            "Confira as datas e os links originais abaixo para ver se o vídeo foi tirado de contexto."
        )

    return {
        "termo_pesquisado": termo_busca,
        "transcricao_audio": transcricao,
        "entidades_visuais": entidades_visuais,
        "keyframes_preview": miniaturas,
        "resumo": resumo,
        "analise_gemini": analise_gemini,
        "videos_youtube": videos_youtube,
        "checagens_fatos": checagens,
        "noticias_relacionadas": noticias,
        "busca_reversa_visual": busca_reversa,
        "fontes_externas_erro": erros_fontes,
        "o_que_fazer": [
            "Compare a data das notícias e páginas encontradas com a data em que o vídeo está circulando agora.",
            "Desconfie de vídeos antigos reaproveitados com legenda nova ou sensacionalista.",
            "Confirme por outro canal e use a Palavra-Segredo da família se houver pedido de dinheiro ou dados.",
        ],
        "latencia_ms": int(round((time.perf_counter() - t0) * 1000)),
        "aviso": AVISO_FIXO,
    }
