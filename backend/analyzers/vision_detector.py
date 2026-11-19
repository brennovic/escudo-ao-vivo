"""Detector de Deepfake baseado em Visão Computacional (Transformers / Hugging Face).

Executa inferência com rede neural pré-treinada para classificação Real vs Deepfake,
com:
- Singleton thread-safe carregado na inicialização.
- Suporte a modelo principal e fallback automático.
- Mapeamento dinâmico de classes via id2label (identifica índice Fake / Deepfake).
- Recorte facial com 25% de margem a partir dos marcos do MediaPipe.
- Worker assíncrono em background para não bloquear o loop de WebSocket na CPU.
- Suavização temporal por Média Móvel Exponencial (EMA).
"""
from __future__ import annotations

import logging
import threading
import time
from typing import Any

import cv2
import numpy as np
from PIL import Image

log = logging.getLogger("escudo.vision_detector")

PRIMARY_MODEL = "prithivMLmods/Deep-Fake-Detector-v2-Model"
FALLBACK_MODEL = "dima806/deepfake_vs_real_image_detection"


class VisionDeepfakeDetector:
    """Detector singleton baseado em ViT / Transformers com execução desacoplada na CPU."""

    _instance: VisionDeepfakeDetector | None = None
    _lock = threading.Lock()

    def __init__(self, model_name: str = PRIMARY_MODEL, fallback_name: str = FALLBACK_MODEL):
        self.model_name = model_name
        self.fallback_name = fallback_name
        self.processor = None
        self.model = None
        self.fake_class_idx: int = 1
        self.id2label: dict[int, str] = {}
        self.is_loaded: bool = False

        # Estado de inferência e suavização EMA
        self.ema_alpha: float = 0.35
        self.smoothed_risk: float = 0.08
        self.last_raw_risk: float = 0.08
        self.last_inference_time: float = 0.0
        self.min_interval_s: float = 0.35  # ~3 FPS max para não sobrecarregar CPU

        # Fila de trabalho em background
        self._pending_crop: Image.Image | None = None
        self._work_lock = threading.Lock()
        self._work_event = threading.Event()
        self._worker_thread: threading.Thread | None = None
        self._stop_event = threading.Event()

    @classmethod
    def get_instance(cls) -> VisionDeepfakeDetector:
        if cls._instance is None:
            with cls._lock:
                if cls._instance is None:
                    cls._instance = cls()
                    cls._instance.load_model()
                    cls._instance._start_worker()
        return cls._instance

    def _start_worker(self) -> None:
        if self._worker_thread is None or not self._worker_thread.is_alive():
            self._stop_event.clear()
            self._worker_thread = threading.Thread(
                target=self._worker_loop,
                name="VisionDetectorWorker",
                daemon=True,
            )
            self._worker_thread.start()
            log.info("Worker em background do VisionDeepfakeDetector iniciado.")

    def load_model(self) -> bool:
        """Carrega modelo e processador Hugging Face com fallback gracioso."""
        if self.is_loaded:
            return True

        from transformers import AutoImageProcessor, AutoModelForImageClassification

        candidates = [self.model_name, self.fallback_name]
        for name in candidates:
            try:
                log.info("Carregando modelo de visão deepfake: %s...", name)
                t0 = time.time()
                self.processor = AutoImageProcessor.from_pretrained(name)
                self.model = AutoModelForImageClassification.from_pretrained(name)
                self.model.eval()

                # Inspeção dinâmica de id2label
                raw_id2label = getattr(self.model.config, "id2label", {0: "Real", 1: "Fake"})
                self.id2label = {int(k): str(v) for k, v in raw_id2label.items()}
                self.fake_class_idx = self._find_fake_class_index(self.id2label)

                log.info(
                    "Modelo %s carregado em %.2fs. id2label: %s -> índice Fake detectado: %d (%s)",
                    name,
                    time.time() - t0,
                    self.id2label,
                    self.fake_class_idx,
                    self.id2label.get(self.fake_class_idx, "unknown"),
                )
                self.is_loaded = True
                self.model_name = name
                return True
            except Exception as exc:
                log.warning("Falha ao carregar %s: %s. Tentando fallback...", name, exc)

        log.error("Nenhum modelo de visão pôde ser carregado.")
        return False

    @staticmethod
    def _find_fake_class_index(id2label: dict[int, str]) -> int:
        """Determina com precisão qual índice corresponde a Fake/Deepfake."""
        fake_keywords = ("fake", "deepfake", "manipulated", "synthesized", "generated")
        for idx, label in id2label.items():
            l_lower = str(label).lower()
            if any(k in l_lower for k in fake_keywords):
                return idx

        # Se não achou por keyword, procura por oposição a 'real'
        real_keywords = ("real", "realism", "authentic", "original")
        for idx, label in id2label.items():
            l_lower = str(label).lower()
            if any(k in l_lower for k in real_keywords):
                # Se achou real, escolhe o outro índice se binário
                other_indices = [i for i in id2label.keys() if i != idx]
                if other_indices:
                    return other_indices[0]

        return 1  # Padrão binário

    def reset_state(self, initial_risk: float = 0.08) -> None:
        """Reinicia a suavização EMA para uma nova sessão."""
        with self._work_lock:
            self.smoothed_risk = initial_risk
            self.last_raw_risk = initial_risk
            self.last_inference_time = 0.0
            self._pending_crop = None

    @staticmethod
    def crop_face(img_bgr: np.ndarray, landmarks: dict[str, Any] | None = None) -> Image.Image:
        """Recorta a face com 25% de margem e converte de BGR para RGB PIL.Image."""
        h, w = img_bgr.shape[:2]

        points = []
        if landmarks and isinstance(landmarks, dict):
            # Prioriza contorno oval do rosto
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

                # 25% de margem em cada direção
                pad_x = face_w * 0.25
                pad_y = face_h * 0.25

                x1 = max(0, int(round(min_x - pad_x)))
                y1 = max(0, int(round(min_y - pad_y)))
                x2 = min(w, int(round(max_x + pad_x)))
                y2 = min(h, int(round(max_y + pad_y)))

                if (x2 - x1) >= 20 and (y2 - y1) >= 20:
                    crop = img_bgr[y1:y2, x1:x2]
                    crop_rgb = cv2.cvtColor(crop, cv2.COLOR_BGR2RGB)
                    return Image.fromarray(crop_rgb)
            except Exception as exc:
                log.debug("Erro ao recortar landmarks: %s", exc)

        # Fallback para recorte central se landmarks ausentes
        crop_rgb = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2RGB)
        return Image.fromarray(crop_rgb)

    def _worker_loop(self) -> None:
        """Loop do worker que executa a inferência PyTorch na CPU."""
        import torch

        while not self._stop_event.is_set():
            crop_to_process = None
            with self._work_lock:
                if self._pending_crop is not None:
                    crop_to_process = self._pending_crop
                    self._pending_crop = None

            if crop_to_process is None:
                self._work_event.wait(timeout=0.1)
                self._work_event.clear()
                continue

            try:
                inputs = self.processor(images=crop_to_process, return_tensors="pt")
                with torch.no_grad():
                    outputs = self.model(**inputs)
                    probs = torch.softmax(outputs.logits, dim=-1)[0]
                    fake_prob = float(probs[self.fake_class_idx].item())

                with self._work_lock:
                    self.last_raw_risk = fake_prob
                    # Atualização EMA suave
                    self.smoothed_risk = (
                        self.ema_alpha * fake_prob + (1.0 - self.ema_alpha) * self.smoothed_risk
                    )
                    self.last_inference_time = time.monotonic()
            except Exception as exc:
                log.warning("Erro durante inferência do modelo de visão: %s", exc)

    def predict_frame(
        self,
        img_bgr: np.ndarray,
        landmarks: dict[str, Any] | None = None,
    ) -> tuple[float, float]:
        """Submete o frame para análise de visão e retorna (smoothed_risk, raw_risk).

        Retorna instantaneamente sem travar o WebSocket.
        """
        if not self.is_loaded:
            return 0.1, 0.1

        now = time.monotonic()
        # Enfileira novo crop se o intervalo mínimo foi atingido
        if (now - self.last_inference_time) >= self.min_interval_s:
            crop = self.crop_face(img_bgr, landmarks)
            with self._work_lock:
                self._pending_crop = crop
            self._work_event.set()

        return float(self.smoothed_risk), float(self.last_raw_risk)
