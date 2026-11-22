"""Rotas experimentais online do laboratório (IA generativa, áudio IA e checagem de contexto).

Isoladas em /api/v1/lab/online/* para não interferir no contrato P0 offline (§4.5).
"""
from __future__ import annotations

import os
from pathlib import Path
from typing import Any

from fastapi import APIRouter, File, Form, HTTPException, UploadFile

from lab.contexto_online import (
    DEFAULT_WHISPER_MODEL,
    _garantir_env_carregado,
    verificar_contexto_online,
)
from lab.ia_online import (
    DEFAULT_HF_AUDIO_MODEL_PRECISO,
    DEFAULT_HF_AUDIO_MODEL_RAPIDO,
    DEFAULT_HF_VIDEO_ENSEMBLE_MODEL,
    DEFAULT_HF_VIDEO_MODEL,
    DetectorAudioIAOnline,
    DetectorVideoIAOnline,
    carregar_audio_mono_16k,
    extrair_frames_video_bytes,
    ffmpeg_disponivel,
)

router = APIRouter(prefix="/api/v1/lab/online", tags=["laboratorio-online"])

MAX_VIDEO_BYTES = 25 * 1024 * 1024  # 25 MB
MAX_AUDIO_BYTES = 20 * 1024 * 1024  # 20 MB

EXT_VIDEO_IMG = {".mp4", ".webm", ".mov", ".jpg", ".jpeg", ".png", ".webp"}
EXT_AUDIO_VID = {".wav", ".mp3", ".ogg", ".m4a", ".mp4", ".webm"}


def _obter_detector_video() -> DetectorVideoIAOnline:
    return DetectorVideoIAOnline.get_instance()


def _obter_detector_audio(perfil: str = "preciso") -> DetectorAudioIAOnline:
    return DetectorAudioIAOnline.get_instance(perfil=perfil)


@router.get("/status")
def status_online() -> dict[str, Any]:
    """Informa quais recursos e modelos do modo experimental online estão configurados."""
    _garantir_env_carregado()
    chave_google = bool(os.getenv("GOOGLE_FACTCHECK_API_KEY", "").strip())
    chave_vision = bool(os.getenv("GOOGLE_VISION_API_KEY", "").strip())
    chave_youtube = bool(os.getenv("YOUTUBE_API_KEY", "").strip()) or chave_google
    chave_gemini = bool(os.getenv("GEMINI_API_KEY", "").strip())
    return {
        "modo": "experimental_online",
        "video_ia_modelo": os.getenv("VERAZ_HF_VIDEO_MODEL", DEFAULT_HF_VIDEO_MODEL),
        "video_ia_ensemble_modelo": os.getenv(
            "VERAZ_HF_VIDEO_ENSEMBLE_MODEL", DEFAULT_HF_VIDEO_ENSEMBLE_MODEL
        ),
        "audio_ia_modelo_preciso": os.getenv(
            "VERAZ_HF_AUDIO_MODEL", DEFAULT_HF_AUDIO_MODEL_PRECISO
        ),
        "audio_ia_modelo_rapido": os.getenv(
            "VERAZ_HF_AUDIO_MODEL_RAPIDO", DEFAULT_HF_AUDIO_MODEL_RAPIDO
        ),
        "whisper_modelo": os.getenv("VERAZ_WHISPER_MODEL", DEFAULT_WHISPER_MODEL),
        "ffmpeg_disponivel": ffmpeg_disponivel(),
        "google_factcheck_configurado": chave_google,
        "google_vision_configurado": chave_vision,
        "youtube_configurado": chave_youtube,
        "gemini_configurado": chave_gemini,
        "noticias_abertas_disponivel": True,
    }


@router.post("/analisar-video-ia")
async def analisar_video_ia(
    arquivo: UploadFile = File(...),
    usar_ensemble: bool = Form(False),
) -> dict[str, Any]:
    """Analisa se um vídeo ou imagem apresenta indícios de geração por IA (Hugging Face)."""
    ext = Path(arquivo.filename or "").suffix.lower()
    if ext not in EXT_VIDEO_IMG:
        raise HTTPException(
            status_code=415,
            detail=f"Formato não suportado ({ext or 'sem extensão'}). Use MP4, WebM, JPG ou PNG.",
        )

    conteudo = await arquivo.read()
    if not conteudo or len(conteudo) > MAX_VIDEO_BYTES:
        raise HTTPException(
            status_code=413,
            detail="Arquivo vazio ou acima do limite de 25 MB.",
        )

    try:
        frames = extrair_frames_video_bytes(conteudo, ext, max_frames=8)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    detector = _obter_detector_video()
    return detector.analisar_frames(frames, usar_ensemble=usar_ensemble)


@router.post("/analisar-audio-ia")
async def analisar_audio_ia(
    arquivo: UploadFile = File(...),
    perfil: str = Form("preciso"),
) -> dict[str, Any]:
    """Analisa se um áudio (ou faixa de áudio de vídeo) apresenta indícios de voz gerada por IA."""
    ext = Path(arquivo.filename or "").suffix.lower()
    if ext not in EXT_AUDIO_VID:
        raise HTTPException(
            status_code=415,
            detail=f"Formato não suportado ({ext or 'sem extensão'}). Use WAV, MP3, OGG ou MP4.",
        )

    conteudo = await arquivo.read()
    if not conteudo or len(conteudo) > MAX_AUDIO_BYTES:
        raise HTTPException(
            status_code=413,
            detail="Arquivo vazio ou acima do limite de 20 MB.",
        )

    try:
        audio, sr = carregar_audio_mono_16k(conteudo, ext)
    except (RuntimeError, ValueError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    perfil_norm = "rapido" if perfil == "rapido" else "preciso"
    detector = _obter_detector_audio(perfil=perfil_norm)
    return detector.analisar_audio(audio, sr)


@router.post("/verificar-contexto")
async def verificar_contexto(
    descricao: str = Form(""),
    transcrever_audio: bool = Form(False),
    arquivo: UploadFile | None = File(None),
    audio_wav: UploadFile | None = File(None),
) -> dict[str, Any]:
    """Extrai keyframes/transcrição e pesquisa busca reversa visual, checagens e notícias."""
    conteudo: bytes | None = None
    ext = ""
    if arquivo is not None and arquivo.filename:
        ext = Path(arquivo.filename).suffix.lower()
        if ext not in EXT_VIDEO_IMG and ext not in EXT_AUDIO_VID:
            raise HTTPException(
                status_code=415,
                detail=f"Formato não suportado ({ext or 'sem extensão'}).",
            )
        conteudo = await arquivo.read()
        if len(conteudo) > MAX_VIDEO_BYTES:
            raise HTTPException(
                status_code=413,
                detail="Arquivo acima do limite de 25 MB.",
            )

    audio_wav_bytes: bytes | None = None
    if audio_wav is not None and audio_wav.filename:
        audio_wav_bytes = await audio_wav.read()
        if len(audio_wav_bytes) > MAX_AUDIO_BYTES:
            raise HTTPException(
                status_code=413,
                detail="Áudio WAV extraído acima do limite de 20 MB.",
            )

    if not descricao.strip() and not conteudo and not audio_wav_bytes:
        raise HTTPException(
            status_code=422,
            detail="Informe uma descrição/alegação ou envie um arquivo de vídeo/imagem.",
        )

    return verificar_contexto_online(
        descricao=descricao,
        conteudo_arquivo=conteudo,
        extensao=ext,
        audio_wav_bytes=audio_wav_bytes,
        transcrever_audio=transcrever_audio,
    )
