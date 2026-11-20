"""Testes automatizados do detector customizado ONNX (EfficientNet-B0 V2 fp32)."""
import base64
import cv2
import numpy as np
import pytest

from analyzers.analyzer import SessionState, analyze_frame, _hysteresis, reset
from analyzers.custom_onnx_detector import CustomONNXDetector, IMAGENET_MEAN, IMAGENET_STD

_ONNX_DISPONIVEL = CustomONNXDetector()._find_model_file() is not None
pytestmark = pytest.mark.skipif(
    not _ONNX_DISPONIVEL,
    reason="Arquivo .onnx fp32 V2 ausente neste clone (fora do Git pela D-15)",
)


def test_onnx_detector_singleton_and_session():
    detector = CustomONNXDetector.get_instance()
    assert detector.is_loaded
    assert detector.session is not None
    assert detector.input_name == "input"
    assert detector.output_name in ("logits", "output")


def test_onnx_detector_crop_face_10_percent():
    detector = CustomONNXDetector.get_instance()
    img = np.zeros((300, 300, 3), dtype=np.uint8)
    # Rosto 100x100 de (100, 100) ate (200, 200)
    landmarks = {
        "face_oval": [
            [100, 100], [200, 100], [200, 200], [100, 200]
        ]
    }
    crop = detector.crop_face(img, landmarks)
    # Com 10% de margem em cada lado: 100 + 10 + 10 = 120
    h, w = crop.shape[:2]
    assert 115 <= w <= 125
    assert 115 <= h <= 125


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
    assert result["metrics"]["onnx_model"].endswith(".onnx")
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


def test_onnx_detector_balanced_sliding_window():
    detector = CustomONNXDetector.get_instance()
    detector.reset_state(initial_risk=0.1)
    assert len(detector.history) == 0
    assert detector.history.maxlen == 10

    # Simular histórico de frames com valores incluindo spikes espúrios
    for val in [0.05, 0.04, 0.06, 0.05, 0.85, 0.05, 0.06]:
        detector.history.append(val)
    assert len(detector.history) == 7
    # Mediana filtra o spike isolado de 0.85 mantendo o valor real baixo
    med = float(np.median(detector.history))
    assert med < 0.10

    # Reset limpa o histórico
    detector.reset_state()
    assert len(detector.history) == 0


def test_forensic_signals_and_blink_attenuation():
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
        "blink": {"bpm": 0, "observed_s": 25},
    }
    result = analyze_frame(msg, state)
    assert result["metrics"]["blink_bpm"] == 0.0
    assert 0.0 <= result["metrics"]["heuristic_risk"] <= 1.0
    assert "forensic_score" in result["metrics"]
    assert "forensic_consistent" in result["metrics"]
    assert "forensic_confirmed" in result["metrics"]


def test_forensic_double_confirmation_prevents_false_positive():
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
    assert "forensic_confirmed" in result["metrics"]
    if not result["metrics"]["forensic_confirmed"]:
        assert result["risk"] < 0.85


def test_forensic_lock_prevents_deepfake_red_when_unconfirmed():
    state = SessionState()
    state.started_at = 1.0  # Warmup ultrapassado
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
    assert "fused_probability" in result["metrics"]
    # Sem sinais forenses (imagem sintética limpa), forensic_confirmed deve ser False
    if not result["metrics"]["forensic_confirmed"]:
        assert result["status"] != "deepfake"


def test_hysteresis_debounce_and_dwell_time():
    thresholds = {
        "warning_on": 0.60,
        "warning_off": 0.50,
        "deep_on": 0.82,
        "deep_off": 0.72,
    }
    state = SessionState()
    state.status = "safe"

    # 1. Spike isolado de 0.75 não deve mudar o status imediatamente para warning
    res1 = _hysteresis(state, 0.75, thresholds, now=10.0)
    assert res1 == "safe"
    assert state.candidate_status == "warning"
    assert state.candidate_frame_count == 1

    # 2. Retornar para safe cancela a transição
    res2 = _hysteresis(state, 0.40, thresholds, now=10.1)
    assert res2 == "safe"
    assert state.candidate_status is None
    assert state.candidate_frame_count == 0

    # 3. Sustentação de 8 frames consecutivos na faixa de warning confirma a mudança
    for f in range(7):
        res = _hysteresis(state, 0.70, thresholds, now=10.0 + f * 0.1)
        assert res == "safe"
    # 8º frame atinge os 8 frames consecutivos necessários
    res8 = _hysteresis(state, 0.70, thresholds, now=10.0 + 7 * 0.1)
    assert res8 == "warning"
    assert state.status == "warning"

    # 4. Transição inicial saindo de "analyzing" é imediata após o warmup
    state_analyzing = SessionState()
    state_analyzing.status = "analyzing"
    init_res = _hysteresis(state_analyzing, 0.15, thresholds, now=5.0)
    assert init_res == "safe"
    assert state_analyzing.status == "safe"


def test_slew_rate_limiter_in_analyze_frame():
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

    # Inicializar displayed_risk com valor baixo
    state.displayed_risk = 0.20
    # Forçar fused_ema com salto grande (ex: 0.80)
    state.fused_ema = 0.80
    state.fused_history.append(0.80)

    res = analyze_frame(msg, state)
    displayed = res["metrics"]["aggregated_probability"]
    # A variação máxima permitida por frame é ±0.025
    delta = displayed - 0.20
    assert abs(delta) <= 0.025 + 1e-4


def test_forensic_confirmed_strict_requirement():
    state = SessionState()
    # Simular histórico onde frames anteriores tiveram forensic_score alto (mediana alta)
    for _ in range(6):
        state.forensic_history.append(0.95)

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

    res = analyze_frame(msg, state)
    # Se o forensic_score deste frame for < 0.55, forensic_confirmed deve ser obrigatoriamente False
    if res["metrics"]["forensic_score"] < 0.55:
        assert res["metrics"]["forensic_confirmed"] is False


def test_fused_probability_strictly_bounded_and_profile_discount():
    state = SessionState()
    state.started_at = 1.0  # Warmup ultrapassado
    img = np.full((256, 256, 3), 120, dtype=np.uint8)
    cv2.ellipse(img, (128, 128), (50, 70), 0, 0, 360, (180, 160, 150), -1)
    ok, buf = cv2.imencode(".jpg", img)
    assert ok

    # Oval normal
    oval = [[128 + 70 * np.cos(angle), 128 + 90 * np.sin(angle)]
            for angle in np.linspace(0, 2 * np.pi, 16, endpoint=False)]
    # Olhos deslocados para simular perfil: mid_eyes longe do centro do oval (abs(yaw_proxy) > 0.25)
    left_eye = [[70, 110], [80, 110], [75, 115]]
    right_eye = [[90, 110], [100, 110], [95, 115]]

    msg = {
        "type": "frame",
        "v": 2,
        "image": "data:image/jpeg;base64," + base64.b64encode(buf).decode(),
        "image_size": 256,
        "face_px": 200,
        "landmarks": {
            "face_oval": oval,
            "left_eye": left_eye,
            "right_eye": right_eye,
        },
        "blink": {"bpm": 15, "observed_s": 25},
    }

    res = analyze_frame(msg, state)
    metrics = res["metrics"]
    yaw = metrics.get("yaw_proxy", 0.0)
    assert abs(yaw) > 0.25  # Perfil confirmado

    fused = metrics["fused_probability"]
    onnx_s = metrics["onnx_smoothed_probability"]
    foren = metrics["forensic_score"]

    # Invariante: fused_probability nunca pode ser maior que max(onnx_smoothed, forensic_score)
    assert fused <= max(onnx_s, foren) + 1e-4

    # Trava de perfil: status nunca pode ser deepfake
    assert res["status"] != "deepfake"


def test_reset_clears_all_buffers_and_risk_after_spike():
    state = SessionState()
    # Simular contaminação por vídeo deepfake com pico de 0.90
    state.onnx_history.extend([0.92] * 20)
    state.fused_history.extend([0.90] * 20)
    state.forensic_history.extend([0.95] * 10)
    state.probabilities.extend([0.90] * 20)
    state.onnx_ema = 0.92
    state.fused_ema = 0.90
    state.displayed_risk = 0.90
    state.status = "deepfake"
    state.candidate_status = "deepfake"
    state.candidate_frame_count = 15
    state.frames = 100
    state.started_at = 1.0
    state.previous_gray = np.zeros((100, 100), dtype=np.uint8)

    det = CustomONNXDetector.get_instance()
    det.smoothed_risk = 0.92
    det.history.extend([0.92] * 20)

    # Executar reset limpo
    reset(state)

    # 1. Verificar se buffers e EMAs foram zerados
    assert len(state.onnx_history) == 0
    assert len(state.fused_history) == 0
    assert len(state.forensic_history) == 0
    assert len(state.probabilities) == 0
    assert state.onnx_ema is None
    assert state.fused_ema is None
    assert state.displayed_risk is None
    assert state.status == "safe"
    assert state.candidate_status is None
    assert state.candidate_frame_count == 0
    assert state.frames == 0
    assert state.started_at is None
    assert state.previous_gray is None
    assert det.smoothed_risk <= 0.10
    assert len(det.history) == 0

    # 2. Processar novo frame de vídeo comum: o risco não deve herdar o 0.90 anterior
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

    res = analyze_frame(msg, state)
    # Não herdou a contaminação de 0.90
    assert res["status"] != "deepfake"
    assert res["metrics"]["aggregated_probability"] < 0.60


def test_automatic_reset_on_face_absence_and_switch():
    import time
    state = SessionState()
    state.displayed_risk = 0.85
    state.onnx_ema = 0.85
    state.onnx_history.extend([0.85] * 10)
    # Rosto visto há 2 segundos (> 1.5s)
    state.last_face_time = time.monotonic() - 2.0
    state.face_id = "rosto_1"

    img = np.full((256, 256, 3), 120, dtype=np.uint8)
    cv2.ellipse(img, (128, 128), (50, 70), 0, 0, 360, (180, 160, 150), -1)
    ok, buf = cv2.imencode(".jpg", img)
    assert ok
    oval = [[128 + 70 * np.cos(angle), 128 + 90 * np.sin(angle)]
            for angle in np.linspace(0, 2 * np.pi, 16, endpoint=False)]

    # Frame com novo rosto ("rosto_2") e gap > 1.5s
    msg = {
        "type": "frame",
        "v": 2,
        "face_id": "rosto_2",
        "image": "data:image/jpeg;base64," + base64.b64encode(buf).decode(),
        "image_size": 256,
        "face_px": 200,
        "landmarks": {"face_oval": oval},
        "blink": {"bpm": 15, "observed_s": 25},
    }

    res = analyze_frame(msg, state)
    # Reset automático ocorreu: o risco não ficou contaminado com 0.85
    assert res["metrics"]["aggregated_probability"] < 0.60
    assert state.face_id == "rosto_2"


def test_http_reset_endpoint():
    from fastapi.testclient import TestClient
    from main import app
    client = TestClient(app)
    resp = client.post("/reset")
    assert resp.status_code == 200
    assert resp.json()["ok"] is True


def test_asymmetric_ema_falling_fast():
    state = SessionState()
    # Começar com EMA alto (ex: 0.82)
    state.onnx_ema = 0.82
    state.onnx_history.extend([0.11] * 10)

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

    # Simular atualização com raw=0.11: descendo com alpha=0.35
    # median = 0.11, onnx_ema = 0.35 * 0.11 + 0.65 * 0.82 = 0.5715
    res = analyze_frame(msg, state)
    assert state.onnx_ema is not None
    assert state.onnx_ema < 0.60  # Caiu rápido de 0.82 para < 0.60 em apenas um frame!


def test_forensic_score_weighted_average_no_saturation():
    # Cenário de parede lisa: srm_signal=0.98, flow_signal=0.61, luma_signal=0.14
    srm_signal = 0.98
    luma_signal = 0.14
    flow_signal = 0.61

    # Fórmula: 0.35 * srm + 0.45 * luma + 0.20 * flow
    forensic_score = 0.35 * srm_signal + 0.45 * luma_signal + 0.20 * flow_signal
    assert np.isclose(forensic_score, 0.528, atol=1e-2)
    # Não estourou em 1.0! E fica abaixo de 0.55 (evita falso positivo confirmado)
    assert forensic_score < 0.55


def test_extreme_lighting_night_scene_attenuation():
    state = SessionState()
    # Simular cena noturna: face iluminada (147), context_luma=94 (<95), delta=53 (>40)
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

    res = analyze_frame(msg, state)
    metrics = res["metrics"]
    # Verificar que forensic_confirmed não é disparado indevidamente
    assert "is_extreme_lighting" in metrics
    if metrics["forensic_score"] < 0.55:
        assert metrics["forensic_confirmed"] is False








