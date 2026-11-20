"""Camada de decisão em 3 estados do laboratório didático de IA.

Regras:
- Limiares iniciais provisórios: baixo=0.30, alto=0.80, dispersao_max=0.25.
- calibrado=True somente quando backend/models/calibration.json existir e for válido.
- Agregação pura sobre a lista de scores p(fake) dos quadros aprovados no gate:
  * dispersão > dispersao_max -> INCONCLUSIVO / quadros_discordantes
  * média >= alto -> INDICIOS
  * média <= baixo -> SEM_INDICIOS_SUFICIENTES
  * meio -> INCONCLUSIVO / faixa_de_incerteza
"""
from __future__ import annotations

import json
import logging
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import numpy as np

log = logging.getLogger("escudo.lab.decision")

BACKEND_DIR = Path(__file__).resolve().parents[1]
DEFAULT_CALIBRATION_PATH = BACKEND_DIR / "models" / "calibration.json"

LIMIAR_BAIXO_PROVISORIO: float = 0.30
LIMIAR_ALTO_PROVISORIO: float = 0.80
DISPERSAO_MAX_PADRAO: float = 0.25


@dataclass(frozen=True)
class ConfigLimiares:
    baixo: float = LIMIAR_BAIXO_PROVISORIO
    alto: float = LIMIAR_ALTO_PROVISORIO
    dispersao_max: float = DISPERSAO_MAX_PADRAO
    calibrado: bool = False


@dataclass(frozen=True)
class ResultadoDecisao:
    estado: str
    motivo: str | None
    score_medio: float | None
    dispersao: float | None
    limiares: ConfigLimiares


def carregar_limiares(calibration_path: Path | None = None) -> ConfigLimiares:
    """Lê limiares calibrados de models/calibration.json se presente e válido."""
    caminho = calibration_path or DEFAULT_CALIBRATION_PATH
    if not caminho.is_file():
        return ConfigLimiares()

    try:
        dados: dict[str, Any] = json.loads(caminho.read_text(encoding="utf-8"))
        limiares = dados.get("limiares", {})
        baixo = float(limiares["baixo"])
        alto = float(limiares["alto"])
        dispersao_max = float(dados.get("dispersao_max", DISPERSAO_MAX_PADRAO))
        n_amostras = int(dados.get("n_amostras", 0))
        if not (0.0 < baixo < alto < 1.0) or dispersao_max <= 0.0 or n_amostras <= 0:
            raise ValueError("Valores de calibração fora do intervalo esperado.")
        return ConfigLimiares(
            baixo=round(baixo, 4),
            alto=round(alto, 4),
            dispersao_max=round(dispersao_max, 4),
            calibrado=True,
        )
    except Exception as exc:
        log.warning("Falha ao carregar calibration.json (%s); usando limiares provisórios.", exc)
        return ConfigLimiares()


def decidir_por_scores(
    scores: list[float],
    limiares: ConfigLimiares | None = None,
) -> ResultadoDecisao:
    """Agrega os scores p(fake) de uma requisição e decide entre os 3 estados."""
    cfg = limiares or carregar_limiares()
    if not scores:
        return ResultadoDecisao(
            estado="INCONCLUSIVO",
            motivo="erro_inferencia",
            score_medio=None,
            dispersao=None,
            limiares=cfg,
        )

    arr = np.asarray(scores, dtype=np.float64)
    if not np.all(np.isfinite(arr)):
        return ResultadoDecisao(
            estado="INCONCLUSIVO",
            motivo="erro_inferencia",
            score_medio=None,
            dispersao=None,
            limiares=cfg,
        )

    score_medio = float(np.mean(arr))
    dispersao = float(np.std(arr)) if len(arr) > 1 else 0.0

    if dispersao > cfg.dispersao_max:
        estado, motivo = "INCONCLUSIVO", "quadros_discordantes"
    elif score_medio >= cfg.alto:
        estado, motivo = "INDICIOS", None
    elif score_medio <= cfg.baixo:
        estado, motivo = "SEM_INDICIOS_SUFICIENTES", None
    else:
        estado, motivo = "INCONCLUSIVO", "faixa_de_incerteza"

    return ResultadoDecisao(
        estado=estado,
        motivo=motivo,
        score_medio=round(score_medio, 4),
        dispersao=round(dispersao, 4),
        limiares=cfg,
    )
