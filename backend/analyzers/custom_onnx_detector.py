"""Detector de Deepfakes Customizado via ONNX Runtime (ConvNeXt-Tiny).

Executa inferência rápida em CPU (~25ms) usando modelo v4 (Celeb-DF + Manjil-190k + WildDeepfake + SBI):
- Singleton carregado uma única vez na inicialização.
- Recorte do rosto com ~30% de margem a partir dos marcos do MediaPipe.
- Conversão BGR -> RGB, redimensionamento 224x224, normalização ImageNet e formato NCHW.
- Inferência via onnxruntime com Softmax na saída.
- Classe 0 = Original, Classe 1 = Fake.
- Suavização por Média Móvel Exponencial (EMA) para transição estável no frontend.
"""
from __future__ import annotations

import logging
import threading
import time
from collections import deque
from pathlib import Path
from typing import Any

import cv2
import numpy as np

log = logging.getLogger("escudo.onnx_detector")

DEFAULT_MODEL_NAME = "deepfake_detector_custom.onnx"
IMAGENET_MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32).reshape(1, 1, 3)
IMAGENET_STD = np.array([0.229, 0.224, 0.225], dtype=np.float32).reshape(1, 1, 3)


class CustomONNXDetector:
    """Detector singleton baseado em ONNX Runtime (ConvNeXt-Tiny CPU)."""

    _instance: CustomONNXDetector | None = None
    _lock = threading.Lock()

    def __init__(self, model_path: str | Path | None = None):
        self.session = None
        self.input_name: str = "input"
        self.output_name: str = "output"
        self.is_loaded: bool = False
        self.model_path = Path(model_path) if model_path else None

        # Controle de taxa e agregação sensível a picos (Peak-Aware Sliding Window)
        self.history: deque[float] = deque(maxlen=25)
        self.alpha_up: float = 0.45
        self.alpha_down: float = 0.08
        self.smoothed_risk: float = 0.08
        self.last_raw_risk: float = 0.08
        self.last_inference_time: float = 0.0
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

        candidates = [
            Path("backend/models") / DEFAULT_MODEL_NAME,
            Path("models") / DEFAULT_MODEL_NAME,
            Path(__file__).resolve().parents[1] / "models" / DEFAULT_MODEL_NAME,
            Path(__file__).resolve().parents[2] / DEFAULT_MODEL_NAME,
            Path(__file__).resolve().parents[2] / "backend" / "models" / DEFAULT_MODEL_NAME,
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
                # evita contenção entre threads e reduz latência de inferência (~160ms vs ~280ms)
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
                self.output_name = outputs[0].name if outputs else "output"

                dt = (time.perf_counter() - t0) * 1000
                log.info(
                    "Modelo ONNX carregado em %.1f ms! Input: '%s' (shape: %s), Output: '%s' (shape: %s)",
                    dt,
                    self.input_name,
                    inputs[0].shape if inputs else "unknown",
                    self.output_name,
                    outputs[0].shape if outputs else "unknown",
                )
                self.model_path = target_path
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
        """Executa o pipeline padrão da ConvNeXt-Tiny / EfficientNet:

        - Resize 224x224
        - BGR -> RGB
        - float32 na escala [0.0, 1.0]
        - Normalização ImageNet (mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225])
        - Transposição HWC -> CHW e adição de batch dimension: (1, 3, 224, 224)
        """
        # 1. Resize 224x224
        resized_bgr = cv2.resize(crop_bgr, (224, 224), interpolation=cv2.INTER_AREA)

        # 2. BGR -> RGB
        img_rgb = cv2.cvtColor(resized_bgr, cv2.COLOR_BGR2RGB)

        # 3. float32 [0.0, 1.0]
        img_float = img_rgb.astype(np.float32) / 255.0

        # 4. Normalização ImageNet
        normalized = (img_float - IMAGENET_MEAN) / IMAGENET_STD

        # 5. Transposição para formato NCHW (1, 3, 224, 224)
        chw = np.transpose(normalized, (2, 0, 1))
        tensor = np.expand_dims(chw, axis=0).astype(np.float32)
        return tensor

    def predict_frame(
        self,
        img_bgr: np.ndarray,
        landmarks: dict[str, Any] | None = None,
    ) -> tuple[float, float]:
        """Inferência ONNX do frame retornando (smoothed_risk, raw_risk).

        - Classe 0 = Original (Real)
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
                logits = self.session.run(None, {self.input_name: tensor})[0]
                self.last_logits = logits.flatten().tolist()

                # 4. Função Softmax numericamente estável nos logits
                exp_l = np.exp(logits - np.max(logits, axis=-1, keepdims=True))
                probs = exp_l / np.sum(exp_l, axis=-1, keepdims=True)

                # Classe 1 = Fake
                p_fake = float(probs[0, 1])
                self.last_raw_risk = p_fake

                # 5. Agregação temporal sensível a picos (Peak-Aware Sliding Window)
                self.history.append(p_fake)
                if len(self.history) >= 5:
                    target_risk = float(np.percentile(self.history, 85))
                else:
                    target_risk = p_fake

                # Subida rápida (alpha_up = 0.45) e descida lenta (alpha_down = 0.08)
                alpha = self.alpha_up if target_risk > self.smoothed_risk else self.alpha_down
                self.smoothed_risk = alpha * target_risk + (1.0 - alpha) * self.smoothed_risk
                self.last_inference_time = now
            except Exception as exc:
                log.warning("Falha na inferência ONNX: %s", exc)

            return float(self.smoothed_risk), float(self.last_raw_risk)
