import base64

import cv2
import numpy as np
import pytest

from analyzers.imaging import FrameInputError
from analyzers.pipeline import SessionState, analyze_frame


def _message(image: np.ndarray) -> dict:
    ok, buf = cv2.imencode(".jpg", image)
    assert ok
    oval = [[128 + 78 * np.cos(angle), 128 + 100 * np.sin(angle)]
            for angle in np.linspace(0, 2 * np.pi, 16, endpoint=False)]
    return {"type": "frame", "image": "data:image/jpeg;base64," + base64.b64encode(buf).decode(),
            "face_px": 200, "ts": 1000, "blink": {"bpm": None, "observed_s": 0},
            "landmarks": {"face_oval": oval}}


def test_missing_image_is_rejected():
    with pytest.raises(FrameInputError, match="image"):
        analyze_frame({"type": "frame"}, SessionState())


def test_untrained_detector_does_not_fabricate_probability(monkeypatch):
    import analyzers.pipeline as pipeline
    monkeypatch.setattr(pipeline, "MOCK_MODE", False)
    monkeypatch.setattr(pipeline, "_model_cache", None)
    monkeypatch.setattr(pipeline, "load_calibrated_model", lambda: None)
    image = np.full((256, 256, 3), 120, np.uint8)
    result = analyze_frame(_message(image), SessionState())
    assert result["status"] in {"analyzing", "warning"}
    assert 0.0 <= result["risk"] <= 1.0
    assert result["scored"] is False
    assert result["confidence"]["provisional"] is True
    assert result["metrics"]["model_loaded"] is False


def test_landmarks_slighly_outside_crop_are_clamped():
    from analyzers.pipeline import _validate_message
    image = np.full((256, 256, 3), 120, np.uint8)
    message = _message(image)
    message["landmarks"] = {"face_oval": [[-1, 80], [80, 20], [180, 80], [180, 180], [80, 230], [40, 120], [60, 60], [120, 40]]}
    _, _, context, _, _, _ = _validate_message(message)
    assert context["landmarks"]["face_oval"][0] == [0.0, 80.0]


def test_v2_segmentation_labels_are_validated_and_decoded():
    from analyzers.pipeline import _validate_message
    image = np.full((256, 256, 3), 120, np.uint8)
    message = _message(image)
    labels = np.zeros((96, 96), np.uint8)
    labels[10:40, 10:40] = 1
    message.update(v=2, segmentation={"w": 96, "h": 96,
                    "labels": base64.b64encode(labels.tobytes()).decode("ascii")})
    _, _, context, _, _, _ = _validate_message(message)
    assert context["segmentation"].shape == (96, 96)
    assert int(context["segmentation"].max()) == 1


def test_quality_gate_returns_analyzing_for_dark_frame():
    image = np.zeros((256, 256, 3), np.uint8)
    result = analyze_frame(_message(image), SessionState())
    assert result["status"] == "analyzing"
    assert result["metrics"]["quality"]["brightness"] is True
    assert result["heatmap"]["method"] == "gated"


def test_mock_mode_returns_simulated_heatmap(monkeypatch):
    import analyzers.pipeline as pipeline
    monkeypatch.setattr(pipeline, "MOCK_MODE", True)
    result = analyze_frame({}, SessionState())
    assert result["heatmap"]["method"] == "simulado_mock"
    assert len(result["heatmap"]["grid"]) == 16
