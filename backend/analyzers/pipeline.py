"""Módulo de compatibilidade e pipeline reexportado de analyzer.py."""
from __future__ import annotations

import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from .analyzer import (
    MOCK_MODE,
    SessionState,
    analyze_frame,
    reset,
    load_calibrated_model,
    _validate_message,
)
from .imaging import (
    FrameInputError,
    decode_data_url,
    extract_features,
    extract_heatmap,
    to_gray,
)

_model_cache = None

__all__ = [
    "MOCK_MODE",
    "SessionState",
    "analyze_frame",
    "reset",
    "load_calibrated_model",
    "FrameInputError",
    "decode_data_url",
    "extract_features",
    "extract_heatmap",
    "to_gray",
]
