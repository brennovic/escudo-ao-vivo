"""Rotas do laboratório didático de IA (contrato TARGET_ARCHITECTURE.md §4.5).

Endpoints:
- GET  /api/v1/health
- GET  /api/v1/lab/amostras
- POST /api/v1/lab/analisar
- GET  /lab-media/{nome_arquivo}
"""
from __future__ import annotations

from typing import Any, Literal

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field, field_validator

from analyzers.custom_onnx_detector import CustomONNXDetector
from lab.session import (
    MAX_QUADROS,
    QuadroInvalidoError,
    analisar_sessao_lab,
    buscar_amostra_por_id,
    decodificar_quadro_jpeg,
    listar_amostras_autorizadas,
    resolver_arquivo_midia,
)

TransformacaoLab = Literal[
    "original",
    "compressao_forte",
    "desfoque",
    "rosto_pequeno",
]


class QuadroEntrada(BaseModel):
    imagem_jpeg_b64: str = Field(..., min_length=1)
    rosto_detectado: bool
    lado_rosto_px: float = Field(..., ge=0.0, le=10_000.0)

    @field_validator("imagem_jpeg_b64")
    @classmethod
    def validar_quadro_jpeg(cls, valor: str) -> str:
        # Valida formato Base64, cabeçalho JPEG e limite <= 200 kB sem gravar em disco.
        try:
            decodificar_quadro_jpeg(valor)
        except QuadroInvalidoError as exc:
            raise ValueError(str(exc)) from exc
        return valor


class AnalisarLabRequest(BaseModel):
    amostra_id: str = Field(..., min_length=1, max_length=120)
    transformacao: TransformacaoLab
    quadros: list[QuadroEntrada] = Field(..., min_length=1, max_length=MAX_QUADROS)


router = APIRouter(tags=["laboratorio"])


def _obter_detector() -> CustomONNXDetector:
    return CustomONNXDetector.get_instance()


@router.get("/api/v1/health")
def lab_health() -> dict[str, Any]:
    """Status do backend e integridade do modelo fp32 V2 (§4.5)."""
    detector = _obter_detector()
    return {
        "status": "ok",
        "modelo": detector.status_modelo(),
        "offline": True,
    }


@router.get("/api/v1/lab/amostras")
def listar_amostras() -> list[dict[str, str]]:
    """Lista apenas as amostras autorizadas presentes localmente."""
    return [amostra.to_public_dict() for amostra in listar_amostras_autorizadas()]


@router.post("/api/v1/lab/analisar")
def analisar_lab(payload: AnalisarLabRequest) -> dict[str, Any]:
    """Analisa quadros recortados de uma amostra autorizada em sessão isolada."""
    amostra = buscar_amostra_por_id(payload.amostra_id)
    if amostra is None:
        raise HTTPException(
            status_code=404,
            detail="Amostra autorizada não encontrada.",
        )

    quadros_decodificados: list[dict[str, Any]] = []
    try:
        for q in payload.quadros:
            img_bgr = decodificar_quadro_jpeg(q.imagem_jpeg_b64)
            quadros_decodificados.append(
                {
                    "img_bgr": img_bgr,
                    "rosto_detectado": q.rosto_detectado,
                    "lado_rosto_px": q.lado_rosto_px,
                }
            )
    except QuadroInvalidoError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    detector = _obter_detector()
    return analisar_sessao_lab(
        amostra_id=amostra.id,
        transformacao=payload.transformacao,
        quadros_decodificados=quadros_decodificados,
        detector=detector,
    )


@router.get("/lab-media/{nome_arquivo}")
def servir_midia_autorizada(nome_arquivo: str) -> FileResponse:
    """Serve somente arquivos de mídia listados nas amostras autorizadas."""
    caminho = resolver_arquivo_midia(nome_arquivo)
    if caminho is None:
        raise HTTPException(status_code=404, detail="Arquivo de mídia não encontrado.")
    return FileResponse(path=caminho)
