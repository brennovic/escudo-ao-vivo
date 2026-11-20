"""Testes automatizados do detector de deepfake baseado em visão computacional (legado/opcional)."""
import os
import numpy as np
import pytest

pytestmark = pytest.mark.skipif(
    os.getenv("VERAZ_RUN_VISION_TESTS", "0") != "1",
    reason="Modo ViT legado exige download do HuggingFace (arquivado pela D-10; defina VERAZ_RUN_VISION_TESTS=1 para rodar)",
)

from PIL import Image

from analyzers.analyzer import SessionState, analyze_frame
from analyzers.vision_detector import VisionDeepfakeDetector


def test_vision_detector_singleton_and_labels():
    detector = VisionDeepfakeDetector.get_instance()
    assert detector.is_loaded
    assert detector.fake_class_idx == 1
    assert detector.id2label.get(1) == "Deepfake"
    assert detector.id2label.get(0) == "Realism"


def test_vision_detector_crop_face():
    detector = VisionDeepfakeDetector.get_instance()
    img = np.zeros((300, 300, 3), dtype=np.uint8)
    # Rosto central 100x100
    landmarks = {
        "face_oval": [
            [100, 100], [200, 100], [200, 200], [100, 200]
        ]
    }
    crop = detector.crop_face(img, landmarks)
    assert isinstance(crop, Image.Image)
    # Com 25% de margem em cada lado: 100 + 25 + 25 = 150
    w, h = crop.size
    assert 140 <= w <= 160
    assert 140 <= h <= 160


def test_vision_detector_predict_and_ema():
    detector = VisionDeepfakeDetector.get_instance()
    detector.reset_state(initial_risk=0.1)

    img = np.full((256, 256, 3), 128, dtype=np.uint8)
    smoothed, raw = detector.predict_frame(img, None)
    assert 0.0 <= smoothed <= 1.0
    assert 0.0 <= raw <= 1.0


def test_analyze_frame_vision_mode(monkeypatch):
    from dataclasses import replace
    import analyzers.analyzer as analyzer_mod
    monkeypatch.setattr(analyzer_mod, "SETTINGS", replace(analyzer_mod.SETTINGS, model=replace(analyzer_mod.SETTINGS.model, detector_mode="vision")))

    state = SessionState()
    import cv2, base64
    img = np.full((256, 256, 3), 120, dtype=np.uint8)
    cv2.ellipse(img, (128, 128), (50, 70), 0, 0, 360, (180, 160, 150), -1)
    ok, buf = cv2.imencode(".jpg", img)
    assert ok
    oval = [[128 + 70 * np.cos(angle), 128 + 90 * np.sin(angle)]
            for angle in np.linspace(0, 2 * np.pi, 16, endpoint=False)]

    msg = {
        "type": "frame",
        "v": 2,
        "image": "data:image/jpeg;base64," + base64.b64encode(buf).decode(),
        "image_size": 256,
        "face_px": 200,
        "landmarks": {"face_oval": oval},
        "blink": {"bpm": 15, "observed_s": 25},
    }

    result = analyze_frame(msg, state)
    assert result["status"] in ("analyzing", "safe", "warning", "deepfake")
    assert 0.0 <= result["risk"] <= 1.0
    assert result["metrics"]["detector_mode"] == "vision"
    assert "prithivMLmods/Deep-Fake-Detector-v2-Model" in result["metrics"]["vision_model"]
