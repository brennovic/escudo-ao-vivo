"""Testes automatizados do detector customizado ONNX (EfficientNet-B0)."""
import base64
import cv2
import numpy as np
import pytest

from analyzers.analyzer import SessionState, analyze_frame
from analyzers.custom_onnx_detector import CustomONNXDetector, IMAGENET_MEAN, IMAGENET_STD


def test_onnx_detector_singleton_and_session():
    detector = CustomONNXDetector.get_instance()
    assert detector.is_loaded
    assert detector.session is not None
    assert detector.input_name == "input"
    assert detector.output_name == "output"


def test_onnx_detector_crop_face_15_percent():
    detector = CustomONNXDetector.get_instance()
    img = np.zeros((300, 300, 3), dtype=np.uint8)
    # Rosto 100x100 de (100, 100) ate (200, 200)
    landmarks = {
        "face_oval": [
            [100, 100], [200, 100], [200, 200], [100, 200]
        ]
    }
    crop = detector.crop_face(img, landmarks)
    # Com 15% de margem em cada lado: 100 + 15 + 15 = 130
    h, w = crop.shape[:2]
    assert 120 <= w <= 140
    assert 120 <= h <= 140


def test_onnx_detector_preprocessing():
    detector = CustomONNXDetector.get_instance()
    dummy = np.full((150, 150, 3), 128, dtype=np.uint8)
    tensor = detector.preprocess_image(dummy)
    assert tensor.shape == (1, 3, 224, 224)
    assert tensor.dtype == np.float32

    # Verificar normalizacao aproximada
    expected_val = (128.0 / 255.0 - IMAGENET_MEAN[0, 0, 0]) / IMAGENET_STD[0, 0, 0]
    assert np.isclose(tensor[0, 0, 0, 0], expected_val, atol=1e-2)


def test_onnx_detector_predict_and_ema():
    detector = CustomONNXDetector.get_instance()
    detector.reset_state(initial_risk=0.1)

    img = np.full((256, 256, 3), 128, dtype=np.uint8)
    smoothed, raw = detector.predict_frame(img, None)
    assert 0.0 <= smoothed <= 1.0
    assert 0.0 <= raw <= 1.0


def test_analyze_frame_onnx_mode():
    state = SessionState()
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
    assert result["metrics"]["detector_mode"] == "onnx"
    assert result["metrics"]["onnx_model"] == "deepfake_detector_custom.onnx"
    assert "frame_probability" in result["metrics"]
    assert "aggregated_probability" in result["metrics"]


def test_websocket_reset_message():
    from fastapi.testclient import TestClient
    from main import app
    client = TestClient(app)
    with client.websocket_connect("/ws") as ws:
        ws.send_json({"type": "reset", "reason": "face_switch"})
        ack = ws.receive_json()
        assert ack["type"] == "reset_ack"
        assert ack["status"] == "ok"
