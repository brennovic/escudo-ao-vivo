"""Detector de Deepfakes via ONNX Runtime (EfficientNet-B0 V2 fp32).

Configuração segura para o laboratório didático do Veraz Jovem:
- Caminho explícito via variável de ambiente VERAZ_MODEL_PATH (sem fallback silencioso).
- Verificação obrigatória de integridade via SHA-256 antes de inicializar a sessão.
- Sem fallback automático para int8 nem para deepfake_detector_custom.onnx.
- Função de inferência pura (predict_pure) sem estado global entre requisições.
- Entrada: 'input', shape (batch_size, 3, 224, 224), RGB normalizado ImageNet.
- Saída: 'logits', shape (batch_size, 2) sem softmax no grafo (Classe 0 = real, Classe 1 = fake).
"""
from __future__ import annotations

import hashlib
import logging
import math
import os
import threading
import time
from collections import deque
from pathlib import Path
from typing import Any

import cv2
import numpy as np

log = logging.getLogger("escudo.onnx_detector")

MODEL_ID = "effb0-v2-fp32"
SHA256_ESPERADO = "ab5dede2c8862108da88c4eb9c8de5ed54bfb1cfa80da8283567c849abd48d3a"
DEFAULT_MODEL_NAMES = (
    "effb0_deepfake_fp32V2.onnx",
    "effb0_deepfake_fp32.onnx",
)
DEFAULT_MODEL_NAME = DEFAULT_MODEL_NAMES[0]

# Normalização padrão ImageNet
IMAGENET_MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32).reshape(1, 1, 3)
IMAGENET_STD = np.array([0.229, 0.224, 0.225], dtype=np.float32).reshape(1, 1, 3)
# Aliases mantidos por compatibilidade com testes legados
VIT_MEAN = IMAGENET_MEAN
VIT_STD = IMAGENET_STD


def calcular_sha256(caminho: Path) -> str:
    """Calcula o digest SHA-256 em hexadecimal minúsculo lendo o arquivo em blocos."""
    digest = hashlib.sha256()
    with caminho.open("rb") as fh:
        for bloco in iter(lambda: fh.read(1024 * 1024), b""):
            digest.update(bloco)
    return digest.hexdigest()


class CustomONNXDetector:
    """Detector baseado em ONNX Runtime (EfficientNet-B0 V2 fp32 em CPU)."""

    _instance: CustomONNXDetector | None = None
    _lock = threading.Lock()

    def __init__(
        self,
        model_path: str | Path | None = None,
        expected_sha256: str = SHA256_ESPERADO,
    ):
        self.session = None
        self.input_name: str = "input"
        self.output_name: str = "logits"
        self.is_loaded: bool = False
        self._explicit_path: Path | None = Path(model_path) if model_path else None
        self.model_path: Path | None = self._explicit_path
        self.model_file_name: str = DEFAULT_MODEL_NAME

        self.model_id: str = MODEL_ID
        self.expected_sha256: str = expected_sha256.lower()
        self.sha256: str | None = None
        self.sha256_ok: bool = False
        self.load_error: str | None = None

        # Estado legado usado apenas por predict_frame (WebSocket do monitor antigo)
        self.history: deque[float] = deque(maxlen=10)
        self.alpha_up: float = 0.18
        self.alpha_down: float = 0.35
        self.smoothed_risk: float = 0.08
        self.last_raw_risk: float = 0.08
        self.last_inference_time: float = 0.0
        self.last_inference_latency_ms: float = 0.0
        self.min_interval_s: float = 0.05

        # Diagnóstico legado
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

    @classmethod
    def reset_instance(cls) -> None:
        """Descarta o singleton atual (usado em testes e recarga controlada)."""
        with cls._lock:
            cls._instance = None

    def _find_model_file(self) -> Path | None:
        """Resolve o caminho do modelo fp32 sem fallback para int8 ou ViT."""
        # 1. Caminho explícito passado no construtor: não faz fallback silencioso.
        if self._explicit_path is not None:
            return self._explicit_path.resolve() if self._explicit_path.is_file() else None

        # 2. Variável de ambiente VERAZ_MODEL_PATH: caminho explícito obrigatório.
        if "VERAZ_MODEL_PATH" in os.environ:
            env_path = os.environ["VERAZ_MODEL_PATH"].strip()
            if not env_path:
                return None
            candidato = Path(env_path)
            return candidato.resolve() if candidato.is_file() else None

        # 3. Busca local restrita somente aos nomes esperados do fp32 V2.
        backend_dir = Path(__file__).resolve().parents[1]
        repo_dir = backend_dir.parent
        for nome in DEFAULT_MODEL_NAMES:
            candidatos = (
                backend_dir / "models" / nome,
                Path("backend/models") / nome,
                Path("models") / nome,
                repo_dir / nome,
                Path(nome),
            )
            for caminho in candidatos:
                if caminho.is_file():
                    return caminho.resolve()
        return None

    def load_model(self) -> bool:
        """Valida o SHA-256 e inicializa a sessão ONNX Runtime em CPU."""
        if self.is_loaded and self.sha256_ok:
            return True

        with self._load_lock:
            if self.is_loaded and self.sha256_ok:
                return True

            self.is_loaded = False
            self.session = None
            self.sha256 = None
            self.sha256_ok = False
            self.load_error = None

            target_path = self._find_model_file()
            if target_path is None:
                self.load_error = "arquivo_ausente"
                log.warning(
                    "Modelo ONNX fp32 não encontrado (defina VERAZ_MODEL_PATH)."
                )
                return False

            try:
                digest = calcular_sha256(target_path)
            except OSError as exc:
                self.load_error = "erro_leitura"
                log.error("Falha ao ler arquivo do modelo ONNX: %s", exc)
                return False

            self.sha256 = digest
            if digest.lower() != self.expected_sha256:
                self.sha256_ok = False
                self.load_error = "sha256_divergente"
                log.error(
                    "SHA-256 do modelo '%s' não confere (obtido=%s..., esperado=%s...). Modelo bloqueado.",
                    target_path.name,
                    digest[:8],
                    self.expected_sha256[:8],
                )
                return False

            self.sha256_ok = True

            try:
                import onnxruntime as ort

                log.info("Carregando modelo ONNX verificado: %s", target_path.name)
                t0 = time.perf_counter()
                opts = ort.SessionOptions()
                opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
                opts.execution_mode = ort.ExecutionMode.ORT_SEQUENTIAL
                total_cpus = os.cpu_count() or 4
                opts.intra_op_num_threads = (
                    max(1, total_cpus // 2) if total_cpus <= 4 else min(total_cpus, 4)
                )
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
                    "Modelo ONNX '%s' carregado em %.1f ms (sha256=%s).",
                    target_path.name,
                    dt,
                    digest[:8],
                )
                self.model_path = target_path
                self.model_file_name = target_path.name
                self.is_loaded = True
                self.load_error = None
                return True
            except Exception as exc:
                self.session = None
                self.is_loaded = False
                self.load_error = "erro_sessao_onnx"
                log.exception("Erro ao inicializar sessão ONNX: %s", exc)
                return False

    def status_modelo(self) -> dict[str, Any]:
        """Retorna o bloco 'modelo' no formato do contrato GET /api/v1/health."""
        return {
            "id": self.model_id,
            "disponivel": bool(self.is_loaded and self.sha256_ok and self.session is not None),
            "sha256": self.sha256,
            "sha256_ok": bool(self.sha256_ok),
        }

    def reset_state(self, initial_risk: float = 0.08) -> None:
        """Reinicia o histórico temporal legado para uma nova conexão WS."""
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
                for v in landmarks.values():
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
        """Pré-processamento padrão EfficientNet-B0 (RGB 224x224, ImageNet, NCHW)."""
        resized_bgr = cv2.resize(crop_bgr, (224, 224), interpolation=cv2.INTER_AREA)
        img_rgb = cv2.cvtColor(resized_bgr, cv2.COLOR_BGR2RGB)
        img_float = img_rgb.astype(np.float32) / 255.0
        normalized = (img_float - IMAGENET_MEAN) / IMAGENET_STD
        chw = np.transpose(normalized, (2, 0, 1))
        return np.expand_dims(chw, axis=0).astype(np.float32)

    @staticmethod
    def preprocess_batch(crops_bgr: list[np.ndarray]) -> np.ndarray:
        """Pré-processamento em lote para múltiplos recortes (N, 3, 224, 224)."""
        tensors = [CustomONNXDetector.preprocess_image(c) for c in crops_bgr]
        return (
            np.concatenate(tensors, axis=0)
            if tensors
            else np.empty((0, 3, 224, 224), dtype=np.float32)
        )

    @staticmethod
    def _softmax_prob_fake(logits: np.ndarray) -> tuple[float, float]:
        """Aplica softmax numericamente estável em logits [1, 2] -> (prob_real, prob_fake)."""
        arr = np.asarray(logits, dtype=np.float64)
        if arr.ndim == 1:
            arr = arr.reshape(1, -1)
        if arr.shape[-1] < 2 or not np.all(np.isfinite(arr)):
            raise RuntimeError("Logits inválidos retornados pelo modelo ONNX.")
        shifted = arr - np.max(arr, axis=-1, keepdims=True)
        exp_l = np.exp(shifted)
        probs = exp_l / np.sum(exp_l, axis=-1, keepdims=True)
        prob_real = float(probs[0, 0])
        prob_fake = float(probs[0, 1])
        if not (math.isfinite(prob_real) and math.isfinite(prob_fake)):
            raise RuntimeError("Probabilidade não finita após softmax.")
        return prob_real, prob_fake

    def predict_pure(self, crop_bgr: np.ndarray) -> tuple[float, float]:
        """Inferência totalmente sem estado: retorna (prob_fake, latencia_ms).

        Não lê nem altera histórico, suavização ou qualquer atributo de sessão.
        """
        if not (self.is_loaded and self.sha256_ok and self.session is not None):
            raise RuntimeError("modelo_indisponivel")

        tensor = self.preprocess_image(crop_bgr)
        t0 = time.perf_counter()
        logits = self.session.run(None, {self.input_name: tensor})[0]
        latency_ms = (time.perf_counter() - t0) * 1000.0
        _, prob_fake = self._softmax_prob_fake(logits)
        return prob_fake, latency_ms

    def predict_frame(
        self,
        img_bgr: np.ndarray,
        landmarks: dict[str, Any] | None = None,
        history: deque[float] | None = None,
    ) -> tuple[float, float]:
        """Inferência legada para o monitor ao vivo (WebSocket), com suavização temporal."""
        if not (self.is_loaded and self.sha256_ok and self.session is not None):
            return 0.1, 0.1

        now = time.monotonic()
        with self._predict_lock:
            if (now - self.last_inference_time) < self.min_interval_s:
                return float(self.smoothed_risk), float(self.last_raw_risk)

            try:
                self.inference_count += 1
                if img_bgr.shape[0] != img_bgr.shape[1] and landmarks:
                    crop = self.crop_face(img_bgr, landmarks)
                else:
                    crop = img_bgr

                tensor = self.preprocess_image(crop)
                t_infer_start = time.perf_counter()
                logits = self.session.run(None, {self.input_name: tensor})[0]
                self.last_inference_latency_ms = (time.perf_counter() - t_infer_start) * 1000
                self.last_logits = logits.flatten().tolist()

                _, prob_fake = self._softmax_prob_fake(logits)
                self.last_raw_risk = prob_fake

                if history is not None and history is not self.history:
                    history.append(prob_fake)
                self.history.append(prob_fake)
                hist = history if history is not None else self.history

                if len(hist) >= 3:
                    median_val = float(np.median(hist))
                    alpha = self.alpha_up if median_val >= self.smoothed_risk else self.alpha_down
                    aggregated_score = alpha * median_val + (1.0 - alpha) * self.smoothed_risk
                else:
                    mean_val = float(np.mean(hist))
                    alpha = self.alpha_up if mean_val >= self.smoothed_risk else self.alpha_down
                    aggregated_score = alpha * mean_val + (1.0 - alpha) * self.smoothed_risk

                self.smoothed_risk = aggregated_score
                self.last_inference_time = now
            except Exception as exc:
                log.warning("Falha na inferência ONNX: %s", exc)

            return float(self.smoothed_risk), float(self.last_raw_risk)

    def predict_single(self, crop_bgr: np.ndarray) -> dict[str, Any]:
        """Inferência direta de um recorte facial único, sem estado compartilhado."""
        if not (self.is_loaded and self.sha256_ok and self.session is not None):
            return {
                "error": "Model not loaded",
                "prob_fake": 0.0,
                "prob_real": 1.0,
                "latency_ms": 0.0,
            }

        tensor = self.preprocess_image(crop_bgr)
        t0 = time.perf_counter()
        logits = self.session.run(None, {self.input_name: tensor})[0]
        latency_ms = (time.perf_counter() - t0) * 1000.0
        prob_real, prob_fake = self._softmax_prob_fake(logits)

        return {
            "prob_real": prob_real,
            "prob_fake": prob_fake,
            "latency_ms": round(latency_ms, 2),
            "logits": [round(float(x), 4) for x in logits.flatten()],
            "model": self.model_file_name,
        }
