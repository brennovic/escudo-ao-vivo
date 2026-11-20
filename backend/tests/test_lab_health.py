"""Testes do contrato GET /api/v1/health, verificação de SHA-256 e CORS (VJ-20)."""
from __future__ import annotations

import hashlib
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from analyzers.custom_onnx_detector import (
    CustomONNXDetector,
    MODEL_ID,
    SHA256_ESPERADO,
)
from main import CORS_ORIGINS_PERMITIDAS, app

REPO_DIR = Path(__file__).resolve().parents[2]
CANDIDATOS_MODELO_REAL = (
    REPO_DIR / "effb0_deepfake_fp32V2.onnx",
    REPO_DIR / "backend" / "models" / "effb0_deepfake_fp32V2.onnx",
    REPO_DIR / "backend" / "models" / "effb0_deepfake_fp32.onnx",
)


def _localizar_modelo_real() -> Path | None:
    for caminho in CANDIDATOS_MODELO_REAL:
        if caminho.is_file():
            return caminho
    return None


MODELO_REAL = _localizar_modelo_real()


@pytest.fixture(autouse=True)
def _limpar_singleton():
    CustomONNXDetector.reset_instance()
    yield
    CustomONNXDetector.reset_instance()


def test_health_sem_arquivo_modelo(monkeypatch, tmp_path: Path):
    inexistente = tmp_path / "nao_existe.onnx"
    monkeypatch.setenv("VERAZ_MODEL_PATH", str(inexistente))

    client = TestClient(app)
    resp = client.get("/api/v1/health")
    assert resp.status_code == 200
    body = resp.json()

    assert body["status"] == "ok"
    assert body["offline"] is True
    assert body["modelo"] == {
        "id": MODEL_ID,
        "disponivel": False,
        "sha256": None,
        "sha256_ok": False,
    }


def test_health_com_arquivo_falso_hash_errado(monkeypatch, tmp_path: Path):
    falso = tmp_path / "modelo_adulterado.onnx"
    conteudo = b"conteudo-falso-que-nao-e-o-effb0-fp32-v2"
    falso.write_bytes(conteudo)
    hash_falso = hashlib.sha256(conteudo).hexdigest()

    monkeypatch.setenv("VERAZ_MODEL_PATH", str(falso))

    client = TestClient(app)
    resp = client.get("/api/v1/health")
    assert resp.status_code == 200
    body = resp.json()

    assert body["status"] == "ok"
    assert body["offline"] is True
    assert body["modelo"]["id"] == MODEL_ID
    assert body["modelo"]["disponivel"] is False
    assert body["modelo"]["sha256"] == hash_falso
    assert body["modelo"]["sha256_ok"] is False


def test_nao_carrega_int8_nem_vit_no_caminho_automatico(monkeypatch, tmp_path: Path):
    # Mesmo se o usuário apontar para uma pasta só com int8 ou deepfake_detector_custom.onnx,
    # nenhum deles é carregado pelo caminho explícito ou automático.
    (tmp_path / "effb0_deepfake_int8.onnx").write_bytes(b"int8-fake")
    (tmp_path / "deepfake_detector_custom.onnx").write_bytes(b"vit-fake")
    monkeypatch.chdir(tmp_path)
    monkeypatch.setenv("VERAZ_MODEL_PATH", "")

    det = CustomONNXDetector()
    assert det.load_model() is False
    assert det.is_loaded is False
    assert det.sha256_ok is False


@pytest.mark.parametrize("origem", CORS_ORIGINS_PERMITIDAS)
def test_cors_origens_locais_permitidas(monkeypatch, tmp_path: Path, origem: str):
    monkeypatch.setenv("VERAZ_MODEL_PATH", str(tmp_path / "vazio.onnx"))
    client = TestClient(app)
    resp = client.options(
        "/api/v1/health",
        headers={
            "Origin": origem,
            "Access-Control-Request-Method": "GET",
        },
    )
    assert resp.status_code == 200
    assert resp.headers.get("access-control-allow-origin") == origem


def test_cors_bloqueia_origem_externa(monkeypatch, tmp_path: Path):
    monkeypatch.setenv("VERAZ_MODEL_PATH", str(tmp_path / "vazio.onnx"))
    client = TestClient(app)
    resp = client.get("/api/v1/health", headers={"Origin": "https://site-externo.example"})
    assert resp.status_code == 200
    assert "access-control-allow-origin" not in resp.headers


@pytest.mark.skipif(MODELO_REAL is None, reason="Arquivo effb0_deepfake_fp32V2.onnx ausente neste ambiente")
def test_health_com_modelo_real_verificado(monkeypatch):
    monkeypatch.setenv("VERAZ_MODEL_PATH", str(MODELO_REAL))

    client = TestClient(app)
    resp = client.get("/api/v1/health")
    assert resp.status_code == 200
    body = resp.json()

    assert body == {
        "status": "ok",
        "modelo": {
            "id": MODEL_ID,
            "disponivel": True,
            "sha256": SHA256_ESPERADO,
            "sha256_ok": True,
        },
        "offline": True,
    }
