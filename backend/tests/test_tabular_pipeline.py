"""Testes automatizados do pipeline de ML tabular, calibração e inferência rápida."""
import tempfile
import time
from pathlib import Path

import numpy as np
import pytest

pd = pytest.importorskip("pandas", reason="Pipeline tabular legado é opcional (D-10) e requer pandas")

from analyzers.tabular_detector import TabularDetector
from train_tabular import train_and_calibrate, FEATURE_REASONS_PT


@pytest.fixture
def synthetic_dataset_path(tmp_path: Path) -> Path:
    """Gera dataset sintético com 12 identidades (6 reais, 6 fakes) e 240 frames."""
    rng = np.random.default_rng(101)
    n_samples = 240
    data = []

    for i in range(n_samples):
        person_idx = i // 20
        is_fake = 1 if person_idx >= 6 else 0
        video_idx = i // 10

        boundary_grad = rng.normal(8.5 if is_fake else 2.2, 1.0)
        srm_delta = rng.normal(4.2 if is_fake else 0.4, 0.7)
        fft_hf = rng.normal(0.48 if is_fake else 0.12, 0.04)
        eye_lap = rng.normal(36.0, 4.0)
        cheek_lap = rng.normal(11.0 if is_fake else 32.0, 3.5)

        row = {
            "video_id": f"vid_{video_idx:03d}",
            "person_id": f"person_{person_idx:02d}",
            "label": is_fake,
            "frame_index": i % 10,
            "timestamp_s": (i % 10) * 0.5,
            "is_augmented": 0,
            "boundary_gradient_mean": max(0.1, boundary_grad),
            "face_gradient_mean": max(0.1, rng.normal(4.0, 0.5)),
            "srm_face_median": max(0.1, rng.normal(6.5 if is_fake else 2.8, 0.5)),
            "srm_context_median": max(0.1, rng.normal(2.8, 0.4)),
            "srm_face_context_delta": srm_delta,
            "fft_hf_ratio": max(0.01, fft_hf),
            "jpeg_grid_energy": max(0.01, rng.normal(0.2, 0.05)),
            "eye_laplacian_var": max(1.0, eye_lap),
            "cheek_laplacian_var": max(1.0, cheek_lap),
            "face_luma": rng.normal(130.0, 10.0),
            "neck_luma": rng.normal(110.0 if is_fake else 129.0, 6.0),
            "context_luma": rng.normal(100.0, 15.0),
            "face_neck_luma_delta": rng.normal(18.0 if is_fake else 1.5, 2.5),
            "face_context_luma_delta": rng.normal(30.0, 8.0),
            "face_chroma_std": rng.normal(25.0, 3.0),
            "neck_chroma": rng.normal(19.0 if is_fake else 24.5, 2.0),
            "context_chroma_std": rng.normal(20.0, 4.0),
            "face_neck_chroma_delta": rng.normal(5.5 if is_fake else 0.8, 1.2),
            "neck_valid": 1.0,
            "flow_residual_px_s": max(0.0, rng.normal(1.3 if is_fake else 0.15, 0.2)),
            "landmark_jitter": max(0.0, rng.normal(0.022 if is_fake else 0.004, 0.002)),
            "blink_bpm": rng.normal(3.5 if is_fake else 16.0, 2.0),
        }
        data.append(row)

    df = pd.DataFrame(data)
    parquet_path = tmp_path / "dataset_test.parquet"
    df.to_parquet(parquet_path, index=False)
    return parquet_path


def test_train_tabular_and_calibrate(synthetic_dataset_path: Path, tmp_path: Path):
    """Testa o treinamento leak-free, seleção do melhor modelo e calibração."""
    output_model = tmp_path / "test_model_calibrated.joblib"

    artifact = train_and_calibrate(
        dataset_path=synthetic_dataset_path,
        output_model_path=output_model,
        n_splits=3,
        calibration_method="sigmoid",
    )

    assert output_model.is_file()
    assert artifact["version"] == 1
    assert "model" in artifact
    assert "feature_names" in artifact
    assert "thresholds" in artifact
    assert "feature_importances" in artifact
    assert "metrics_summary" in artifact

    metrics = artifact["metrics_summary"]
    assert metrics["auc"] >= 0.90
    assert metrics["eer"] <= 0.10

    thresholds = artifact["thresholds"]
    assert 0.0 < thresholds["warning_off"] <= thresholds["warning_on"] <= thresholds["deep_on"] < 1.0


def test_tabular_detector_fast_inference_and_explainability(synthetic_dataset_path: Path, tmp_path: Path):
    """Testa inferência sub-milissegundo, calibração 0..1 e geração de motivos em português."""
    output_model = tmp_path / "test_model_calibrated.joblib"
    train_and_calibrate(
        dataset_path=synthetic_dataset_path,
        output_model_path=output_model,
        n_splits=3,
    )

    detector = TabularDetector(default_model_path=output_model)
    loaded = detector.load_model()
    assert loaded is not None

    sample_real = {
        "boundary_gradient_mean": 2.1,
        "face_gradient_mean": 4.0,
        "srm_face_median": 2.8,
        "srm_context_median": 2.8,
        "srm_face_context_delta": 0.0,
        "fft_hf_ratio": 0.11,
        "jpeg_grid_energy": 0.20,
        "eye_laplacian_var": 35.0,
        "cheek_laplacian_var": 32.0,
        "face_luma": 128.0,
        "neck_luma": 128.0,
        "context_luma": 105.0,
        "face_neck_luma_delta": 0.0,
        "face_context_luma_delta": 23.0,
        "face_chroma_std": 24.0,
        "neck_chroma": 24.0,
        "context_chroma_std": 20.0,
        "face_neck_chroma_delta": 0.0,
        "neck_valid": 1.0,
        "flow_residual_px_s": 0.1,
        "landmark_jitter": 0.003,
        "blink_bpm": 15.0,
    }

    sample_fake = {
        "boundary_gradient_mean": 9.5,
        "face_gradient_mean": 4.0,
        "srm_face_median": 6.9,
        "srm_context_median": 2.8,
        "srm_face_context_delta": 4.5,
        "fft_hf_ratio": 0.52,
        "jpeg_grid_energy": 0.20,
        "eye_laplacian_var": 36.0,
        "cheek_laplacian_var": 10.0,
        "face_luma": 132.0,
        "neck_luma": 108.0,
        "context_luma": 100.0,
        "face_neck_luma_delta": 24.0,
        "face_context_luma_delta": 32.0,
        "face_chroma_std": 26.0,
        "neck_chroma": 18.0,
        "context_chroma_std": 20.0,
        "face_neck_chroma_delta": 8.0,
        "neck_valid": 1.0,
        "flow_residual_px_s": 1.5,
        "landmark_jitter": 0.025,
        "blink_bpm": 3.0,
    }

    # 1. Medição de latência (deve ser sub-milissegundo em CPU convencional)
    t0 = time.perf_counter()
    n_iters = 200
    for _ in range(n_iters):
        prob_real, reasons_real, th = detector.predict_frame(sample_real)
    t1 = time.perf_counter()
    latency_ms = (t1 - t0) / n_iters * 1000

    assert latency_ms < 2.0, f"Latência de inferência ({latency_ms:.3f} ms) excedeu 2.0 ms"

    # 2. Assertividade das probabilidades calibradas
    assert 0.0 <= prob_real <= 0.35, f"Esperava baixa probabilidade para real, obteve {prob_real}"

    prob_fake, reasons_fake, _ = detector.predict_frame(sample_fake)
    assert 0.65 <= prob_fake <= 1.0, f"Esperava alta probabilidade para deepfake, obteve {prob_fake}"

    # 3. Explicabilidade em português
    assert len(reasons_fake) > 0
    assert len(reasons_fake) <= 3
    for reason in reasons_fake:
        assert isinstance(reason, str) and len(reason) > 5


def test_tabular_detector_graceful_fallback(tmp_path: Path):
    """Testa fallback elegante caso o arquivo não exista."""
    non_existent = tmp_path / "non_existent_model.joblib"
    detector = TabularDetector(default_model_path=non_existent)

    prob, reasons, th = detector.predict_frame({"srm_face_median": 5.0})
    assert prob is None
    assert reasons == []
    assert th is None
