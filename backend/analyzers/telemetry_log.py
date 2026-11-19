"""Registro de telemetria rotulada em CSV para calibrar o Escudo ao Vivo.

Ative com a variável de ambiente ESCUDO_LOG=1.
Salva em backend/logs/telemetria_AAAAMMDD_HHMMSS.csv (uma linha por frame pontuado).
O rótulo (real/fake) e o nome do clipe são trocados em tempo real via POST /label.
"""
from __future__ import annotations

import csv
import os
import threading
import time
from pathlib import Path
from typing import Any, Iterator

import numpy as np

ENABLED = os.getenv("ESCUDO_LOG", "0") == "1"
LOG_DIR = Path(__file__).resolve().parent.parent / "logs"

_lock = threading.Lock()
_current: dict[str, str] = {"label": "unlabeled", "clip": ""}
_fh = None
_writer: csv.DictWriter | None = None


def set_label(label: str, clip: str = "") -> dict[str, str]:
    if label not in ("real", "fake", "unlabeled"):
        raise ValueError("label deve ser real, fake ou unlabeled")
    with _lock:
        _current.update(label=label, clip=clip)
        return dict(_current)


def _poly(value: Any) -> np.ndarray:
    """Aceita polígono simples [[x,y],...] ou aninhado [[[x,y],...], ...]."""
    nested = bool(value and isinstance(value[0], list) and value[0] and isinstance(value[0][0], (list, tuple)))
    return np.asarray(value[0] if nested else value, dtype=np.float32)


def estimate_pose(landmarks: dict[str, Any] | None) -> dict[str, float]:
    """Proxy de yaw a partir dos polígonos já enviados pelo frontend.

    yaw_proxy: deslocamento do ponto médio dos olhos em relação ao centro do oval,
               normalizado pela largura do oval (0 = frontal; cresce em módulo ao virar).
    eye_span_ratio: distância entre olhos / largura do oval (cai ao virar).
    """
    out = {"yaw_proxy": 0.0, "eye_span_ratio": 0.0, "pose_valid": 0.0}
    if not landmarks or not isinstance(landmarks, dict):
        return out
    try:
        oval = _poly(landmarks["face_oval"])
        eye_a = _poly(landmarks["left_eye"]).mean(axis=0)
        eye_b = _poly(landmarks["right_eye"]).mean(axis=0)
    except Exception:
        return out
    x0, x1 = float(oval[:, 0].min()), float(oval[:, 0].max())
    width = x1 - x0
    if width < 8:
        return out
    mid = (float(eye_a[0]) + float(eye_b[0])) / 2.0
    out["yaw_proxy"] = round((mid - (x0 + x1) / 2.0) / width, 4)
    out["eye_span_ratio"] = round(abs(float(eye_a[0]) - float(eye_b[0])) / width, 4)
    out["pose_valid"] = 1.0
    return out


def pose_confidence(yaw_proxy: float, soft: float = 0.08, hard: float = 0.22) -> float:
    """1.0 = frontal, 0.0 = perfil. Limiares provisórios: calibre com os dados."""
    return float(np.clip(1.0 - (abs(yaw_proxy) - soft) / (hard - soft), 0.0, 1.0))


def _flatten(d: dict[str, Any], prefix: str = "") -> Iterator[tuple[str, Any]]:
    for key, value in d.items():
        if isinstance(value, dict):
            if key == "thresholds":
                continue
            yield from _flatten(value, f"{prefix}{key}_")
        elif isinstance(value, (int, float, bool, str)):
            yield f"{prefix}{key}", value


def log_frame(metrics: dict[str, Any], risk: float, status: str, frame: int, pose: dict[str, float]) -> None:
    global _fh, _writer
    if not ENABLED:
        return
    row: dict[str, Any] = {"ts": round(time.time(), 3), "frame": frame, "status": status, "risk": risk}
    row.update(pose)
    row.update(_flatten(metrics))
    with _lock:
        row["label"] = _current["label"]
        row["clip"] = _current["clip"]
        if _writer is None:
            LOG_DIR.mkdir(parents=True, exist_ok=True)
            path = LOG_DIR / f"telemetria_{time.strftime("%Y%m%d_%H%M%S")}.csv"
            _fh = open(path, "w", newline="", encoding="utf-8")
            _writer = csv.DictWriter(_fh, fieldnames=list(row), extrasaction="ignore")
            _writer.writeheader()
        _writer.writerow(row)
        _fh.flush()
