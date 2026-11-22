"""Testes offline (com mocks, zero rede) do modo experimental online (/api/v1/lab/online/*)."""
from __future__ import annotations

import io
import numpy as np
import cv2
import httpx
from fastapi.testclient import TestClient
from scipy.io import wavfile

from lab.contexto_online import extrair_palavras_chave, verificar_contexto_online
from lab.ia_online import (
    DetectorAudioIAOnline,
    DetectorVideoIAOnline,
    filtrar_trechos_com_fala,
)
from main import app


def _imagem_png_bytes(cor: int = 140, borrada: bool = False) -> bytes:
    img = np.full((256, 256, 3), cor, dtype=np.uint8)
    cv2.circle(img, (128, 128), 64, (200, 120, 90), -1)
    cv2.line(img, (30, 30), (220, 220), (25, 25, 25), 4)
    cv2.line(img, (220, 30), (30, 220), (240, 240, 240), 4)
    if borrada:
        img = cv2.GaussianBlur(img, (41, 41), 15.0)
    ok, buf = cv2.imencode(".png", img)
    assert ok
    return buf.tobytes()


def _wav_bytes(duracao_s: float = 2.0, amplitude: float = 0.3, sr: int = 16_000, silencio_bordas_s: float = 0.0) -> bytes:
    t = np.linspace(0, duracao_s, int(sr * duracao_s), endpoint=False)
    sinal = (amplitude * np.sin(2 * np.pi * 440.0 * t)).astype(np.float32)
    if silencio_bordas_s > 0:
        pad = np.zeros(int(sr * silencio_bordas_s), dtype=np.float32)
        sinal = np.concatenate([pad, sinal, pad])
    pcm = (np.clip(sinal, -1.0, 1.0) * 32767).astype(np.int16)
    buf = io.BytesIO()
    wavfile.write(buf, sr, pcm)
    return buf.getvalue()


def test_status_online():
    client = TestClient(app)
    resp = client.get("/api/v1/lab/online/status")
    assert resp.status_code == 200
    body = resp.json()
    assert body["modo"] == "experimental_online"
    assert "Ateeqq" in body["video_ia_modelo"]
    assert "wavlm" in body["audio_ia_modelo_preciso"].lower()
    assert "whisper-base" in body["whisper_modelo"]
    assert body["noticias_abertas_disponivel"] is True


def test_analisar_video_ia_gate_nitidez_e_ensemble(monkeypatch):
    det = DetectorVideoIAOnline(model_name="stub/siglip", ensemble_model_name="stub/vit")
    det._pipe = lambda _img: [{"label": "ai", "score": 0.91}, {"label": "hum", "score": 0.09}]
    det._pipe_ensemble = lambda _img: [{"label": "artificial", "score": 0.87}, {"label": "human", "score": 0.13}]
    monkeypatch.setattr("routers.lab_online._obter_detector_video", lambda: det)

    client = TestClient(app)

    # 1. Imagem nítida com ensemble concordante -> INDICIOS
    resp = client.post(
        "/api/v1/lab/online/analisar-video-ia",
        data={"usar_ensemble": "true"},
        files={"arquivo": ("teste.png", _imagem_png_bytes(), "image/png")},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["estado"] == "INDICIOS"
    assert "stub/siglip + stub/vit" == body["detalhes_tecnicos"]["modelo_id"]
    assert body["detalhes_tecnicos"]["score_medio"] == 0.89

    # 2. Ensemble discordante (> 0.35) -> INCONCLUSIVO / quadros_discordantes
    det._pipe_ensemble = lambda _img: [{"label": "artificial", "score": 0.10}, {"label": "human", "score": 0.90}]
    r_disc = client.post(
        "/api/v1/lab/online/analisar-video-ia",
        data={"usar_ensemble": "true"},
        files={"arquivo": ("teste.png", _imagem_png_bytes(), "image/png")},
    ).json()
    assert r_disc["estado"] == "INCONCLUSIVO"
    assert r_disc["motivo"] == "quadros_discordantes"

    # 3. Imagem muito borrada -> retida no gate (INCONCLUSIVO / baixa_qualidade)
    r_blur = client.post(
        "/api/v1/lab/online/analisar-video-ia",
        files={"arquivo": ("borrada.png", _imagem_png_bytes(borrada=True), "image/png")},
    ).json()
    assert r_blur["estado"] == "INCONCLUSIVO"
    assert r_blur["motivo"] == "baixa_qualidade"

    # 4. Extensão não suportada -> 415
    r_415 = client.post(
        "/api/v1/lab/online/analisar-video-ia",
        files={"arquivo": ("malware.exe", b"1234", "application/octet-stream")},
    )
    assert r_415.status_code == 415


def test_vad_e_analisar_audio_ia_perfis(monkeypatch):
    # VAD remove silêncio das bordas e preserva fala ativa
    sr = 16_000
    fala = 0.25 * np.sin(2 * np.pi * 440.0 * np.linspace(0, 2.0, sr * 2, endpoint=False)).astype(np.float32)
    com_silencio = np.concatenate([np.zeros(sr * 3, dtype=np.float32), fala, np.zeros(sr * 3, dtype=np.float32)])
    filtrado = filtrar_trechos_com_fala(com_silencio, sample_rate=sr)
    assert 1.75 <= len(filtrado) / sr <= 2.25

    det_xlsr = DetectorAudioIAOnline(model_name="stub/wav2vec2-xlsr")
    det_xlsr._pipe = lambda _inp: [{"label": "fake", "score": 0.88}, {"label": "real", "score": 0.12}]
    monkeypatch.setattr("routers.lab_online._obter_detector_audio", lambda perfil="preciso": det_xlsr)

    client = TestClient(app)
    r_ok = client.post(
        "/api/v1/lab/online/analisar-audio-ia",
        data={"perfil": "preciso"},
        files={"arquivo": ("voz.wav", _wav_bytes(duracao_s=2.0, amplitude=0.3, silencio_bordas_s=2.0), "audio/wav")},
    )
    assert r_ok.status_code == 200
    body = r_ok.json()
    assert body["estado"] == "INDICIOS"
    assert body["detalhes_tecnicos"]["score_medio"] == 0.88

    # Áudio silencioso -> INCONCLUSIVO / baixa_qualidade
    r_sil = client.post(
        "/api/v1/lab/online/analisar-audio-ia",
        files={"arquivo": ("silencio.wav", _wav_bytes(duracao_s=2.0, amplitude=0.0), "audio/wav")},
    ).json()
    assert r_sil["estado"] == "INCONCLUSIVO"
    assert r_sil["motivo"] == "baixa_qualidade"

    # Janelas com 1 trecho de ruído/música (score baixo) e maioria sintética -> aparagem evita falso inconclusivo
    scores_seq = iter([0.12, 0.85, 0.90, 0.88, 0.91, 0.87])
    det_wavlm = DetectorAudioIAOnline(model_name="stub/wavlm-deepfake")
    det_wavlm._pipe = lambda _inp: [{"label": "spoof", "score": next(scores_seq, 0.88)}]
    monkeypatch.setattr("routers.lab_online._obter_detector_audio", lambda perfil="preciso": det_wavlm)
    r_robusto = client.post(
        "/api/v1/lab/online/analisar-audio-ia",
        data={"perfil": "preciso"},
        files={"arquivo": ("voz_longa.wav", _wav_bytes(duracao_s=22.0, amplitude=0.3), "audio/wav")},
    ).json()
    assert r_robusto["estado"] == "INDICIOS"


def test_extrator_palavras_chave_pt():
    frase = "Olha gente urgente esse vídeo diz que a Ponte Estaiada em Teresina caiu hoje em 2026"
    chaves = extrair_palavras_chave(frase, max_palavras=6)
    assert "Ponte" in chaves
    assert "Estaiada" in chaves
    assert "Teresina" in chaves
    assert "2026" in chaves
    assert "olha" not in chaves.lower()
    assert "urgente" not in chaves.lower()


def test_verificar_contexto_com_cloud_vision_e_factcheck_mockados(monkeypatch):
    monkeypatch.setenv("GOOGLE_FACTCHECK_API_KEY", "chave-teste")
    monkeypatch.setenv("GOOGLE_VISION_API_KEY", "chave-vision-teste")
    rss_xml = """<?xml version="1.0" encoding="UTF-8"?>
    <rss version="2.0"><channel>
      <item>
        <title>Ponte em Teresina passa por vistoria em 2022</title>
        <link>https://g1.globo.com/pi/exemplo-noticia</link>
        <pubDate>Tue, 10 May 2022 14:00:00 GMT</pubDate>
        <source>G1 Piauí</source>
      </item>
    </channel></rss>"""

    vision_json = {
        "responses": [
            {
                "webDetection": {
                    "bestGuessLabels": [{"label": "Ponte Estaiada Teresina"}],
                    "webEntities": [
                        {"description": "Teresina", "score": 0.92},
                        {"description": "Ponte João Isidoro França", "score": 0.85},
                    ],
                    "pagesWithMatchingImages": [
                        {
                            "url": "https://portal.exemplo/materia-2022",
                            "pageTitle": "<b>Obra na Ponte Estaiada em 2022</b>",
                            "fullMatchingImages": [{"url": "https://portal.exemplo/img.jpg"}],
                        }
                    ],
                }
            }
        ]
    }

    factcheck_json = {
        "claims": [
            {
                "text": "Vídeo mostra ponte desabando em Teresina",
                "claimReview": [
                    {
                        "textualRating": "Fora de contexto",
                        "publisher": {"name": "Agência Lupa"},
                        "title": "Vídeo antigo circula como se fosse atual",
                        "reviewDate": "2025-03-10",
                        "url": "https://lupa.uol.com.br/exemplo",
                    }
                ],
            }
        ]
    }

    def _handler(request: httpx.Request) -> httpx.Response:
        url = str(request.url)
        if "vision.googleapis.com" in url:
            return httpx.Response(200, json=vision_json)
        if "factchecktools.googleapis.com" in url:
            return httpx.Response(200, json=factcheck_json)
        if "news.google.com/rss" in url:
            return httpx.Response(200, text=rss_xml)
        return httpx.Response(404, json={})

    transport = httpx.MockTransport(_handler)
    with httpx.Client(transport=transport) as fake_client:
        # Mesmo sem descrição digitada, Cloud Vision extrai entidades e alimenta Fact Check + News!
        res = verificar_contexto_online(
            descricao="",
            conteudo_arquivo=_imagem_png_bytes(),
            extensao=".png",
            transcrever_audio=False,
            http_client=fake_client,
        )

    assert "Ponte Estaiada Teresina" in res["entidades_visuais"]
    assert len(res["busca_reversa_visual"]) == 1
    assert res["busca_reversa_visual"][0]["titulo"] == "Obra na Ponte Estaiada em 2022"
    assert res["busca_reversa_visual"][0]["correspondencia"] == "correspondência exata"
    assert len(res["checagens_fatos"]) == 1
    assert res["checagens_fatos"][0]["publicador"] == "Agência Lupa"
    assert len(res["noticias_relacionadas"]) == 1


def test_verificar_contexto_traz_fonte_de_cada_afirmacao_falada(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "chave-gemini-teste")
    monkeypatch.delenv("GOOGLE_FACTCHECK_API_KEY", raising=False)
    monkeypatch.delenv("GOOGLE_VISION_API_KEY", raising=False)

    gemini_payload = {
        "candidates": [
            {
                "content": {
                    "parts": [
                        {
                            "text": (
                                '{"resumo": "O vídeo cita dados sobre o Piauí e uma notícia sobre ponte.",'
                                ' "transcricao_ia": "O Piauí ensina IA nas escolas e a ponte caiu ontem.",'
                                ' "afirmacoes": ['
                                '   {"fala": "O Piauí ensina IA nas escolas", "status": "CONFIRMADO",'
                                '    "explicacao": "Programa estadual de IA nas escolas públicas do Piauí.",'
                                '    "fonte_titulo": "Governo do Piauí", "fonte_url": ""},'
                                '   {"fala": "A ponte caiu ontem", "status": "CONTESTADO",'
                                '    "explicacao": "Nenhuma queda recente foi registrada; trata-se de boato antigo.",'
                                '    "fonte_titulo": "G1 Piauí", "fonte_url": ""}'
                                " ]}"
                            )
                        }
                    ]
                },
                "groundingMetadata": {
                    "groundingChunks": [
                        {"web": {"uri": "https://pi.gov.br/ia-escolas", "title": "Governo do Piauí — IA nas Escolas"}},
                        {"web": {"uri": "https://g1.globo.com/pi/ponte-boato", "title": "G1 Piauí — Ponte não caiu"}},
                    ]
                },
            }
        ]
    }

    def _handler(request: httpx.Request) -> httpx.Response:
        url = str(request.url)
        if "generativelanguage.googleapis.com" in url:
            return httpx.Response(200, json=gemini_payload)
        if "news.google.com/rss" in url:
            return httpx.Response(200, text="<rss version='2.0'><channel></channel></rss>")
        return httpx.Response(404, json={})

    transport = httpx.MockTransport(_handler)
    with httpx.Client(transport=transport) as fake_client:
        res = verificar_contexto_online(
            descricao="O Piauí ensina IA nas escolas e a ponte caiu ontem",
            transcrever_audio=False,
            http_client=fake_client,
        )

    assert len(res["afirmacoes_fontes"]) == 2
    assert res["afirmacoes_fontes"][0]["status"] == "CONFIRMADO"
    assert any("pi.gov.br" in f["url"] for f in res["afirmacoes_fontes"][0]["fontes"])
    assert res["afirmacoes_fontes"][1]["status"] == "CONTESTADO"
    assert any("g1.globo.com" in f["url"] for f in res["afirmacoes_fontes"][1]["fontes"])
    assert res["transcricao_audio"] == "O Piauí ensina IA nas escolas e a ponte caiu ontem."


def test_verificar_contexto_sem_entrada_retorna_422():
    client = TestClient(app)
    resp = client.post("/api/v1/lab/online/verificar-contexto", data={"descricao": ""})
    assert resp.status_code == 422
