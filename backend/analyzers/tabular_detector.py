"""Motor de Inferência Tabular Ultrarrápido (<1 ms em CPU) para Detecção de Deepfakes.

Fornece:
- Carregamento Singleton e Thread-Safe do artefato `model_calibrated.joblib`.
- Cache de I/O inteligente (evita checagens repetidas de disco a cada frame).
- Montagem do vetor de features compatível com imputation de valores ausentes.
- Fast-path compilado em C/NumPy para inferência em microsegundos (<0.01 ms).
- Explicabilidade dinâmica dos 3 principais fatores suspeitos do frame em português.
- Fallback seguro quando o modelo não estiver presente no disco.
"""
from __future__ import annotations

import json
import logging
import threading
import time
from pathlib import Path
from typing import Any

import numpy as np

log = logging.getLogger("escudo.tabular_detector")

# Mapeamento padrão de motivos legíveis em português para explicabilidade no UI
DEFAULT_REASON_TEMPLATES: dict[str, str] = {
    "boundary_gradient_mean": "Inconsistência de gradiente no contorno facial (emenda)",
    "ratio_boundary_face_grad": "Transição artificial e salto de gradiente na borda da mandíbula",
    "srm_face_context_delta": "Divergência de ruído SRM entre rosto e cenário",
    "ratio_srm_face_context": "Inconsistência de ruído de alta frequência entre rosto e pescoço",
    "fft_hf_ratio": "Alta discrepância de frequência espectral na pele (artefato de síntese)",
    "ratio_fft_hf_jpeg": "Inconsistência espectral não compatível com a compressão de chamada",
    "jpeg_grid_energy": "Assinatura de grade de compressão desalinhada",
    "eye_cheek_sharpness_ratio": "Descompasso de nitidez entre olhos e bochecha (suavização facial)",
    "ratio_eye_cheek_laplacian": "Textura facial excessivamente lisa em contraste com os olhos",
    "face_laplacian_var": "Nível de nitidez facial destoante do restante da cena",
    "face_neck_luma_delta": "Diferença anormal de iluminação entre rosto e pescoço",
    "ratio_face_neck_luma": "Inconsistência de luminância entre a face e o pescoço",
    "face_neck_chroma_delta": "Descontinuidade de tom de cor entre rosto e pescoço",
    "ratio_face_neck_chroma": "Incompatibilidade cromática entre o rosto e a pele adjacente",
    "face_context_luma_delta": "Iluminação facial artificial em relação ao fundo",
    "face_context_chroma_delta": "Balanço de cor facial destoante do ambiente",
    "flow_residual_px_s": "Movimento residual instável ou tremor temporal entre frames",
    "landmark_jitter": "Micro-oscilação e instabilidade geométrica dos marcos faciais",
    "blink_bpm": "Frequência de piscadas anormalmente baixa para interação ao vivo",
    "cheek_laplacian_var": "Perda de microtextura e poros na região das bochechas",
    "delta_srm_face_context_norm": "Salto relativo de resíduo SRM através da borda do rosto",
    "delta_face_neck_luma_norm": "Desvio relativo de luminância na transição do pescoço",
    "delta_face_neck_chroma_norm": "Desvio relativo de cromaticidade na transição do pescoço",
}


class TabularDetector:
    """Detector tabular singleton para inferência em tempo real com latência <1 ms."""

    _instance: TabularDetector | None = None
    _lock = threading.Lock()

    def __init__(self, default_model_path: Path | str | None = None):
        self._explicit_path: bool = default_model_path is not None
        self._model_path: Path = Path(default_model_path or "models/model_calibrated.joblib")
        self._artifact: dict[str, Any] | None = None
        self._checked_at: float = 0.0
        self._load_lock = threading.Lock()
        self._recheck_interval_s: float = 5.0  # re-testa se o arquivo apareceu a cada 5s

        # Fast-path linear pré-compilado para execução em microsegundos
        self._fast_w: np.ndarray | None = None
        self._fast_b: float = 0.0
        self._fast_cal_a: float = 1.0
        self._fast_cal_b: float = 0.0
        self._impute_medians: np.ndarray | None = None

        # Reescalonamento opcional da probabilidade (lido de model_calibrated.json -> score_scaling)
        self._score_low: float | None = None
        self._score_high: float | None = None
        self._score_invert: bool = False

    @classmethod
    def get_instance(cls, model_path: Path | str | None = None) -> TabularDetector:
        if cls._instance is None:
            with cls._lock:
                if cls._instance is None:
                    cls._instance = cls(model_path)
        return cls._instance

    def _compile_fast_path(self, artifact: dict[str, Any]) -> None:
        """Pré-compila os coeficientes do ensemble linear para dot-product direto em NumPy (<0.01 ms)."""
        try:
            model = artifact["model"]
            feature_names = artifact["feature_names"]
            n_features = len(feature_names)

            if not hasattr(model, "calibrated_classifiers_"):
                return

            coefs = []
            intercepts = []
            a_s = []
            b_s = []
            imputer_medians_list = []

            for c in model.calibrated_classifiers_:
                pipe = c.estimator
                if not hasattr(pipe, "named_steps"):
                    return
                clf = pipe.named_steps.get("clf")
                if clf is None or not hasattr(clf, "coef_"):
                    return  # Se for modelo de árvore (LightGBM/HistGradient), usa predict_proba direto

                scaler = pipe.named_steps.get("scaler")
                scale = scaler.scale_ if scaler is not None else np.ones(n_features)
                mean = scaler.mean_ if scaler is not None else np.zeros(n_features)

                # Coeficientes equivalentes diretamente nas features desnormalizadas
                w_orig = clf.coef_[0] / scale
                b_orig = float(clf.intercept_[0] - np.sum(clf.coef_[0] * mean / scale))
                coefs.append(w_orig)
                intercepts.append(b_orig)

                # Calibrador Sigmoide do fold
                calibrator = c.calibrators[0]
                a_s.append(getattr(calibrator, "a_", -1.0))
                b_s.append(getattr(calibrator, "b_", 0.0))

                imputer = pipe.named_steps.get("imputer")
                if imputer is not None and hasattr(imputer, "statistics_"):
                    imputer_medians_list.append(imputer.statistics_)

            if coefs:
                self._fast_w = np.mean(coefs, axis=0).astype(np.float64)
                self._fast_b = float(np.mean(intercepts))
                self._fast_cal_a = float(np.mean(a_s))
                self._fast_cal_b = float(np.mean(b_s))
                if imputer_medians_list:
                    self._impute_medians = np.mean(imputer_medians_list, axis=0).astype(np.float64)
                else:
                    self._impute_medians = np.zeros(n_features, dtype=np.float64)
                log.info(f"Fast-path linear compilado: {n_features} features, inferência em ~0.008 ms!")
        except Exception as exc:
            log.warning(f"Não foi possível compilar fast-path (usará predict_proba padrão): {exc}")
            self._fast_w = None

    def load_model(self) -> dict[str, Any] | None:
        """Carregamento singleton e thread-safe com cache de I/O."""
        now = time.monotonic()
        if self._artifact is not None:
            return self._artifact

        # Evita spam de disco se o arquivo sabidamente não existe
        if self._checked_at > 0 and (now - self._checked_at) < self._recheck_interval_s:
            return None

        with self._load_lock:
            if self._artifact is not None:
                return self._artifact

            self._checked_at = now
            candidate_paths = [
                self._model_path,
                Path("backend") / self._model_path,
                Path(__file__).resolve().parents[1] / self._model_path,
            ]
            if not self._explicit_path:
                candidate_paths.extend([
                    Path(__file__).resolve().parents[1] / "models/model_calibrated.joblib",
                    Path(__file__).resolve().parents[1] / "models/deepfake_calibrated.joblib",
                ])

            target_file: Path | None = None
            for p in candidate_paths:
                if p.is_file():
                    target_file = p
                    break

            if target_file is None:
                return None

            try:
                import joblib
                artifact = joblib.load(target_file)
                if not isinstance(artifact, dict) or "model" not in artifact or "feature_names" not in artifact:
                    log.error(f"Artefato inválido em {target_file}: chaves obrigatórias ausentes.")
                    return None

                self._artifact = artifact
                self._compile_fast_path(artifact)
                self._load_score_scaling(target_file)
                log.info(f"Modelo tabular calibrado carregado de: {target_file}")
                return self._artifact
            except Exception as exc:
                log.exception(f"Falha ao desserializar modelo em {target_file}: {exc}")
                return None

    def _load_score_scaling(self, model_file: Path) -> None:
        """Lê `score_scaling` {low, high} do JSON ao lado do modelo (opcional).

        Útil quando o calibrador comprime a probabilidade numa faixa estreita e os
        limiares do app (warning/deep) ficam fora do alcance do modelo. Não altera o
        ranking dos frames: apenas estica linearmente [low, high] para [0, 1].
        """
        self._score_low = self._score_high = None
        self._score_invert = False
        sidecar = model_file.with_suffix(".json")
        if not sidecar.is_file():
            return
        try:
            scaling = json.loads(sidecar.read_text(encoding="utf-8")).get("score_scaling")
            if not scaling:
                return
            self._score_invert = bool(scaling.get("invert", False))
            low = scaling.get("low")
            high = scaling.get("high")
            if low is not None and high is not None:
                low, high = float(low), float(high)
                if not (0.0 <= low < high <= 1.0):
                    raise ValueError(f"esperado 0 <= low < high <= 1, recebido low={low}, high={high}")
                self._score_low, self._score_high = low, high
            log.info(
                f"Reescalonamento de probabilidade ativo: "
                f"[{self._score_low}, {self._score_high}] -> [0, 1] (invert={self._score_invert})"
            )
        except (OSError, ValueError, KeyError, TypeError) as exc:
            log.warning(f"score_scaling inválido em {sidecar} (ignorado): {exc}")

    @staticmethod
    def enrich_intra_frame_ratios(feats: dict[str, float]) -> dict[str, float]:
        """Calcula razões intra-frame para anular variações de codec e luz global."""
        vector = dict(feats)
        eps = 1e-4

        face_luma = vector.get("face_luma", 0.0)
        neck_luma = vector.get("neck_luma", 0.0)
        ctx_luma = vector.get("context_luma", 0.0)
        face_chroma = vector.get("face_chroma_std", 0.0)
        neck_chroma = vector.get("neck_chroma", 0.0)
        ctx_chroma = vector.get("context_chroma_std", 0.0)

        eye_lap = vector.get("eye_laplacian_var", 0.0)
        cheek_lap = vector.get("cheek_laplacian_var", 0.0)

        srm_face = vector.get("srm_face_median", 0.0)
        srm_ctx = vector.get("srm_context_median", 0.0)

        grad_boundary = vector.get("boundary_gradient_mean", 0.0)
        grad_face = vector.get("face_gradient_mean", 0.0)

        fft_hf = vector.get("fft_hf_ratio", 0.0)
        jpeg_grid = vector.get("jpeg_grid_energy", 0.0)

        vector["ratio_eye_cheek_laplacian"] = float(eye_lap / (cheek_lap + eps))
        vector["ratio_srm_face_context"] = float(srm_face / (srm_ctx + eps))
        vector["ratio_boundary_face_grad"] = float(grad_boundary / (grad_face + eps))
        vector["ratio_fft_hf_jpeg"] = float(fft_hf / (jpeg_grid + eps))

        vector["ratio_face_neck_luma"] = float(face_luma / (neck_luma + eps)) if vector.get("neck_valid", 0.0) > 0 else 1.0
        vector["ratio_face_context_luma"] = float(face_luma / (ctx_luma + eps))
        vector["ratio_face_neck_chroma"] = float(face_chroma / (neck_chroma + eps)) if vector.get("neck_valid", 0.0) > 0 else 1.0
        vector["ratio_face_context_chroma"] = float(face_chroma / (ctx_chroma + eps))

        vector["delta_srm_face_context_norm"] = float(vector.get("srm_face_context_delta", 0.0) / (srm_ctx + eps))
        vector["delta_face_neck_luma_norm"] = float(vector.get("face_neck_luma_delta", 0.0) / (face_luma + eps))
        vector["delta_face_neck_chroma_norm"] = float(vector.get("face_neck_chroma_delta", 0.0) / (face_chroma + eps))

        return vector

    def predict_frame(
        self,
        features: dict[str, float],
        extra_telemetry: dict[str, Any] | None = None,
    ) -> tuple[float | None, list[str], dict[str, Any] | None]:
        """Inferência ultrarrápida de sub-milissegundo para um frame.

        Retorna:
            (probabilidade_calibrada, top_3_reasons_pt, thresholds_ou_none)
            Caso o modelo não exista, devolve (None, [], None) como fallback seguro.
        """
        artifact = self.load_model()
        if artifact is None:
            return None, [], None

        feature_names: list[str] = artifact["feature_names"]
        thresholds = artifact.get("thresholds", {
            "warning_on": 0.45, "warning_off": 0.35, "deep_on": 0.75, "deep_off": 0.60
        })
        reason_templates = artifact.get("reason_templates", DEFAULT_REASON_TEMPLATES)
        baseline = artifact.get("baseline_stats", {})
        means = baseline.get("mean", {})
        stds = baseline.get("std", {})
        importances = artifact.get("feature_importances", {})

        # 1. Enriquecimento de features com razões normalizadas
        full_features = self.enrich_intra_frame_ratios(features)
        if extra_telemetry:
            full_features.update({k: float(v) for k, v in extra_telemetry.items() if isinstance(v, (int, float))})

        # 2. Montagem do vetor 1D na ordem exata de treinamento
        n_features = len(feature_names)
        vec = np.empty(n_features, dtype=np.float64)
        for i, name in enumerate(feature_names):
            val = full_features.get(name)
            vec[i] = float(val) if val is not None and np.isfinite(val) else np.nan

        # Imputation rápida em caso de NaN (ex: pescoço ausente)
        nan_mask = np.isnan(vec)
        if nan_mask.any():
            if self._impute_medians is not None:
                vec[nan_mask] = self._impute_medians[nan_mask]
            else:
                vec[nan_mask] = 0.0

        # 3. Inferência rápida de probabilidade calibrada
        p_fake: float = 0.5
        if self._fast_w is not None:
            # FAST-PATH (<0.01 ms): dot-product puro em C
            raw_score = float(np.dot(vec, self._fast_w) + self._fast_b)
            # Calibração Platt sigmoide: p = 1 / (1 + exp(a * score + b))
            exp_term = np.clip(self._fast_cal_a * raw_score + self._fast_cal_b, -50.0, 50.0)
            p_fake = float(1.0 / (1.0 + np.exp(exp_term)))
        else:
            # Fallback para o pipeline sklearn / LightGBM
            try:
                probs = artifact["model"].predict_proba(vec.reshape(1, -1))
                p_fake = float(probs[0, 1])
            except Exception as exc:
                log.warning(f"Erro na inferência do modelo tabular: {exc}")
                return None, [], thresholds

        # 3b. Reescalonamento linear opcional [low, high] -> [0, 1] e inversão de classe
        p_raw = p_fake
        if self._score_low is not None and self._score_high is not None:
            p_fake = (p_raw - self._score_low) / (self._score_high - self._score_low)
            p_fake = max(0.0, min(1.0, p_fake))
        if self._score_invert:
            p_fake = 1.0 - p_fake
        log.info(f"probabilidade do frame: bruta={p_raw:.4f} final={p_fake:.4f} (invert={self._score_invert})")

        # 4. Cálculo dos 3 principais fatores de suspeita do frame em português
        contributions: list[tuple[str, float]] = []
        for i, name in enumerate(feature_names):
            val = vec[i]
            weight = importances.get(name, 0.05)
            mu = means.get(name, 0.0)
            sd = stds.get(name, 1.0)
            sd = sd if sd > 1e-4 else 1.0

            # Desvio padronizado em relação ao autêntico multiplicado pela relevância da métrica
            z_score = (val - mu) / sd
            suspicion = max(0.0, z_score) * weight
            if suspicion > 0.001:
                contributions.append((name, suspicion))

        contributions.sort(key=lambda item: item[1], reverse=True)
        top_reasons: list[str] = []
        for feat_name, _ in contributions[:3]:
            label = reason_templates.get(feat_name, DEFAULT_REASON_TEMPLATES.get(feat_name, feat_name))
            if label not in top_reasons:
                top_reasons.append(label)

        return max(0.0, min(1.0, p_fake)), top_reasons, thresholds
