"""Orquestrador de Análise Forense, Integração Tabular e Decisão Temporal.

Integra:
- Extração de métricas de imagem e qualidade (imaging.py).
- Motor tabular calibrado ultrarrápido (<0.2 ms CPU) via TabularDetector.
- Fallback seguro quando o modelo não estiver em disco.
- Explicabilidade dinâmica dos 3 fatores determinantes em português.
- Agregação temporal em log-odds e histerese operacional.
"""
from __future__ import annotations

import copy
import logging
import math
import os
import time
from collections import deque
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import numpy as np

from .config import SETTINGS
from .imaging import FrameInputError, decode_data_url, extract_features, extract_heatmap, to_gray
from .tabular_detector import TabularDetector, DEFAULT_REASON_TEMPLATES
from .vision_detector import VisionDeepfakeDetector
from .custom_onnx_detector import CustomONNXDetector

log = logging.getLogger("escudo.analyzer")
MOCK_MODE = os.getenv("MOCK_MODE", "0") == "1"


@dataclass
class SessionState:
    frames: int = 0
    started_at: float | None = None
    previous_gray: np.ndarray | None = None
    previous_ts: float | None = None
    probabilities: deque[float] = field(default_factory=deque)
    forensic_history: deque[float] = field(default_factory=lambda: deque(maxlen=10))
    status: str = "analyzing"
    heatmap_ema: np.ndarray | None = None
    last_heatmap: dict[str, Any] | None = None


def load_calibrated_model() -> dict[str, Any] | None:
    """Carregamento singleton e thread-safe do detector."""
    mode = getattr(SETTINGS.model, "detector_mode", "onnx")
    if mode == "onnx":
        onnx_det = CustomONNXDetector.get_instance()
        return {"session": onnx_det.session, "type": "onnx"} if onnx_det.is_loaded else None
    if mode == "vision":
        v_det = VisionDeepfakeDetector.get_instance()
        return {"model": v_det.model, "type": "vision"} if v_det.is_loaded else None
    detector = TabularDetector.get_instance()
    return detector.load_model()


def _mock(state: SessionState) -> dict[str, Any]:
    n = (state.frames - 1) % 30
    risk, status = (0.08, "safe") if n < 10 else (0.48, "warning") if n < 15 else (0.87, "deepfake")
    reasons = {
        "safe": [],
        "warning": ["Cenário de demonstração: atenção"],
        "deepfake": ["Cenário de demonstração: deepfake"],
    }[status]
    state.status = status
    size = SETTINGS.heatmap_grid_size
    grid = np.zeros((size, size), dtype=np.float32)
    grid[size // 4 : 3 * size // 4, size // 3 : 2 * size // 3] = risk
    return {
        "status": status,
        "risk": risk,
        "reasons": reasons,
        "metrics": {"mock": True},
        "scored": False,
        "confidence": {"level": "low", "provisional": True},
        "analysis": {"mode": "mock", "latency_ms": 0, "every_n": SETTINGS.heatmap_every_n},
        "heatmap": {
            "grid": grid.tolist(),
            "signals": {},
            "regions": [],
            "size": size,
            "method": "simulado_mock",
            "calibrated": False,
            "notice": "Mapa simulado; suspeita não comprova manipulação.",
        },
    }


def _valid_number(value: Any, name: str, low: float, high: float) -> float:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise FrameInputError(f"Campo {name} inválido")
    number = float(value)
    if not math.isfinite(number) or not low <= number <= high:
        raise FrameInputError(f"Campo {name} fora do intervalo")
    return number


def _validate_message(msg: Any) -> tuple[np.ndarray, float, dict[str, Any], float | None, float | None, list[float]]:
    if not isinstance(msg, dict):
        raise FrameInputError("Mensagem deve ser um objeto JSON")
    if "image" not in msg:
        raise FrameInputError("Campo image obrigatório")
    version = msg.get("v", 1)
    if version not in (1, 2):
        raise FrameInputError("Versão de mensagem não suportada")
    source_size = _valid_number(msg.get("image_size", 256), "image_size", 32, 1024)
    if source_size not in (256, 384, 512):
        raise FrameInputError("image_size deve ser 256, 384 ou 512")
    img = decode_data_url(msg["image"], expected_size=int(source_size))
    face_px = _valid_number(msg.get("face_px", 256), "face_px", 0, 10000)
    landmarks = msg.get("landmarks", {})
    if landmarks is not None and not isinstance(landmarks, dict):
        raise FrameInputError("Campo landmarks inválido")
    if isinstance(landmarks, dict):
        allowed = {"face_oval", "left_eye", "right_eye", "cheeks", "ears", "neck"}
        if set(landmarks) - allowed:
            raise FrameInputError("Campo landmarks contém regiões desconhecidas")

        clean_landmarks: dict[str, Any] = {}
        def validate_and_clamp_polygons(value: Any) -> tuple[Any, int]:
            if not isinstance(value, list) or not value:
                raise FrameInputError("Polígono de landmarks inválido")
            nested = bool(value and isinstance(value[0], list) and value[0] and isinstance(value[0][0], (list, tuple)))
            polygons = value if nested else [value]
            if not nested and len(value) < 3:
                raise FrameInputError("Polígono de landmarks inválido")
            total = 0
            clamped_polygons = []
            for polygon in polygons:
                if not isinstance(polygon, list) or len(polygon) < 3:
                    raise FrameInputError("Polígono de landmarks inválido")
                clamped_poly = []
                for point in polygon:
                    if (
                        not isinstance(point, (list, tuple))
                        or len(point) != 2
                        or any(
                            isinstance(v, bool)
                            or not isinstance(v, (int, float))
                            or not math.isfinite(float(v))
                            or not -0.05 * source_size <= float(v) <= 1.05 * source_size
                            for v in point
                        )
                    ):
                        raise FrameInputError("Coordenada de landmark inválida")
                    px = min(source_size - 1.0, max(0.0, float(point[0])))
                    py = min(source_size - 1.0, max(0.0, float(point[1])))
                    clamped_poly.append([px, py])
                    total += 1
                clamped_polygons.append(clamped_poly)
            return (clamped_polygons if nested else clamped_polygons[0]), total

        total_vertices = 0
        for k, v in landmarks.items():
            clamped_v, count = validate_and_clamp_polygons(v)
            clean_landmarks[k] = clamped_v
            total_vertices += count

        if total_vertices > 1000:
            raise FrameInputError("Landmarks excedem o limite")
        landmarks = clean_landmarks

    jitter_raw = msg.get("landmark_jitter")
    jitter = None if jitter_raw is None else _valid_number(jitter_raw, "landmark_jitter", 0, 10)
    ts_raw = msg.get("ts")
    timestamp = None if ts_raw is None else _valid_number(ts_raw, "ts", 0, 1e15) / 1000.0
    blink = msg.get("blink") or {}
    if not isinstance(blink, dict):
        raise FrameInputError("Campo blink inválido")
    segmentation = None
    segmentation_raw = msg.get("segmentation")
    if segmentation_raw is not None:
        if not isinstance(segmentation_raw, dict) or segmentation_raw.get("w") != 96 or segmentation_raw.get("h") != 96:
            raise FrameInputError("segmentation deve conter rótulos 96x96")
        encoded_labels = segmentation_raw.get("labels")
        if not isinstance(encoded_labels, str) or len(encoded_labels) > 20_000:
            raise FrameInputError("Rótulos de segmentação inválidos ou acima do limite")
        try:
            import base64, binascii
            label_bytes = base64.b64decode(encoded_labels, validate=True)
        except (binascii.Error, ValueError) as exc:
            raise FrameInputError("Base64 da segmentação inválido") from exc
        if len(label_bytes) != 96 * 96:
            raise FrameInputError("A segmentação deve conter exatamente 9216 rótulos")
        segmentation = np.frombuffer(label_bytes, dtype=np.uint8).reshape(96, 96)
        if int(segmentation.max(initial=0)) > 5:
            raise FrameInputError("Rótulos permitidos: 0 a 5")

    rect_raw = msg.get("scene_rect", [0.0, 0.0, 1.0, 1.0])
    if not isinstance(rect_raw, list) or len(rect_raw) != 4:
        raise FrameInputError("scene_rect deve conter x, y, largura e altura normalizados")
    rect = [_valid_number(v, "scene_rect", 0, 1) for v in rect_raw]
    return img, face_px, {"landmarks": landmarks or {}, "blink": blink, "segmentation": segmentation}, jitter, timestamp, rect


def _smooth_heatmap(heatmap: dict[str, Any], state: SessionState) -> dict[str, Any]:
    grid = np.asarray(heatmap["grid"], dtype=np.float32)
    if state.heatmap_ema is not None and state.heatmap_ema.shape == grid.shape:
        alpha = SETTINGS.heatmap_ema_alpha
        grid = (1.0 - alpha) * state.heatmap_ema + alpha * grid
    state.heatmap_ema = grid
    heatmap["grid"] = np.round(grid, 2).tolist()
    return heatmap


def _hysteresis(state: SessionState, risk: float, thresholds: dict[str, float]) -> str:
    warning_on = float(thresholds["warning_on"])
    warning_off = float(thresholds["warning_off"])
    deep_on = float(thresholds["deep_on"])
    deep_off = float(thresholds["deep_off"])
    current = state.status

    if current == "deepfake":
        current = "deepfake" if risk >= deep_off else "warning" if risk >= warning_off else "safe"
    elif current == "warning":
        current = "deepfake" if risk >= deep_on else "warning" if risk >= warning_off else "safe"
    else:
        current = "deepfake" if risk >= deep_on else "warning" if risk >= warning_on else "safe"

    state.status = current
    return current


def analyze_frame(msg: dict[str, Any], state: SessionState) -> dict[str, Any]:
    """Processa um frame de vídeo em tempo real mantendo o contrato WebSocket."""
    import analyzers.pipeline as _pipe
    if getattr(_pipe, "MOCK_MODE", False) or MOCK_MODE:
        state.frames += 1
        return _mock(state)

    img, face_px, context, jitter, timestamp, scene_rect = _validate_message(msg)
    state.frames += 1

    now = time.monotonic()
    if timestamp is None:
        timestamp = now

    blink = context["blink"]
    observed = _valid_number(blink.get("observed_s", 0), "blink.observed_s", 0, 1e7)

    # Gating de tamanho mínimo do rosto
    if face_px < SETTINGS.min_face_px:
        state.last_heatmap = None
        metrics = {"face_px": round(face_px), "quality": {"usable": False, "small_face": True}, "model_loaded": load_calibrated_model() is not None}
        return {
            "status": "analyzing",
            "risk": 0.0,
            "scored": False,
            "confidence": {"level": "low", "provisional": True},
            "analysis": {"mode": "gated", "latency_ms": 0, "every_n": SETTINGS.heatmap_every_n},
            "reasons": ["Rosto pequeno para análise confiável"],
            "metrics": metrics,
            "heatmap": {
                "grid": [[0.0] * SETTINGS.heatmap_grid_size for _ in range(SETTINGS.heatmap_grid_size)],
                "signals": {},
                "regions": [],
                "size": SETTINGS.heatmap_grid_size,
                "method": "gated",
                "calibrated": False,
                "notice": "Qualidade insuficiente; mapa indisponível.",
            },
        }

    previous_gray = state.previous_gray
    dt_s = timestamp - state.previous_ts if state.previous_ts is not None else None
    if dt_s is not None and (dt_s <= 0 or dt_s > 10):
        previous_gray, dt_s = None, None

    features, quality = extract_features(img, context["landmarks"], previous_gray, dt_s)
    full_analysis = state.last_heatmap is None or (state.frames - 1) % SETTINGS.heatmap_every_n == 0
    raw_heatmap = (
        extract_heatmap(img, context["landmarks"], previous_gray, context["segmentation"])
        if full_analysis
        else copy.deepcopy(state.last_heatmap)
    )

    heatmap = _smooth_heatmap(raw_heatmap, state) if full_analysis else raw_heatmap
    heatmap["rect"] = scene_rect
    state.last_heatmap = copy.deepcopy(heatmap)

    gray = to_gray(img)
    state.previous_gray, state.previous_ts = (gray, timestamp) if quality.get("usable", True) else (None, None)

    bpm = blink.get("bpm")
    blink_valid = bpm is not None and observed >= SETTINGS.min_blink_observed_s
    extra_telemetry = {
        "face_px": float(face_px),
        "landmark_jitter": float(jitter or 0.0),
        "landmark_jitter_valid": float(jitter is not None),
        "blink_bpm": float(bpm) if blink_valid else 0.0,
        "blink_valid": float(blink_valid),
        "blink_observed_s": float(observed),
    }

    metrics: dict[str, Any] = dict(features)
    metrics.update(extra_telemetry)
    metrics["quality"] = quality

    import analyzers.pipeline as _pipe
    model_loader = getattr(_pipe, "load_calibrated_model", load_calibrated_model)
    has_model = model_loader() is not None
    metrics["model_loaded"] = has_model

    # Gating de qualidade
    if not quality.get("usable", True):
        reasons_quality = []
        if quality.get("blur"):
            reasons_quality.append("Frame borrado; aguarde a câmera focar")
        if quality.get("brightness"):
            reasons_quality.append("Iluminação insuficiente ou estourada")
        if quality.get("occlusion_suspected"):
            reasons_quality.append("Possível oclusão facial")
        if not quality.get("face_mask_valid"):
            reasons_quality.append("Landmarks ausentes ou instáveis")
        
        size = SETTINGS.heatmap_grid_size
        heatmap["grid"] = [[0.0] * size for _ in range(size)]
        heatmap["signals"] = {}
        heatmap["regions"] = []
        heatmap["method"] = "gated"
        heatmap["notice"] = "Qualidade insuficiente; mapa indisponível."
        state.last_heatmap = None

        return {
            "status": "analyzing",
            "risk": 0.0,
            "reasons": reasons_quality or ["Qualidade de captura insuficiente"],
            "metrics": metrics,
            "heatmap": heatmap,
            "scored": False,
            "confidence": {"level": "low", "provisional": True},
            "analysis": {"mode": "gated", "latency_ms": 0, "every_n": SETTINGS.heatmap_every_n},
        }

    if state.started_at is None:
        state.started_at = now

    detector_mode = getattr(SETTINGS.model, "detector_mode", "onnx")
    if detector_mode == "onnx":
        onnx_detector = CustomONNXDetector.get_instance()
        if onnx_detector.is_loaded:
            risk, raw_risk = onnx_detector.predict_frame(img, context.get("landmarks"))

            # 1. Sinais forenses de consistência física (SRM, iluminação rosto vs orelhas/pescoço, flow)
            srm_delta = float(features.get("srm_face_context_delta", 0.0))
            # quando > 0.12, aumentar fortemente o score forense (escalar de 0 a 1 entre 0.08 e 0.25)
            srm_signal = float(np.clip((srm_delta - 0.08) / (0.25 - 0.08), 0.0, 1.0)) if srm_delta > 0.08 else 0.0

            # Iluminação rosto vs orelhas e pescoço
            # Orelhas são muito mais confiáveis que pescoço (pescoço é distorcido por golas/roupas)
            ears_signal = 0.0
            if features.get("ears_valid", 0.0) == 1.0:
                diff_ears = abs(float(features.get("face_ears_luma_delta", 0.0)))
                if diff_ears > 15.0:
                    ears_signal = float(np.clip((diff_ears - 15.0) / 25.0, 0.0, 1.0))

            neck_signal = 0.0
            if features.get("ears_neck_valid", 0.0) == 1.0:
                diff_neck = abs(float(features.get("face_ears_neck_luma_delta", 0.0)))
                # Golas/roupas distorcem bastante: limiar mais alto (> 25) e teto de 0.50
                if diff_neck > 25.0:
                    neck_signal = float(np.clip((diff_neck - 25.0) / 30.0, 0.0, 0.50))

            if features.get("ears_valid", 0.0) == 1.0:
                luma_signal = max(ears_signal, neck_signal * 0.7)
            else:
                luma_signal = neck_signal

            flow_res = float(features.get("flow_residual_px_s", 0.0))
            flow_valid = float(features.get("flow_valid", 0.0)) > 0
            # Limiar aumentado para 5.0 px/s e saturação ampla para ignorar movimentos normais de cabeça
            flow_signal = float(np.clip((flow_res - 5.0) / 10.0, 0.0, 1.0)) if (flow_valid and flow_res > 5.0) else 0.0

            # Composição do score forense físico
            primary_forensics = [s for s in (srm_signal, luma_signal) if s > 0.0]
            if primary_forensics:
                forensic_score = max(primary_forensics)
                if len(primary_forensics) > 1:
                    forensic_score = min(1.0, forensic_score + 0.15 * min(primary_forensics))
                if flow_signal > 0.0:
                    forensic_score = min(1.0, forensic_score + 0.15 * flow_signal)
            elif flow_signal > 0.0:
                forensic_score = flow_signal * 0.35
            else:
                forensic_score = 0.0

            # Histórico de consistência forense (mediana nos últimos 10 frames para não inflar picos curtos)
            state.forensic_history.append(forensic_score)
            if len(state.forensic_history) >= 4:
                forensic_consistent = float(np.percentile(state.forensic_history, 50))
            else:
                forensic_consistent = float(np.median(state.forensic_history))

            # 2. Sinais heurísticos auxiliares (mapa de calor, piscada atenuada, tremor, forense)
            h_signals: list[float] = []
            if heatmap.get("grid"):
                try:
                    grid_arr = np.asarray(heatmap["grid"], dtype=np.float32)
                    if grid_arr.size:
                        h_signals.append(float(np.percentile(grid_arr, 90)))
                except Exception:
                    pass

            # Atenuação severa da piscada: no máximo 0.10 para evitar falsos positivos em chamadas reais
            if blink_valid:
                if bpm < 5.0:
                    h_signals.append(0.10)
                elif bpm > 35.0:
                    h_signals.append(0.08)

            if jitter and jitter > 0.08:
                h_signals.append(min(0.25, float(jitter) * 2.5))

            r_heur = float(np.mean(h_signals)) if h_signals else 0.10

            # 3. Fusão inteligente: ONNX dominante (85%) + heurísticas (15%)
            base_fused = 0.85 * risk + 0.15 * r_heur

            # Salvaguarda ONNX: se risco ONNX for alto, heurísticas nunca puxam para baixo
            if raw_risk >= 0.40 or risk >= 0.40:
                fused_normal = max(risk, base_fused)
            else:
                fused_normal = base_fused

            # Confirmação dupla para salvaguarda forense:
            # forensic_consistent deve ultrapassar 0.80 E ter apoio de:
            # - Evidência neural (raw_risk >= 0.35 ou risk >= 0.35)
            # - OU convergência física multimodal (srm_signal >= 0.45 E luma_signal >= 0.45)
            # - OU múltiplas heurísticas agregadas elevadas (r_heur >= 0.55)
            has_double_confirmation = (
                (raw_risk >= 0.35 or risk >= 0.35)
                or (srm_signal >= 0.45 and luma_signal >= 0.45)
                or (r_heur >= 0.55)
            )

            # Evita que forensic_consistent sozinho (com ONNX baixo, ex: 0.13) eleve o risco para 0.85
            if forensic_consistent >= 0.80 and has_double_confirmation:
                final_risk = max(fused_normal, forensic_consistent * 0.85)
            else:
                final_risk = fused_normal

            # Diagnóstico temporário: imprimir a cada ~10 frames (e nos primeiros 3 frames)
            if state.frames <= 3 or state.frames % 10 == 0:
                logits_repr = [round(float(x), 4) for x in getattr(onnx_detector, "last_logits", [])]
                diag_msg = (
                    f"[ONNX DIAG] Frame #{state.frames} | "
                    f"logits: {logits_repr} | "
                    f"p_fake_onnx_bruto: {raw_risk:.4f} | "
                    f"p_fake_temporal: {risk:.4f} | "
                    f"forensic: {forensic_score:.4f} (med: {forensic_consistent:.4f}, conf: {has_double_confirmation}) | "
                    f"risco_final: {final_risk:.4f}"
                )
                print(diag_msg, flush=True)
                log.info(diag_msg)

            thresholds = {
                "warning_on": 0.40,
                "warning_off": 0.30,
                "deep_on": 0.70,
                "deep_off": 0.55,
            }
            elapsed = now - state.started_at
            status = "analyzing" if elapsed < SETTINGS.warmup_seconds else _hysteresis(state, final_risk, thresholds)

            reasons: list[str] = []
            if status in ("warning", "deepfake"):
                if raw_risk >= 0.50 or risk >= 0.50:
                    reasons.append("Padrões de síntese facial detectados pela rede ConvNeXt-Tiny")
                if forensic_consistent >= 0.80 and has_double_confirmation:
                    if srm_signal > 0.40:
                        reasons.append("Divergência física de ruído (SRM) entre rosto e cenário")
                    if luma_signal > 0.40:
                        reasons.append("Inconsistência de iluminação entre máscara facial e orelhas/pescoço")
                    if flow_signal > 0.40:
                        reasons.append("Desalinhamento residual no fluxo óptico")
                if heatmap.get("regions"):
                    for r in heatmap["regions"][:3]:
                        reasons.append(f"{r['reason']} — {r['region']}")
                elif not reasons:
                    reasons.append("Anomalias em frequências e bordas faciais")

            metrics.update({
                "model_loaded": True,
                "detector_mode": "onnx",
                "onnx_model": "deepfake_detector_custom.onnx",
                "frame_probability": round(raw_risk, 4),
                "onnx_raw_probability": round(raw_risk, 4),
                "onnx_smoothed_probability": round(risk, 4),
                "forensic_score": round(forensic_score, 4),
                "forensic_consistent": round(forensic_consistent, 4),
                "forensic_confirmed": bool(has_double_confirmation),
                "srm_signal": round(srm_signal, 4),
                "luma_signal": round(luma_signal, 4),
                "flow_signal": round(flow_signal, 4),
                "heuristic_risk": round(r_heur, 4),
                "fused_probability": round(final_risk, 4),
                "aggregated_probability": round(final_risk, 4),
                "warmup_elapsed_s": round(elapsed, 2),
                "thresholds": thresholds,
            })

            from . import telemetry_log
            pose = telemetry_log.estimate_pose(context.get("landmarks"))
            metrics.update(pose)  # yaw_proxy aparece também no JSON copiado
            telemetry_log.log_frame(metrics, round(final_risk, 3), status, state.frames, pose)

            return {
                "status": status,
                "risk": round(final_risk, 3),
                "reasons": reasons,
                "metrics": metrics,
                "heatmap": heatmap,
                "scored": True,
                "confidence": {"level": "high", "provisional": False},
                "analysis": {"mode": "onnx", "latency_ms": 0, "every_n": SETTINGS.heatmap_every_n},
            }

    if detector_mode == "vision":
        vision_detector = VisionDeepfakeDetector.get_instance()
        if vision_detector.is_loaded:
            risk, raw_risk = vision_detector.predict_frame(img, context.get("landmarks"))
            thresholds = {
                "warning_on": 0.40,
                "warning_off": 0.30,
                "deep_on": 0.70,
                "deep_off": 0.55,
            }
            elapsed = now - state.started_at
            status = "analyzing" if elapsed < SETTINGS.warmup_seconds else _hysteresis(state, risk, thresholds)

            reasons: list[str] = []
            if status in ("warning", "deepfake"):
                if heatmap.get("regions"):
                    for r in heatmap["regions"][:3]:
                        reasons.append(f"{r['reason']} — {r['region']}")
                else:
                    reasons.append("Padrões de síntese facial detectados pela rede neural")

            metrics.update({
                "model_loaded": True,
                "detector_mode": "vision",
                "vision_model": vision_detector.model_name,
                "frame_probability": round(raw_risk, 4),
                "aggregated_probability": round(risk, 4),
                "warmup_elapsed_s": round(elapsed, 2),
                "thresholds": thresholds,
            })
            return {
                "status": status,
                "risk": round(risk, 3),
                "reasons": reasons,
                "metrics": metrics,
                "heatmap": heatmap,
                "scored": True,
                "confidence": {"level": "high", "provisional": False},
                "analysis": {"mode": "vision", "latency_ms": 0, "every_n": SETTINGS.heatmap_every_n},
            }

    import analyzers.pipeline as _pipe
    model_loader = getattr(_pipe, "load_calibrated_model", load_calibrated_model)
    has_model = model_loader() is not None

    detector = TabularDetector.get_instance()
    p_fake, top_reasons, thresholds = (detector.predict_frame(features, extra_telemetry) if has_model else (None, [], None))

    reasons: list[str] = []
    if p_fake is not None:
        # Modelo calibrado ativo!
        metrics["model_loaded"] = True
        metrics["frame_probability"] = round(p_fake, 4)

        # Suavização temporal em log-odds
        state.probabilities.append(p_fake)
        if len(state.probabilities) > SETTINGS.aggregation_window_frames:
            state.probabilities.popleft()

        clipped = np.clip(np.asarray(state.probabilities), 1e-4, 1.0 - 1e-4)
        logits = np.log(clipped / (1.0 - clipped))
        mean_logit = float(np.mean(logits))
        risk = float(1.0 / (1.0 + math.exp(-mean_logit)))

        elapsed = now - state.started_at
        status = "analyzing" if elapsed < SETTINGS.warmup_seconds else _hysteresis(state, risk, thresholds)

        if status in ("warning", "deepfake"):
            reasons.extend(top_reasons)

        metrics.update({
            "aggregated_probability": round(risk, 4),
            "warmup_elapsed_s": round(elapsed, 2),
            "thresholds": thresholds,
        })
        return {
            "status": status,
            "risk": round(risk, 3),
            "reasons": reasons,
            "metrics": metrics,
            "heatmap": heatmap,
            "scored": True,
            "confidence": {"level": "high", "provisional": False},
            "analysis": {"mode": "full" if full_analysis else "fast", "latency_ms": 0, "every_n": SETTINGS.heatmap_every_n},
        }
    else:
        # Fallback seguro: motor heurístico provisório quando o arquivo não existe
        metrics["model_loaded"] = False
        provisional_grid = np.asarray(heatmap.get("grid", [[0.0]]), dtype=np.float32)
        provisional_risk = float(np.percentile(provisional_grid, 95)) if provisional_grid.size else 0.1
        status = "warning" if provisional_risk >= SETTINGS.provisional_warning_threshold else "safe"
        reasons.append("Modo heurístico provisório (treine o modelo com train_tabular.py para calibração ideal)")

        return {
            "status": status,
            "risk": round(provisional_risk, 3),
            "reasons": reasons,
            "metrics": metrics,
            "heatmap": heatmap,
            "scored": False,
            "confidence": {"level": "low", "provisional": True},
            "analysis": {"mode": "heuristic_fallback", "latency_ms": 0, "every_n": SETTINGS.heatmap_every_n},
        }
