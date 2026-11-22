"""Rotas do Detetive Veraz (checador conversacional online): /api/v1/detetive/*."""
from __future__ import annotations

import json
import os
from typing import Any

from fastapi import APIRouter, File, Form, HTTPException, UploadFile

from lab.detetive_gemini import AVISO_PRIVACIDADE, DEFAULT_GEMINI_MODEL, conversar

router = APIRouter(prefix="/api/v1/detetive", tags=["detetive"])

MAX_IMAGEM_BYTES = 8 * 1024 * 1024  # 8 MB
MAX_MENSAGEM_CHARS = 4000
MAX_HISTORICO_CHARS = 40_000

# Assinaturas dos formatos aceitos (não confiamos só na extensão/Content-Type).
ASSINATURAS = (
    (b"\x89PNG\r\n\x1a\n", "image/png"),
    (b"\xff\xd8\xff", "image/jpeg"),
    (b"GIF87a", "image/gif"),
    (b"GIF89a", "image/gif"),
)


def _mime_da_imagem(conteudo: bytes) -> str | None:
    for assinatura, mime in ASSINATURAS:
        if conteudo.startswith(assinatura):
            return mime
    if conteudo[:4] == b"RIFF" and conteudo[8:12] == b"WEBP":
        return "image/webp"
    return None


def _ler_json(texto: str, campo: str, tipo: type) -> Any:
    if not texto.strip():
        return tipo()
    if len(texto) > MAX_HISTORICO_CHARS:
        raise HTTPException(status_code=413, detail=f"{campo} grande demais. Limpe a conversa e comece de novo.")
    try:
        valor = json.loads(texto)
    except json.JSONDecodeError as exc:
        raise HTTPException(status_code=422, detail=f"{campo} não é um JSON válido.") from exc
    if not isinstance(valor, tipo):
        raise HTTPException(status_code=422, detail=f"{campo} tem formato inesperado.")
    return valor


@router.get("/status")
def status_detetive() -> dict[str, Any]:
    return {
        "gemini_configurado": bool(os.getenv("GEMINI_API_KEY", "").strip()),
        "modelo": os.getenv("VERAZ_GEMINI_MODEL", DEFAULT_GEMINI_MODEL),
        "safe_browsing_configurado": bool(os.getenv("GOOGLE_SAFE_BROWSING_API_KEY", "").strip()),
        "verificadores": ["brasilapi_cnpj", "rdap", "dns_mx_spf_dmarc", "analisador_links", "google_search_grounding"],
        "limite_imagem_mb": MAX_IMAGEM_BYTES // (1024 * 1024),
        "aviso_privacidade": AVISO_PRIVACIDADE,
    }


@router.post("/conversar")
async def conversar_rota(
    mensagem: str = Form(""),
    historico_json: str = Form("[]"),
    contexto_json: str = Form("{}"),
    imagem: UploadFile | None = File(None),
) -> dict[str, Any]:
    """Um turno da conversa: texto e/ou print (até 8 MB) + histórico da sessão (só na memória)."""
    if len(mensagem) > MAX_MENSAGEM_CHARS:
        raise HTTPException(status_code=413, detail=f"Mensagem acima de {MAX_MENSAGEM_CHARS} caracteres.")

    conteudo: bytes | None = None
    mime = "image/png"
    if imagem is not None and imagem.filename:
        conteudo = await imagem.read(MAX_IMAGEM_BYTES + 1)
        if len(conteudo) > MAX_IMAGEM_BYTES:
            raise HTTPException(status_code=413, detail="Imagem acima do limite de 8 MB.")
        if not conteudo:
            conteudo = None
        else:
            detectado = _mime_da_imagem(conteudo)
            if detectado is None:
                raise HTTPException(status_code=415, detail="Envie a print em PNG, JPG, WEBP ou GIF.")
            mime = detectado

    if not mensagem.strip() and not conteudo:
        raise HTTPException(status_code=422, detail="Mande uma print ou escreva a mensagem que você recebeu.")

    historico = _ler_json(historico_json, "historico_json", list)
    contexto = _ler_json(contexto_json, "contexto_json", dict)

    return conversar(
        mensagem=mensagem,
        imagem=conteudo,
        mime_imagem=mime,
        historico=historico,
        contexto_anterior=contexto,
    )
