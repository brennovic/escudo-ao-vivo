"""Detector de Deepfakes Customizado via ONNX Runtime (EfficientNet-B0 v2).

Executa inferência rápida em CPU (~20ms) usando EfficientNet-B0 v2 exportado em ONNX:
- Suporta effb0_deepfake_fp32.onnx (produção padrão, ~15.27 MB, ~20ms) com fallback para effb0_deepfake_int8.onnx (~4.11 MB).
- Caminho configurável via variável de ambiente ESCUDO_ONNX_MODEL ou constante.
- Singleton carregado uma única vez na inicialização (sem recarregar por requisição).
- Recorte do rosto com ~10% de margem a partir dos marcos do MediaPipe.
- Conversão BGR -> RGB, redimensionamento 224x224, float32 [0.0, 1.0], normalização ImageNet e formato NCHW.
- Entrada: 'input', shape (batch_size, 3, 224, 224).
- Saída: 'logits', shape (batch_size, 2).
- Mapeamento: Classe 0 = real, Classe 1 = fake (deepfake).
- Softmax estável com extração de prob_fake = probs[1].
- Agregação temporal balanceada (mediana de 15 a 20 frames) para filtrar ruídos espúrios de webcam.
"""
from __future__ import annotations

import logging
import os
import threading
import time
from collections import deque
from pathlib import Path
from typing import Any

import cv2
import numpy as np

log = logging.getLogger("escudo.onnx_detector")

# Configuração do modelo: padrão FP32 (produção calibrada), fallback INT8
DEFAULT_MODEL_NAME = os.getenv("ESCUDO_ONNX_MODEL", "effb0_deepfake_fp32.onnx")
FALLBACK_MODEL_NAME = "effb0_deepfake_int8.onnx"

# Normalização padrão ImageNet
IMAGENET_MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32).reshape(1, 1, 3)
IMAGENET_STD = np.array([0.229, 0.224, 0.225], dtype=np.float32).reshape(1, 1, 3)
# Aliases para compatibilidade retroativa
VIT_MEAN = IMAGENET_MEAN
VIT_STD = IMAGENET_STD


class CustomONNXDetector:
    """Detector singleton baseado em ONNX Runtime (EfficientNet-B0 CPU)."""

    _instance: CustomONNXDetector | None = None
    _lock = threading.Lock()

    def __init__(self, model_path: str | Path | None = None):
        self.session = None
        self.input_name: str = "input"
        self.output_name: str = "logits"
        self.is_loaded: bool = False
        self.model_path = Path(model_path) if model_path else None
        self.model_file_name: str = DEFAULT_MODEL_NAME

        # Controle de taxa e agregação temporal balanceada (janela de 10 frames)
        self.history: deque[float] = deque(maxlen=10)
        self.alpha_up: float = 0.18
        self.alpha_down: float = 0.35
        self.smoothed_risk: float = 0.08
        self.last_raw_risk: float = 0.08
        self.last_inference_time: float = 0.0
        self.last_inference_latency_ms: float = 0.0
        self.min_interval_s: float = 0.05  # até 20 FPS em tempo real

        # Diagnóstico
        self.last_logits: list[float] = []
        self.inference_count: int = 0

        self._load_lock = threading.Lock()
        self._predict_lock = threading.Lock()

    @classmethod
    def get_instance(cls, model_path: str | Path | None = None) -> CustomONNXDetector:
        if cls._instance is None:
            with cls._lock:
                if cls._instance is None:
                    cls._instance = cls(model_path)
                    cls._instance.load_model()
        return cls._instance

    def _find_model_file(self) -> Path | None:
        if self.model_path and self.model_path.is_file():
            return self.model_path

        # Se um caminho ou nome foi passado explicitamente, priorizá-lo
        requested_name = self.model_path.name if self.model_path else None

        models_to_try = []
        if requested_name:
            models_to_try.append(requested_name)
        if DEFAULT_MODEL_NAME not in models_to_try:
            models_to_try.append(DEFAULT_MODEL_NAME)
        if FALLBACK_MODEL_NAME not in models_to_try:
            models_to_try.append(FALLBACK_MODEL_NAME)
        models_to_try.append("deepfake_detector_custom.onnx")

        for m_name in models_to_try:
            candidates = [
                Path("backend/models") / m_name,
                Path("models") / m_name,
                Path(m_name),
                Path(__file__).resolve().parents[1] / "models" / m_name,
                Path(__file__).resolve().parents[2] / m_name,
                Path(__file__).resolve().parents[2] / "backend" / "models" / m_name,
            ]
            for c in candidates:
                if c.is_file():
                    return c.resolve()
        return None

    def load_model(self) -> bool:
        """Carrega a sessão ONNX Runtime com provedor de execução CPU."""
        if self.is_loaded:
            return True

        with self._load_lock:
            if self.is_loaded:
                return True

            target_path = self._find_model_file()
            if target_path is None:
                log.error("Modelo ONNX customizado '%s' não encontrado.", DEFAULT_MODEL_NAME)
                return False

            try:
                import os
                import onnxruntime as ort

                log.info("Carregando modelo ONNX: %s...", target_path)
                t0 = time.perf_counter()
                opts = ort.SessionOptions()
                opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
                opts.execution_mode = ort.ExecutionMode.ORT_SEQUENTIAL
                # Em CPUs com Hyper-Threading (ex: 2 núcleos / 4 threads), metade dos núcleos lógicos
                # evita contenção entre threads e reduz latência de inferência
                total_cpus = os.cpu_count() or 4
                opts.intra_op_num_threads = max(1, total_cpus // 2) if total_cpus <= 4 else min(total_cpus, 4)
                opts.inter_op_num_threads = 1
                self.session = ort.InferenceSession(
                    str(target_path),
                    sess_options=opts,
                    providers=["CPUExecutionProvider"],
                )

                inputs = self.session.get_inputs()
                outputs = self.session.get_outputs()
                self.input_name = inputs[0].name if inputs else "input"
                self.output_name = outputs[0].name if outputs else "logits"

                dt = (time.perf_counter() - t0) * 1000
                log.info(
                    "Modelo ONNX '%s' carregado em %.1f ms! Input: '%s' (shape: %s), Output: '%s' (shape: %s)",
                    target_path.name,
                    dt,
                    self.input_name,
                    inputs[0].shape if inputs else "unknown",
                    self.output_name,
                    outputs[0].shape if outputs else "unknown",
                )
                self.model_path = target_path
                self.model_file_name = target_path.name
                self.is_loaded = True
                return True
            except Exception as exc:
                log.exception("Erro ao inicializar sessão ONNX: %s", exc)
                return False

    def reset_state(self, initial_risk: float = 0.08) -> None:
        """Reinicia o histórico temporal e a suavização para uma nova conexão ou troca de rosto."""
        with self._predict_lock:
            self.history.clear()
            self.smoothed_risk = initial_risk
            self.last_raw_risk = initial_risk
            self.last_inference_time = 0.0

    @staticmethod
    def crop_face(img_bgr: np.ndarray, landmarks: dict[str, Any] | None = None) -> np.ndarray:
        """Recorta a região da face com ~10% de margem ao redor dos marcos MediaPipe."""
        h, w = img_bgr.shape[:2]

        points = []
        if landmarks and isinstance(landmarks, dict):
            oval = landmarks.get("face_oval")
            if isinstance(oval, list) and len(oval) >= 3:
                points = oval
            else:
                for k, v in landmarks.items():
                    if isinstance(v, list) and v and isinstance(v[0], (list, tuple)):
                        points.extend(v)

        if points:
            try:
                pts = np.asarray(points, dtype=np.float32).reshape(-1, 2)
                min_x = float(np.min(pts[:, 0]))
                max_x = float(np.max(pts[:, 0]))
                min_y = float(np.min(pts[:, 1]))
                max_y = float(np.max(pts[:, 1]))

                face_w = max(10.0, max_x - min_x)
                face_h = max(10.0, max_y - min_y)

                # Margem de 10% ao redor do rosto (preencher quadro igual treino)
                pad_x = face_w * 0.10
                pad_y = face_h * 0.10

                x1 = max(0, int(round(min_x - pad_x)))
                y1 = max(0, int(round(min_y - pad_y)))
                x2 = min(w, int(round(max_x + pad_x)))
                y2 = min(h, int(round(max_y + pad_y)))

                if (x2 - x1) >= 20 and (y2 - y1) >= 20:
                    return img_bgr[y1:y2, x1:x2]
            except Exception as exc:
                log.debug("Erro no recorte facial de 10%%: %s", exc)

        return img_bgr

    @staticmethod
    def preprocess_image(crop_bgr: np.ndarray) -> np.ndarray:
        """Executa o pipeline padrão EfficientNet-B0 idêntico ao treino:

        1. Converter para RGB (vindo de BGR do OpenCV)
        2. Redimensionar para 224x224
        3. Converter para float32 e dividir por 255.0 ([0.0, 1.0])
        4. Normalizar com ImageNet (mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225])
        5. Transpor de HWC para CHW e adicionar batch dimension: (1, 3, 224, 224)
        """
        # 1. Resize 224x224
        resized_bgr = cv2.resize(crop_bgr, (224, 224), interpolation=cv2.INTER_AREA)

        # 2. BGR -> RGB
        img_rgb = cv2.cvtColor(resized_bgr, cv2.COLOR_BGR2RGB)

        # 3. float32 [0.0, 1.0]
        img_float = img_rgb.astype(np.float32) / 255.0

        # 4. Normalização ImageNet: (img - mean) / std
        normalized = (img_float - IMAGENET_MEAN) / IMAGENET_STD

        # 5. Transposição para formato NCHW (1, 3, 224, 224)
        chw = np.transpose(normalized, (2, 0, 1))
        tensor = np.expand_dims(chw, axis=0).astype(np.float32)
        return tensor

    @staticmethod
    def preprocess_batch(crops_bgr: list[np.ndarray]) -> np.ndarray:
        """Pré-processamento em lote para múltiplos rostos/frames (N, 3, 224, 224)."""
        tensors = [CustomONNXDetector.preprocess_image(c) for c in crops_bgr]
        return np.concatenate(tensors, axis=0) if tensors else np.empty((0, 3, 224, 224), dtype=np.float32)

    def predict_frame(
        self,
        img_bgr: np.ndarray,
        landmarks: dict[str, Any] | None = None,
        history: deque[float] | None = None,
    ) -> tuple[float, float]:
        """Inferência ONNX do frame retornando (smoothed_risk, raw_risk).

        - Classe 0 = Real
        - Classe 1 = Fake (Deepfake)
        """
        if not self.is_loaded:
            return 0.1, 0.1

        now = time.monotonic()
        with self._predict_lock:
            # Controle de taxa para não sobrecarregar
            if (now - self.last_inference_time) < self.min_interval_s:
                return float(self.smoothed_risk), float(self.last_raw_risk)

            try:
                self.inference_count += 1

                # 1. Evitar recorte duplo: o frontend já envia a face recortada e enquadrada (quadrado 384x384 ou 256x256).
                # Só roda crop_face se a imagem não for quadrada.
                if img_bgr.shape[0] != img_bgr.shape[1] and landmarks:
                    crop = self.crop_face(img_bgr, landmarks)
                else:
                    crop = img_bgr

                # 2. Pré-processamento exato (NCHW 1x3x224x224)
                tensor = self.preprocess_image(crop)

                # 3. Execução ONNX
                t_infer_start = time.perf_counter()
                logits = self.session.run(None, {self.input_name: tensor})[0]
                self.last_inference_latency_ms = (time.perf_counter() - t_infer_start) * 1000
                self.last_logits = logits.flatten().tolist()

                # 4. Função Softmax numericamente estável nos logits: exp(x - max(x)) / sum(...)
                exp_l = np.exp(logits - np.max(logits, axis=-1, keepdims=True))
                probs = exp_l / np.sum(exp_l, axis=-1, keepdims=True)

                # Classe 0 = real, Classe 1 = fake (deepfake)
                prob_fake = float(probs[0, 1])
                self.last_raw_risk = prob_fake

                # 5. Agregação temporal balanceada (mediana de 15 frames)
                if history is not None and history is not self.history:
                    history.append(prob_fake)
                self.history.append(prob_fake)
                hist = history if history is not None else self.history

                if len(hist) >= 3:
                    median_val = float(np.median(hist))
                    alpha = self.alpha_up if median_val >= self.smoothed_risk else self.alpha_down
                    aggregated_score = alpha * median_val + (1.0 - alpha) * self.smoothed_risk
                else:
                    # Warmup (< 3 frames): média combinada com EMA assimétrico
                    mean_val = float(np.mean(hist))
                    alpha = self.alpha_up if mean_val >= self.smoothed_risk else self.alpha_down
                    aggregated_score = alpha * mean_val + (1.0 - alpha) * self.smoothed_risk

                self.smoothed_risk = aggregated_score
                self.last_inference_time = now
            except Exception as exc:
                log.warning("Falha na inferência ONNX: %s", exc)

            return float(self.smoothed_risk), float(self.last_raw_risk)

    def predict_single(self, crop_bgr: np.ndarray) -> dict[str, Any]:
        """Inferência direta de um recorte facial único com métricas completas."""
        if not self.is_loaded:
            return {"error": "Model not loaded", "prob_fake": 0.0, "prob_real": 1.0, "latency_ms": 0.0}

        tensor = self.preprocess_image(crop_bgr)
        t0 = time.perf_counter()
        logits = self.session.run(None, {self.input_name: tensor})[0]
        latency_ms = (time.perf_counter() - t0) * 1000

        exp_l = np.exp(logits - np.max(logits, axis=-1, keepdims=True))
        probs = exp_l / np.sum(exp_l, axis=-1, keepdims=True)
        prob_real = float(probs[0, 0])
        prob_fake = float(probs[0, 1])

        return {
            "prob_real": prob_real,
            "prob_fake": prob_fake,
            "latency_ms": round(latency_ms, 2),
            "logits": [round(float(x), 4) for x in logits.flatten()],
            "model": self.model_file_name,
        }
