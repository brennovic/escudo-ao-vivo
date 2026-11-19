"""Carregador tipado e validado da configuração versionada em config.json.

Cada seção do JSON vira um dataclass congelado. Valores ausentes usam os
padrões abaixo; chaves desconhecidas geram erro (typo não passa em silêncio);
chaves "_doc" são documentação e são ignoradas.
"""
from __future__ import annotations

import json
import os
from dataclasses import dataclass, field, fields
from pathlib import Path
from typing import Any

BACKEND_DIR = Path(__file__).resolve().parents[1]
REPO_DIR = BACKEND_DIR.parent


@dataclass(frozen=True)
class IOSettings:
    max_image_bytes: int = 2_000_000
    max_message_bytes: int = 3_000_000
    max_input_side: int = 1024
    allowed_image_sizes: tuple[int, ...] = (256, 384, 512)
    max_landmark_vertices: int = 1000
    opencv_threads: int = 1


@dataclass(frozen=True)
class ModelSettings:
    path: str = "models/deepfake_calibrated.joblib"
    recheck_s: float = 0.0
    detector_mode: str = "vision"


@dataclass(frozen=True)
class GeometrySettings:
    crop_padding: float = 0.9
    roi_scale: float = 1.6
    roi_center_dy: float = 0.12
    fallback_semi_x: float = 0.38
    fallback_semi_y: float = 0.46
    band_frac: float = 0.08
    inner_erode_frac: float = 0.10
    eye_dilate_frac: float = 0.04
    neck_gap_frac: float = 0.04
    neck_depth_frac: float = 0.35
    min_region_px: int = 120
    fft_patch_max: int = 128
    fft_patch_face_frac: float = 0.72
    fft_center_dy: float = 0.06

    @property
    def face_fraction(self) -> float:
        """Fração do lado do recorte ocupada pelo rosto (1/2.8 para padding 0.9)."""
        return 1.0 / (1.0 + 2.0 * self.crop_padding)


@dataclass(frozen=True)
class GatingSettings:
    min_face_px: int = 64
    min_face_crop_px: int = 56
    luma_min_impossible: float = 22.0
    luma_max_impossible: float = 245.0
    face_std_min: float = 3.0
    luma_min_degraded: float = 45.0
    luma_max_degraded: float = 215.0
    blur_lap_degraded: float = 4.0
    compression_degraded: float = 0.55
    effective_scale_degraded: float = 0.8
    occlusion_eye_dark_fraction: float = 0.35
    quality_good_min: float = 0.8
    allow_fallback_ellipse: bool = True


@dataclass(frozen=True)
class ForensicSettings:
    noise_eps: float = 0.4
    hf_eps: float = 0.6
    srm_clip: float = 24.0
    compression_block_ref: float = 1.04
    compression_block_span: float = 0.40
    compression_grid_ref: float = 0.10
    compression_grid_span: float = 0.60
    texture_weight_min: float = 0.25
    compression_texture_damping: float = 0.6
    ref_ring_quality: float = 0.6
    ref_ears_quality: float = 0.8
    fallback_mask_seam_quality: float = 0.5
    z_cap: float = 3.0
    priors: dict[str, dict[str, Any]] = field(default_factory=dict)


@dataclass(frozen=True)
class HeatmapSettings:
    grid_size: int = 16
    every_n: int = 2
    ema_alpha: float = 0.45
    min_face_fraction: float = 0.25
    min_edge_fraction: float = 0.03
    reason_threshold: float = 0.45
    max_regions: int = 4
    modulation_low: float = 0.30
    modulation_high: float = 0.65
    cam_weight: float = 0.6
    signal_weights: dict[str, float] = field(default_factory=lambda: {
        "blur": 0.45, "seam": 0.9, "texture": 0.6, "srm_frequency": 0.8,
        "color_light": 0.6, "temporal": 0.5})
    dead_zones: dict[str, float] = field(default_factory=lambda: {
        "blur": 0.40, "seam": 0.35, "texture": 0.40, "srm_frequency": 0.35,
        "color_light": 6.0, "temporal": 0.45})
    scales: dict[str, float] = field(default_factory=lambda: {
        "blur": 0.20, "seam": 0.15, "texture": 0.20, "srm_frequency": 0.15,
        "color_light": 3.0, "temporal": 0.25})


@dataclass(frozen=True)
class FusionSettings:
    prior_logit: float = -2.2
    family_caps: dict[str, float] = field(default_factory=lambda: {
        "seam": 2.0, "noise": 2.0, "color": 1.2, "temporal": 0.8, "neural": 3.0, "model": 4.0})
    family_on: float = 0.8
    min_families_deepfake: int = 2
    neural_weight: float = 1.0
    neural_negative_cap: float = -1.0
    model_weight: float = 1.0
    behavior_cap: float = 0.4
    jitter_mu: float = 0.004
    jitter_dz: float = 0.006
    jitter_sd: float = 0.004
    blink_low_bpm: float = 4.0
    blink_high_bpm: float = 45.0
    heuristic_thresholds: dict[str, float] = field(default_factory=lambda: {
        "warning_on": 0.45, "warning_off": 0.35, "deep_on": 0.75, "deep_off": 0.62})


@dataclass(frozen=True)
class TemporalSettings:
    window_s: float = 2.5
    max_history: int = 64
    warmup_s: float = 2.0
    early_exit_after_s: float = 1.2
    early_exit_risk: float = 0.85
    dwell_up_warning_s: float = 0.0
    dwell_up_deepfake_s: float = 0.5
    dwell_down_s: float = 1.0
    temporal_max_dt_s: float = 0.5
    session_reset_gap_s: float = 10.0
    min_blink_observed_s: float = 20.0


@dataclass(frozen=True)
class NeuralSettings:
    enabled: bool = True
    onnx_path: str = "models/deepfake_effnet_b0.onnx"
    every_n: int = 3
    threads: int = 1
    input_size: int = 224
    max_age_s: float = 1.5
    align_iod_scale: float = 3.2
    eye_y_frac: float = 0.40
    mean: tuple[float, ...] = (0.485, 0.456, 0.406)
    std: tuple[float, ...] = (0.229, 0.224, 0.225)


@dataclass(frozen=True)
class WSSettings:
    latest_frame_only: bool = True
    notify_dropped: bool = True
    max_concurrent_analyses: int = 0


@dataclass(frozen=True)
class DatasetSettings:
    jpeg_quality: int = 70
    h264_bitrates_kbps: tuple[int, ...] = (150, 300, 700, 1500)


_SECTIONS: dict[str, type] = {
    "io": IOSettings, "model": ModelSettings, "geometry": GeometrySettings,
    "gating": GatingSettings, "forensic": ForensicSettings, "heatmap": HeatmapSettings,
    "fusion": FusionSettings, "temporal": TemporalSettings, "neural": NeuralSettings,
    "ws": WSSettings, "dataset": DatasetSettings,
}


@dataclass(frozen=True)
class Settings:
    version: int
    io: IOSettings
    model: ModelSettings
    geometry: GeometrySettings
    gating: GatingSettings
    forensic: ForensicSettings
    heatmap: HeatmapSettings
    fusion: FusionSettings
    temporal: TemporalSettings
    neural: NeuralSettings
    ws: WSSettings
    dataset: DatasetSettings

    # ---- Atalhos de compatibilidade (scripts/ e testes antigos) ----
    @property
    def max_image_bytes(self) -> int: return self.io.max_image_bytes
    @property
    def max_message_bytes(self) -> int: return self.io.max_message_bytes
    @property
    def min_face_px(self) -> int: return self.gating.min_face_px
    @property
    def model_path(self) -> str: return self.model.path
    @property
    def warmup_seconds(self) -> float: return self.temporal.warmup_s
    @property
    def min_blink_observed_s(self) -> float: return self.temporal.min_blink_observed_s
    @property
    def heatmap_grid_size(self) -> int: return self.heatmap.grid_size
    @property
    def heatmap_every_n(self) -> int: return self.heatmap.every_n
    @property
    def heatmap_ema_alpha(self) -> float: return self.heatmap.ema_alpha
    @property
    def heatmap_reason_threshold(self) -> float: return self.heatmap.reason_threshold
    @property
    def jpeg_quality(self) -> int: return self.dataset.jpeg_quality
    @property
    def h264_bitrates_kbps(self) -> tuple[int, ...]: return self.dataset.h264_bitrates_kbps
    # Legados: mantêm o código antigo importável durante a migração em etapas.
    @property
    def aggregation_window_frames(self) -> int: return max(1, int(round(self.temporal.window_s * 2)))
    @property
    def quality_blur_laplacian_min(self) -> float: return self.gating.blur_lap_degraded
    @property
    def quality_brightness_min(self) -> float: return self.gating.luma_min_impossible
    @property
    def quality_brightness_max(self) -> float: return self.gating.luma_max_impossible
    @property
    def quality_occlusion_eye_fraction_max(self) -> float: return self.gating.occlusion_eye_dark_fraction
    @property
    def quality_thresholds_provisional(self) -> bool: return True
    @property
    def heatmap_thresholds_provisional(self) -> bool: return True
    @property
    def provisional_warning_threshold(self) -> float: return self.fusion.heuristic_thresholds["warning_on"]


def _coerce(name: str, default: Any, value: Any) -> Any:
    """Converte o valor do JSON para o tipo do padrão; erro explícito se impossível."""
    try:
        if isinstance(default, bool):
            if not isinstance(value, bool):
                raise TypeError("esperado booleano")
            return value
        if isinstance(default, int):
            if isinstance(value, bool) or float(value) != int(value):
                raise TypeError("esperado inteiro")
            return int(value)
        if isinstance(default, float):
            if isinstance(value, bool):
                raise TypeError("esperado número")
            return float(value)
        if isinstance(default, str):
            return str(value)
        if isinstance(default, tuple):
            if not isinstance(value, list):
                raise TypeError("esperada lista")
            kind = type(default[0]) if default else float
            return tuple(kind(v) for v in value)
        if isinstance(default, dict):
            if not isinstance(value, dict):
                raise TypeError("esperado objeto")
            return {k: v for k, v in value.items() if not k.startswith("_")}
    except (TypeError, ValueError) as exc:
        raise ValueError(f"config: valor inválido para '{name}': {value!r} ({exc})") from exc
    return value


def _build_section(name: str, cls: type, raw: Any) -> Any:
    if raw is None:
        raw = {}
    if not isinstance(raw, dict):
        raise ValueError(f"config: seção '{name}' deve ser um objeto")
    defaults = cls()
    known = {f.name for f in fields(cls)}
    unknown = {k for k in raw if not k.startswith("_")} - known
    if unknown:
        raise ValueError(f"config: chaves desconhecidas em '{name}': {sorted(unknown)}")
    values: dict[str, Any] = {}
    for f in fields(cls):
        default = getattr(defaults, f.name)
        if f.name in raw:
            value = _coerce(f"{name}.{f.name}", default, raw[f.name])
            if isinstance(default, dict) and f.name != "priors":
                merged = dict(default)
                merged.update(value)       # sobrescreve só as chaves fornecidas
                value = merged
            values[f.name] = value
        else:
            values[f.name] = default
    return cls(**values)


def _validate(s: Settings) -> None:
    def require(condition: bool, message: str) -> None:
        if not condition:
            raise ValueError(f"config: {message}")

    g, gt, h, fu, t = s.geometry, s.gating, s.heatmap, s.fusion, s.temporal
    require(0.0 < g.crop_padding < 3.0, "geometry.crop_padding fora de (0, 3)")
    require(1.0 <= g.roi_scale <= 1.0 + 2.0 * g.crop_padding, "geometry.roi_scale fora de [1, 1+2*padding]")
    require(0.1 <= g.fallback_semi_x <= 0.6 and 0.1 <= g.fallback_semi_y <= 0.6, "semi-eixos do fallback fora de [0.1, 0.6]")
    require(g.fft_patch_max in (64, 96, 128), "geometry.fft_patch_max deve ser 64, 96 ou 128")
    require(h.grid_size >= 4 and h.every_n >= 1, "heatmap.grid_size >= 4 e heatmap.every_n >= 1")
    require(0.0 < h.ema_alpha <= 1.0, "heatmap.ema_alpha fora de (0, 1]")
    require(0.0 <= h.modulation_low < h.modulation_high <= 1.0, "heatmap.modulation_low < modulation_high")
    for key in ("blur", "seam", "texture", "srm_frequency", "color_light", "temporal"):
        require(key in h.signal_weights and key in h.dead_zones and key in h.scales,
                f"heatmap: sinal '{key}' sem peso/zona morta/escala")
        require(h.scales[key] > 0, f"heatmap.scales.{key} deve ser > 0")
    th = fu.heuristic_thresholds
    require(set(th) == {"warning_on", "warning_off", "deep_on", "deep_off"}, "fusion.heuristic_thresholds incompleto")
    require(0 < th["warning_off"] <= th["warning_on"] <= th["deep_on"] < 1 and th["deep_off"] <= th["deep_on"],
            "limiares heurísticos devem satisfazer warning_off <= warning_on <= deep_on e deep_off <= deep_on")
    require(fu.min_families_deepfake >= 1, "fusion.min_families_deepfake >= 1")
    require(t.window_s > 0 and t.warmup_s >= 0 and 0 <= t.early_exit_after_s <= t.warmup_s,
            "temporal: window_s > 0 e 0 <= early_exit_after_s <= warmup_s")
    require(gt.luma_min_impossible < gt.luma_min_degraded < gt.luma_max_degraded < gt.luma_max_impossible,
            "gating: limites de luminância fora de ordem")
    require(s.neural.every_n >= 1 and s.neural.input_size in (160, 192, 224, 256, 288, 320),
            "neural.every_n >= 1 e input_size suportado")
    for name, prior in s.forensic.priors.items():
        missing = {"family", "mu", "sd", "dz", "w_low", "w_high"} - set(prior)
        require(not missing, f"forensic.priors.{name} sem {sorted(missing)}")
        require(float(prior["sd"]) > 0 and float(prior["dz"]) >= 0, f"forensic.priors.{name}: sd > 0 e dz >= 0")
        require(prior["family"] in fu.family_caps, f"forensic.priors.{name}: família desconhecida")


def load_settings(path: str | Path | None = None) -> Settings:
    config_path = Path(path or os.getenv("ESCUDO_CONFIG") or Path(__file__).with_name("config.json"))
    raw = json.loads(config_path.read_text(encoding="utf-8"))
    if not isinstance(raw, dict):
        raise ValueError("config: raiz deve ser um objeto")
    unknown = {k for k in raw if not k.startswith("_")} - set(_SECTIONS) - {"version"}
    if unknown:
        raise ValueError(f"config: seções desconhecidas: {sorted(unknown)}")
    sections = {name: _build_section(name, cls, raw.get(name)) for name, cls in _SECTIONS.items()}
    settings = Settings(version=int(raw.get("version", 2)), **sections)
    _validate(settings)
    return settings


def resolve_path(value: str) -> Path:
    """Caminho absoluto, ou relativo a backend/ (com fallback para a raiz do repo)."""
    path = Path(value)
    if path.is_absolute():
        return path
    candidate = BACKEND_DIR / path
    if candidate.exists() or not (REPO_DIR / path).exists():
        return candidate
    return REPO_DIR / path


SETTINGS = load_settings()
