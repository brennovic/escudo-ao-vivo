"""Testes do endpoint POST /api/v1/lab/analisar, gate, decisão e ética (VJ-21 / VJ-22)."""
from __future__ import annotations

import base64
import json
from pathlib import Path

import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient

from analyzers.custom_onnx_detector import CustomONNXDetector, MODEL_ID, SHA256_ESPERADO
from lab.decision import carregar_limiares, decidir_por_scores
from lab.textos import (
    AVISO_FIXO,
    TEXTO_COMPRESSAO_FORTE,
    TEXTOS_INCONCLUSIVO,
    TEXTOS_POR_ESTADO,
)
from main import app

REPO_DIR = Path(__file__).resolve().parents[2]
MODELO_REAL = next(
    (
        p
        for p in (
            REPO_DIR / "effb0_deepfake_fp32V2.onnx",
            REPO_DIR / "backend" / "models" / "effb0_deepfake_fp32V2.onnx",
            REPO_DIR / "backend" / "models" / "effb0_deepfake_fp32.onnx",
        )
        if p.is_file()
    ),
    None,
)


def _jpeg_b64(img_bgr: np.ndarray, qualidade: int = 85) -> str:
    ok, buf = cv2.imencode(".jpg", img_bgr, [cv2.IMWRITE_JPEG_QUALITY, qualidade])
    assert ok
    return base64.b64encode(buf.tobytes()).decode("ascii")


def _imagem_rosto_nitido(cor_fundo: int = 135) -> np.ndarray:
    """Imagem sintética com alto detalhe (passa no gate de nitidez e brilho)."""
    img = np.full((256, 256, 3), cor_fundo, dtype=np.uint8)
    cv2.ellipse(img, (128, 128), (72, 92), 0, 0, 360, (175, 150, 140), -1)
    cv2.circle(img, (100, 105), 11, (25, 25, 25), -1)
    cv2.circle(img, (156, 105), 11, (25, 25, 25), -1)
    cv2.circle(img, (100, 105), 4, (250, 250, 250), -1)
    cv2.circle(img, (156, 105), 4, (250, 250, 250), -1)
    cv2.line(img, (84, 86), (116, 86), (35, 28, 22), 3)
    cv2.line(img, (140, 86), (172, 86), (35, 28, 22), 3)
    cv2.line(img, (128, 110), (128, 145), (120, 95, 85), 3)
    cv2.ellipse(img, (128, 166), (26, 11), 0, 0, 180, (80, 48, 48), 3)
    return img


def _imagem_borrada() -> np.ndarray:
    return cv2.GaussianBlur(_imagem_rosto_nitido(), (25, 25), 8.0)


def _quadros_payload(img_bgr: np.ndarray, n: int = 4, rosto: bool = True, lado: float = 180.0):
    b64 = _jpeg_b64(img_bgr)
    return [
        {"imagem_jpeg_b64": b64, "rosto_detectado": rosto, "lado_rosto_px": lado}
        for _ in range(n)
    ]


class _DetectorStub:
    """Stub determinístico sem estado para testar a camada de decisão e isolamento."""

    def __init__(self, scores_ou_fn, disponivel: bool = True):
        self.model_id = MODEL_ID
        self.sha256 = SHA256_ESPERADO if disponivel else None
        self.sha256_ok = disponivel
        self.is_loaded = disponivel
        self.session = object() if disponivel else None
        self._scores_ou_fn = scores_ou_fn
        self._idx = 0

    def status_modelo(self):
        return {
            "id": self.model_id,
            "disponivel": self.is_loaded,
            "sha256": self.sha256,
            "sha256_ok": self.sha256_ok,
        }

    def predict_pure(self, crop_bgr: np.ndarray) -> tuple[float, float]:
        if callable(self._scores_ou_fn):
            val = self._scores_ou_fn(crop_bgr)
            return float(val), 2.5
        val = self._scores_ou_fn[self._idx % len(self._scores_ou_fn)]
        self._idx += 1
        return float(val), 2.5


@pytest.fixture
def pasta_amostras(monkeypatch, tmp_path: Path) -> Path:
    """Cria diretório temporário com 2 amostras sintéticas registradas."""
    (tmp_path / "brenno_real_01.mp4").write_bytes(b"video-real-ficticio-para-teste")
    (tmp_path / "brenno_manipulado_01.mp4").write_bytes(b"video-manipulado-ficticio-para-teste")
    (tmp_path / "README_CONSENT.md").write_text("# Consentimento de teste\n", encoding="utf-8")
    monkeypatch.setenv("VERAZ_ASSETS_DIR", str(tmp_path))
    return tmp_path


@pytest.fixture(autouse=True)
def _limpar_singleton():
    CustomONNXDetector.reset_instance()
    yield
    CustomONNXDetector.reset_instance()


def _validar_contrato_resposta(body: dict):
    chaves_raiz = {
        "estado",
        "motivo",
        "titulo",
        "mensagem_pedagogica",
        "o_que_fazer",
        "quadros",
        "detalhes_tecnicos",
        "aviso",
    }
    assert set(body.keys()) == chaves_raiz
    assert body["estado"] in {"INDICIOS", "SEM_INDICIOS_SUFICIENTES", "INCONCLUSIVO"}
    assert isinstance(body["titulo"], str) and body["titulo"]
    assert isinstance(body["mensagem_pedagogica"], str) and body["mensagem_pedagogica"]
    assert isinstance(body["o_que_fazer"], list) and len(body["o_que_fazer"]) >= 2
    assert body["aviso"] == AVISO_FIXO

    assert set(body["quadros"].keys()) == {"recebidos", "aprovados_no_gate"}
    assert isinstance(body["quadros"]["recebidos"], int)
    assert isinstance(body["quadros"]["aprovados_no_gate"], int)

    det = body["detalhes_tecnicos"]
    assert set(det.keys()) == {
        "modelo_id",
        "sha256_curto",
        "score_medio",
        "dispersao",
        "limiares",
        "calibrado",
        "latencia_ms",
    }
    assert set(det["limiares"].keys()) == {"baixo", "alto"}
    assert isinstance(det["calibrado"], bool)
    assert isinstance(det["latencia_ms"], int) and det["latencia_ms"] >= 0

    if body["estado"] == "INCONCLUSIVO":
        assert body["motivo"] in {
            "modelo_indisponivel",
            "sem_rosto",
            "rosto_pequeno",
            "baixa_qualidade",
            "faixa_de_incerteza",
            "quadros_discordantes",
            "erro_inferencia",
        }
    else:
        assert body["motivo"] is None


def test_sem_modelo_retorna_inconclusivo_modelo_indisponivel(monkeypatch, pasta_amostras, tmp_path):
    monkeypatch.setenv("VERAZ_MODEL_PATH", str(tmp_path / "ausente.onnx"))
    client = TestClient(app)

    resp = client.post(
        "/api/v1/lab/analisar",
        json={
            "amostra_id": "brenno_real_01",
            "transformacao": "original",
            "quadros": _quadros_payload(_imagem_rosto_nitido(), n=4),
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    _validar_contrato_resposta(body)
    assert body["estado"] == "INCONCLUSIVO"
    assert body["motivo"] == "modelo_indisponivel"
    assert body["detalhes_tecnicos"]["score_medio"] is None
    assert body["detalhes_tecnicos"]["sha256_curto"] is None


def test_quadro_borrado_retorna_baixa_qualidade(monkeypatch, pasta_amostras):
    stub = _DetectorStub([0.95])
    monkeypatch.setattr("routers.lab._obter_detector", lambda: stub)
    client = TestClient(app)

    resp = client.post(
        "/api/v1/lab/analisar",
        json={
            "amostra_id": "brenno_manipulado_01",
            "transformacao": "desfoque",
            "quadros": _quadros_payload(_imagem_borrada(), n=4),
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    _validar_contrato_resposta(body)
    assert body["estado"] == "INCONCLUSIVO"
    assert body["motivo"] == "baixa_qualidade"
    assert body["quadros"]["aprovados_no_gate"] == 0
    assert body["detalhes_tecnicos"]["score_medio"] is None


def test_quadro_brilho_extremo_retorna_baixa_qualidade(monkeypatch, pasta_amostras):
    stub = _DetectorStub([0.95])
    monkeypatch.setattr("routers.lab._obter_detector", lambda: stub)
    client = TestClient(app)

    escuro = np.full((256, 256, 3), 8, dtype=np.uint8)
    resp = client.post(
        "/api/v1/lab/analisar",
        json={
            "amostra_id": "brenno_real_01",
            "transformacao": "original",
            "quadros": _quadros_payload(escuro, n=4),
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    _validar_contrato_resposta(body)
    assert body["estado"] == "INCONCLUSIVO"
    assert body["motivo"] == "baixa_qualidade"


def test_sem_rosto_retorna_inconclusivo_sem_rosto(monkeypatch, pasta_amostras):
    stub = _DetectorStub([0.95])
    monkeypatch.setattr("routers.lab._obter_detector", lambda: stub)
    client = TestClient(app)

    resp = client.post(
        "/api/v1/lab/analisar",
        json={
            "amostra_id": "brenno_real_01",
            "transformacao": "original",
            "quadros": _quadros_payload(_imagem_rosto_nitido(), n=4, rosto=False, lado=0),
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    _validar_contrato_resposta(body)
    assert body["estado"] == "INCONCLUSIVO"
    assert body["motivo"] == "sem_rosto"


def test_rosto_pequeno_retorna_inconclusivo_rosto_pequeno(monkeypatch, pasta_amostras):
    stub = _DetectorStub([0.95])
    monkeypatch.setattr("routers.lab._obter_detector", lambda: stub)
    client = TestClient(app)

    resp = client.post(
        "/api/v1/lab/analisar",
        json={
            "amostra_id": "brenno_real_01",
            "transformacao": "rosto_pequeno",
            "quadros": _quadros_payload(_imagem_rosto_nitido(), n=4, rosto=True, lado=42),
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    _validar_contrato_resposta(body)
    assert body["estado"] == "INCONCLUSIVO"
    assert body["motivo"] == "rosto_pequeno"


def test_limites_payload_422_e_amostra_desconhecida_404(monkeypatch, pasta_amostras):
    stub = _DetectorStub([0.10])
    monkeypatch.setattr("routers.lab._obter_detector", lambda: stub)
    client = TestClient(app)

    # 17 quadros -> 422
    resp_17 = client.post(
        "/api/v1/lab/analisar",
        json={
            "amostra_id": "brenno_real_01",
            "transformacao": "original",
            "quadros": _quadros_payload(_imagem_rosto_nitido(), n=17),
        },
    )
    assert resp_17.status_code == 422

    # 0 quadros -> 422
    resp_0 = client.post(
        "/api/v1/lab/analisar",
        json={
            "amostra_id": "brenno_real_01",
            "transformacao": "original",
            "quadros": [],
        },
    )
    assert resp_0.status_code == 422

    # Quadro JPEG > 200 kB -> 422
    gigante = b"\xff\xd8\xff\xe0" + (b"\x00" * 205_000) + b"\xff\xd9"
    resp_big = client.post(
        "/api/v1/lab/analisar",
        json={
            "amostra_id": "brenno_real_01",
            "transformacao": "original",
            "quadros": [
                {
                    "imagem_jpeg_b64": base64.b64encode(gigante).decode("ascii"),
                    "rosto_detectado": True,
                    "lado_rosto_px": 180,
                }
            ],
        },
    )
    assert resp_big.status_code == 422

    # ID desconhecido -> 404
    resp_404 = client.post(
        "/api/v1/lab/analisar",
        json={
            "amostra_id": "amostra_que_nao_existe",
            "transformacao": "original",
            "quadros": _quadros_payload(_imagem_rosto_nitido(), n=2),
        },
    )
    assert resp_404.status_code == 404


def test_decisao_3_estados_e_dispersao_e_erro_inferencia(monkeypatch, pasta_amostras, tmp_path):
    monkeypatch.setattr("lab.decision.DEFAULT_CALIBRATION_PATH", tmp_path / "sem_calibracao.json")
    client = TestClient(app)
    quadros = _quadros_payload(_imagem_rosto_nitido(), n=4)

    # 1. INDICIOS (score >= 0.80, dispersao baixa)
    monkeypatch.setattr("routers.lab._obter_detector", lambda: _DetectorStub([0.90, 0.92, 0.88, 0.91]))
    r1 = client.post(
        "/api/v1/lab/analisar",
        json={"amostra_id": "brenno_manipulado_01", "transformacao": "original", "quadros": quadros},
    ).json()
    _validar_contrato_resposta(r1)
    assert r1["estado"] == "INDICIOS"
    assert r1["motivo"] is None
    assert r1["detalhes_tecnicos"]["calibrado"] is False

    # 2. SEM_INDICIOS_SUFICIENTES (score <= 0.30, dispersao baixa)
    monkeypatch.setattr("routers.lab._obter_detector", lambda: _DetectorStub([0.08, 0.12, 0.10, 0.09]))
    r2 = client.post(
        "/api/v1/lab/analisar",
        json={"amostra_id": "brenno_real_01", "transformacao": "original", "quadros": quadros},
    ).json()
    _validar_contrato_resposta(r2)
    assert r2["estado"] == "SEM_INDICIOS_SUFICIENTES"
    assert r2["motivo"] is None

    # 3. INCONCLUSIVO / faixa_de_incerteza
    monkeypatch.setattr("routers.lab._obter_detector", lambda: _DetectorStub([0.52, 0.55, 0.50, 0.53]))
    r3 = client.post(
        "/api/v1/lab/analisar",
        json={"amostra_id": "brenno_real_01", "transformacao": "original", "quadros": quadros},
    ).json()
    _validar_contrato_resposta(r3)
    assert r3["estado"] == "INCONCLUSIVO"
    assert r3["motivo"] == "faixa_de_incerteza"

    # 4. INCONCLUSIVO / quadros_discordantes
    monkeypatch.setattr("routers.lab._obter_detector", lambda: _DetectorStub([0.05, 0.95, 0.05, 0.95]))
    r4 = client.post(
        "/api/v1/lab/analisar",
        json={"amostra_id": "brenno_real_01", "transformacao": "original", "quadros": quadros},
    ).json()
    _validar_contrato_resposta(r4)
    assert r4["estado"] == "INCONCLUSIVO"
    assert r4["motivo"] == "quadros_discordantes"

    # 5. Exceção na inferência -> INCONCLUSIVO / erro_inferencia
    def _explodir(_crop):
        raise RuntimeError("falha simulada no runtime")

    monkeypatch.setattr("routers.lab._obter_detector", lambda: _DetectorStub(_explodir))
    r5 = client.post(
        "/api/v1/lab/analisar",
        json={"amostra_id": "brenno_real_01", "transformacao": "original", "quadros": quadros},
    ).json()
    _validar_contrato_resposta(r5)
    assert r5["estado"] == "INCONCLUSIVO"
    assert r5["motivo"] == "erro_inferencia"


def test_duas_requisicoes_seguidas_nao_se_influenciam(monkeypatch, pasta_amostras):
    # O detector devolve score baseado apenas no brilho médio do quadro (sem estado interno).
    def _score_por_imagem(crop_bgr: np.ndarray) -> float:
        return 0.94 if float(np.mean(crop_bgr)) > 150.0 else 0.09

    stub = _DetectorStub(_score_por_imagem)
    monkeypatch.setattr("routers.lab._obter_detector", lambda: stub)
    client = TestClient(app)

    # Requisição 1: amostra manipulada (imagem mais clara -> score 0.94 -> INDICIOS)
    r1 = client.post(
        "/api/v1/lab/analisar",
        json={
            "amostra_id": "brenno_manipulado_01",
            "transformacao": "original",
            "quadros": _quadros_payload(_imagem_rosto_nitido(cor_fundo=175), n=4),
        },
    ).json()
    assert r1["estado"] == "INDICIOS"
    assert r1["detalhes_tecnicos"]["score_medio"] == pytest.approx(0.94, abs=1e-3)

    # Requisição 2 imediatamente após: amostra real (imagem menos clara -> score 0.09 -> SEM_INDICIOS_SUFICIENTES)
    r2 = client.post(
        "/api/v1/lab/analisar",
        json={
            "amostra_id": "brenno_real_01",
            "transformacao": "original",
            "quadros": _quadros_payload(_imagem_rosto_nitido(cor_fundo=110), n=4),
        },
    ).json()
    assert r2["estado"] == "SEM_INDICIOS_SUFICIENTES"
    assert r2["detalhes_tecnicos"]["score_medio"] == pytest.approx(0.09, abs=1e-3)


def test_calibracao_opcional(tmp_path: Path):
    sem_arquivo = carregar_limiares(tmp_path / "nao_existe.json")
    assert sem_arquivo.calibrado is False
    assert sem_arquivo.baixo == 0.30
    assert sem_arquivo.alto == 0.80

    cal_file = tmp_path / "calibration.json"
    cal_file.write_text(
        json.dumps(
            {
                "n_amostras": 6,
                "limiares": {"baixo": 0.25, "alto": 0.75},
                "dispersao_max": 0.22,
            }
        ),
        encoding="utf-8",
    )
    com_arquivo = carregar_limiares(cal_file)
    assert com_arquivo.calibrado is True
    assert com_arquivo.baixo == 0.25
    assert com_arquivo.alto == 0.75

    dec = decidir_por_scores([0.78, 0.79], limiares=com_arquivo)
    assert dec.estado == "INDICIOS"
    assert dec.limiares.calibrado is True


def test_listagem_amostras_e_seguranca_lab_media(pasta_amostras):
    client = TestClient(app)
    resp = client.get("/api/v1/lab/amostras")
    assert resp.status_code == 200
    itens = resp.json()
    ids = {i["id"] for i in itens}
    assert ids == {"brenno_real_01", "brenno_manipulado_01"}
    for item in itens:
        assert set(item.keys()) == {"id", "titulo", "origem", "arquivo", "consentimento"}
        assert item["arquivo"].startswith("/lab-media/")

    # Arquivo autorizado acessível
    media_ok = client.get("/lab-media/brenno_real_01.mp4")
    assert media_ok.status_code == 200

    # README_CONSENT.md não é servido em /lab-media/
    media_readme = client.get("/lab-media/README_CONSENT.md")
    assert media_readme.status_code == 404


def test_regras_eticas_em_todos_os_textos_pedagogicos():
    proibidos = (
        "100%",
        "autêntico",
        "autentico",
        "seguro",
        "com certeza",
        "é golpe",
        "é real",
        "é falso",
    )
    todos = (
        list(TEXTOS_POR_ESTADO.values())
        + list(TEXTOS_INCONCLUSIVO.values())
        + [TEXTO_COMPRESSAO_FORTE]
    )
    for bloco in todos:
        combinado = " ".join([bloco.titulo, bloco.mensagem_pedagogica, *bloco.o_que_fazer]).lower()
        for termo in proibidos:
            assert termo not in combinado, f"Termo proibido '{termo}' encontrado em: {bloco.titulo}"
        acoes_juntas = " ".join(bloco.o_que_fazer).lower()
        assert "outro canal" in acoes_juntas
        assert "palavra-segredo" in acoes_juntas


@pytest.mark.skipif(MODELO_REAL is None, reason="Arquivo effb0_deepfake_fp32V2.onnx ausente neste ambiente")
def test_integracao_com_modelo_onnx_real(monkeypatch, pasta_amostras):
    monkeypatch.setenv("VERAZ_MODEL_PATH", str(MODELO_REAL))
    client = TestClient(app)

    # 1. Quadros nítidos passam no gate e executam inferência real sem erro
    r_ok = client.post(
        "/api/v1/lab/analisar",
        json={
            "amostra_id": "brenno_real_01",
            "transformacao": "original",
            "quadros": _quadros_payload(_imagem_rosto_nitido(), n=4),
        },
    )
    assert r_ok.status_code == 200
    body_ok = r_ok.json()
    _validar_contrato_resposta(body_ok)
    assert body_ok["quadros"]["aprovados_no_gate"] == 4
    assert body_ok["detalhes_tecnicos"]["sha256_curto"] == SHA256_ESPERADO[:8]
    assert body_ok["detalhes_tecnicos"]["score_medio"] is not None

    # 2. Quadros borrados são retidos pelo gate antes da inferência
    r_blur = client.post(
        "/api/v1/lab/analisar",
        json={
            "amostra_id": "brenno_real_01",
            "transformacao": "desfoque",
            "quadros": _quadros_payload(_imagem_borrada(), n=4),
        },
    )
    assert r_blur.status_code == 200
    body_blur = r_blur.json()
    _validar_contrato_resposta(body_blur)
    assert body_blur["estado"] == "INCONCLUSIVO"
    assert body_blur["motivo"] == "baixa_qualidade"
    assert body_blur["detalhes_tecnicos"]["score_medio"] is None
