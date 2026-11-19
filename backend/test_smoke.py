"""Teste de fumaça: python -m pytest -q  (ou  python test_smoke.py)"""
import base64

import cv2
import numpy as np
from fastapi.testclient import TestClient

from main import app


def fake_face_jpeg() -> str:
    rng = np.random.default_rng(0)
    img = (rng.normal(128, 40, (256, 256, 3))).clip(0, 255).astype(np.uint8)
    img = cv2.GaussianBlur(img, (5, 5), 0)
    ok, buf = cv2.imencode(".jpg", img)
    return "data:image/jpeg;base64," + base64.b64encode(buf).decode()


def test_ws_roundtrip():
    client = TestClient(app)
    with client.websocket_connect("/ws") as ws:
        for seq in range(1, 6):
            ws.send_json({"type": "frame", "seq": seq, "image": fake_face_jpeg(), "face_px": 200,
                          "landmarks": {
                              "face_oval": [[100,100], [150,100], [150,150], [100,150]],
                              "neck": [[110,160], [140,160], [140,250], [110,250]]
                          },
                          "blink": {"bpm": 2.0, "observed_s": 30}})
            out = ws.receive_json()
            assert out["type"] == "result" and out["seq"] == seq
            assert "heatmap" in out
            assert len(out["heatmap"]["grid"]) == 16
        print(f"Último veredito: {out['status']} (Risco: {out['risk']})")
        print(f"Heatmap: {out['heatmap']['method']} com {len(out['heatmap']['regions'])} regiões suspeitas.")


def test_bad_frame_does_not_kill_session():
    client = TestClient(app)
    with client.websocket_connect("/ws") as ws:
        ws.send_json({"type": "frame", "seq": 1, "image": "data:image/jpeg;base64,AAAA"})
        assert ws.receive_json()["type"] == "error"


if __name__ == "__main__":
    test_ws_roundtrip(); test_bad_frame_does_not_kill_session(); print("OK")
