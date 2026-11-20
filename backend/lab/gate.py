"""Gate de qualidade e presença de rosto para o laboratório didático.

O modelo EfficientNet-B0 V2 é superconfiante fora da distribuição (retorna 0 ou 1
até para ruído aleatório). Por isso cada quadro passa por este gate ANTES de
qualquer inferência ONNX, reaproveitando primitivas de analyzers/imaging.py.
"""
from __future__ import annotations

from collections import Counter
from dataclasses import dataclass
from typing import Any

import cv2
import numpy as np

from analyzers.imaging import _spectrum_features, to_gray

# Limiares provisórios do gate didático (calibrados para recortes faciais 256x256)
MIN_LADO_ROSTO_PX: float = 80.0
MIN_VARIANCIA_LAPLACIANO: float = 45.0
BRILHO_MIN: float = 25.0
BRILHO_MAX: float = 235.0
CONTRASTE_MIN: float = 8.0
MAX_ENERGIA_GRADE_JPEG: float = 0.25

PRIORIDADE_MOTIVOS: tuple[str, ...] = (
    "sem_rosto",
    "rosto_pequeno",
    "baixa_qualidade",
)


@dataclass(frozen=True)
class ResultadoGateQuadro:
    aprovado: bool
    motivo_reprovacao: str | None
    laplaciano_var: float
    brilho_medio: float
    contraste_std: float
    energia_grade_jpeg: float


@dataclass(frozen=True)
class ResultadoGateLote:
    aprovado: bool
    recebidos: int
    aprovados_no_gate: int
    motivo_dominante: str | None
    imagens_aprovadas: list[np.ndarray]
    diagnosticos: list[ResultadoGateQuadro]


def avaliar_quadro(
    img_bgr: np.ndarray,
    rosto_detectado: bool,
    lado_rosto_px: float,
) -> ResultadoGateQuadro:
    """Avalia um único quadro decodificado antes da inferência ONNX."""
    if not rosto_detectado:
        return ResultadoGateQuadro(
            aprovado=False,
            motivo_reprovacao="sem_rosto",
            laplaciano_var=0.0,
            brilho_medio=0.0,
            contraste_std=0.0,
            energia_grade_jpeg=0.0,
        )

    if lado_rosto_px < MIN_LADO_ROSTO_PX:
        return ResultadoGateQuadro(
            aprovado=False,
            motivo_reprovacao="rosto_pequeno",
            laplaciano_var=0.0,
            brilho_medio=0.0,
            contraste_std=0.0,
            energia_grade_jpeg=0.0,
        )

    # Normaliza para 256x256 (mesmo referencial de analyzers/imaging.py)
    if img_bgr.shape[:2] != (256, 256):
        img_padrao = cv2.resize(img_bgr, (256, 256), interpolation=cv2.INTER_AREA)
    else:
        img_padrao = img_bgr

    gray = to_gray(img_padrao)
    lap = cv2.Laplacian(gray, cv2.CV_32F, ksize=3)
    lap_var = float(np.var(lap))
    brilho = float(np.mean(gray))
    contraste = float(np.std(gray))
    espectro = _spectrum_features(gray)
    energia_jpeg = float(espectro.get("jpeg_grid_energy", 0.0))

    if (
        lap_var < MIN_VARIANCIA_LAPLACIANO
        or brilho < BRILHO_MIN
        or brilho > BRILHO_MAX
        or contraste < CONTRASTE_MIN
        or energia_jpeg > MAX_ENERGIA_GRADE_JPEG
    ):
        return ResultadoGateQuadro(
            aprovado=False,
            motivo_reprovacao="baixa_qualidade",
            laplaciano_var=round(lap_var, 2),
            brilho_medio=round(brilho, 2),
            contraste_std=round(contraste, 2),
            energia_grade_jpeg=round(energia_jpeg, 4),
        )

    return ResultadoGateQuadro(
        aprovado=True,
        motivo_reprovacao=None,
        laplaciano_var=round(lap_var, 2),
        brilho_medio=round(brilho, 2),
        contraste_std=round(contraste, 2),
        energia_grade_jpeg=round(energia_jpeg, 4),
    )


def escolher_motivo_dominante(reprovacoes: list[str]) -> str:
    """Seleciona o motivo mais frequente entre quadros reprovados (com desempate determinístico)."""
    if not reprovacoes:
        return "baixa_qualidade"
    contagem = Counter(reprovacoes)
    return max(
        contagem.keys(),
        key=lambda motivo: (
            contagem[motivo],
            -PRIORIDADE_MOTIVOS.index(motivo) if motivo in PRIORIDADE_MOTIVOS else -99,
        ),
    )


def avaliar_lote_quadros(quadros_decodificados: list[dict[str, Any]]) -> ResultadoGateLote:
    """Aplica o gate em cada quadro; exige ao menos metade aprovada para liberar a inferência."""
    recebidos = len(quadros_decodificados)
    imagens_aprovadas: list[np.ndarray] = []
    diagnosticos: list[ResultadoGateQuadro] = []
    motivos_reprovados: list[str] = []

    for item in quadros_decodificados:
        diag = avaliar_quadro(
            img_bgr=item["img_bgr"],
            rosto_detectado=bool(item["rosto_detectado"]),
            lado_rosto_px=float(item["lado_rosto_px"]),
        )
        diagnosticos.append(diag)
        if diag.aprovado:
            imagens_aprovadas.append(item["img_bgr"])
        elif diag.motivo_reprovacao:
            motivos_reprovados.append(diag.motivo_reprovacao)

    aprovados = len(imagens_aprovadas)
    # Regra do contrato: menos da metade aprovada => INCONCLUSIVO com motivo dominante.
    if recebidos == 0 or aprovados * 2 < recebidos:
        return ResultadoGateLote(
            aprovado=False,
            recebidos=recebidos,
            aprovados_no_gate=aprovados,
            motivo_dominante=escolher_motivo_dominante(motivos_reprovados),
            imagens_aprovadas=[],
            diagnosticos=diagnosticos,
        )

    return ResultadoGateLote(
        aprovado=True,
        recebidos=recebidos,
        aprovados_no_gate=aprovados,
        motivo_dominante=None,
        imagens_aprovadas=imagens_aprovadas,
        diagnosticos=diagnosticos,
    )
