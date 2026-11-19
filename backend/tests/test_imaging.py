import base64

import cv2
import numpy as np
import pytest

from analyzers.imaging import FrameInputError, decode_data_url, extract_features, extract_heatmap


def _jpeg_url(image: np.ndarray) -> str:
    ok, buffer = cv2.imencode(".jpg", image)
    assert ok
    return "data:image/jpeg;base64," + base64.b64encode(buffer).decode("ascii")


def _landmarks():
    theta = np.linspace(0, 2 * np.pi, 36, endpoint=False)
    oval = [[128 + 78 * np.cos(t), 128 + 100 * np.sin(t)] for t in theta]
    eye_l = [[75 + 15 * np.cos(t), 100 + 7 * np.sin(t)] for t in np.linspace(0, 2 * np.pi, 16, endpoint=False)]
    eye_r = [[181 + 15 * np.cos(t), 100 + 7 * np.sin(t)] for t in np.linspace(0, 2 * np.pi, 16, endpoint=False)]
    return {"face_oval": oval, "left_eye": eye_l, "right_eye": eye_r,
            "cheeks": [eye_l, eye_r]}


def test_extract_features_with_landmarks_is_finite():
    rng = np.random.default_rng(4)
    image = np.clip(rng.normal(128, 22, (256, 256, 3)), 0, 255).astype(np.uint8)
    features, quality = extract_features(image, _landmarks())
    assert quality["face_mask_valid"]
    assert quality["usable"]
    assert features["eye_feature_valid"] == 1
    assert all(np.isfinite(value) for value in features.values())
    assert "jpeg_grid_energy" in features and "srm_face_context_delta" in features


def test_decode_rejects_non_data_url_and_large_dimensions():
    with pytest.raises(FrameInputError):
        decode_data_url("not-an-image")
    huge = np.zeros((1100, 1100, 3), np.uint8)
    with pytest.raises(FrameInputError):
        decode_data_url(_jpeg_url(huge))


def test_decode_preserves_frontend_resolution():
    image = np.full((320, 240, 3), 110, np.uint8)
    decoded = decode_data_url(_jpeg_url(image))
    assert decoded.shape == (320, 240, 3)


def test_heatmap_has_final_grid_signal_maps_and_notice():
    image = np.full((256, 256, 3), 120, np.uint8)
    heatmap = extract_heatmap(image, _landmarks())
    assert len(heatmap["grid"]) == 16
    assert all(len(row) == 16 for row in heatmap["grid"])
    assert {"blur", "seam", "texture", "srm_frequency", "color_light", "temporal"} <= set(heatmap["signals"])
    assert heatmap["calibrated"] is False
    assert "não comprova" in heatmap["notice"]


def test_uniform_frame_does_not_force_high_heatmap_cells():
    image = np.full((384, 384, 3), 120, np.uint8)
    heatmap = extract_heatmap(image, _landmarks())
    assert max(max(row) for row in heatmap["grid"]) == 0.0
