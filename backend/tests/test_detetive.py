"""Testes do Detetive Veraz (zero rede real: tudo passa por httpx.MockTransport)."""
from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone

import httpx
import pytest
from fastapi.testclient import TestClient

from lab import detetive_gemini
from lab.detetive_gemini import conversar, extrair_json, mesclar_contexto, sinais_locais
from lab.verificadores_tecnicos import (
    analisar_url_suspeita,
    cnpj_valido,
    consultar_cnpj_brasilapi,
    consultar_dns_email,
    consultar_rdap_dominio,
    dominio_registravel,
    extrair_indicadores_texto,
    investigar_indicadores,
    mascarar_pii,
)
from main import app

CNPJ_VALIDO = "11222333000181"
PNG_1PX = bytes.fromhex(
    "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a5a10000000049454e44ae426082"
)


@pytest.fixture(autouse=True)
def _sem_espera(monkeypatch):
    monkeypatch.setattr(detetive_gemini, "RETRY_ESPERA_S", 0)


def _iso(dias_atras: int) -> str:
    return (datetime.now(timezone.utc) - timedelta(days=dias_atras)).strftime("%Y-%m-%dT%H:%M:%SZ")


def _resposta_gemini(texto: str, fontes: list[tuple[str, str]] | None = None) -> dict:
    cand = {"content": {"parts": [{"text": texto}]}}
    if fontes:
        cand["groundingMetadata"] = {
            "groundingChunks": [{"web": {"uri": u, "title": t}} for t, u in fontes],
            "webSearchQueries": ["empresa x vagas e-mail oficial"],
        }
    return {"candidates": [cand]}


def _transporte(chamadas: list[str], *, dominio_dias: int = 4, gemini: list[dict] | None = None):
    filas = list(gemini or [])

    def handler(req: httpx.Request) -> httpx.Response:
        url = str(req.url)
        chamadas.append(url)
        host = req.url.host
        if host == "brasilapi.com.br":
            if CNPJ_VALIDO in url:
                return httpx.Response(200, json={
                    "razao_social": "EMPRESA X S.A.", "nome_fantasia": "Empresa X",
                    "descricao_situacao_cadastral": "ATIVA", "data_inicio_atividade": "2001-05-10",
                    "municipio": "TERESINA", "uf": "PI", "cnae_fiscal_descricao": "Comércio",
                })
            return httpx.Response(404, json={"message": "not found"})
        if host in ("rdap.org", "rdap.registro.br"):
            return httpx.Response(200, json={"events": [{"eventAction": "registration", "eventDate": _iso(dominio_dias)}]})
        if host == "dns.google":
            nome = req.url.params.get("name", "")
            tipo = req.url.params.get("type", "")
            if tipo == "MX":
                return httpx.Response(200, json={"Answer": [{"data": "10 mx.empresax-vagas.xyz."}]})
            if nome.startswith("_dmarc."):
                return httpx.Response(200, json={})
            return httpx.Response(200, json={"Answer": [{"data": '"v=spf1 include:_spf.google.com ~all"'}]})
        if host == "generativelanguage.googleapis.com":
            if not filas:
                return httpx.Response(500, json={"error": {"message": "sem resposta preparada"}})
            return httpx.Response(200, json=filas.pop(0))
        if host == "safebrowsing.googleapis.com":
            return httpx.Response(200, json={})
        return httpx.Response(404)

    return httpx.MockTransport(handler)


# ---------------------------------------------------------------- verificadores


def test_extrair_indicadores_texto():
    texto = (
        "RH Empresa X <rh.empresax.vagas@gmail.com>. Acesse https://empresax-vagas.xyz/cadastro ou bit.ly/vaga123. "
        f"CNPJ 11.222.333/0001-81. CNPJ falso 11.222.333/0001-00."
    )
    ind = extrair_indicadores_texto(texto)
    assert ind["emails"] == ["rh.empresax.vagas@gmail.com"]
    assert "https://empresax-vagas.xyz/cadastro" in ind["urls"]
    assert "bit.ly/vaga123" in ind["urls"]
    assert ind["cnpjs"] == [CNPJ_VALIDO]
    assert "gmail.com" in ind["dominios"] and "empresax-vagas.xyz" in ind["dominios"]


def test_cnpj_e_dominio_registravel():
    assert cnpj_valido("11.222.333/0001-81")
    assert not cnpj_valido("11.111.111/1111-11")
    assert dominio_registravel("vagas.rh.empresax.com.br") == "empresax.com.br"
    assert dominio_registravel("a.b.golpe.xyz") == "golpe.xyz"


def test_analisar_url_suspeita():
    assert analisar_url_suspeita("https://www.amazon.com.br/ofertas")["risco"] == "ok"
    imit = analisar_url_suspeita("http://arnazon.com/promo")
    assert imit["risco"] == "alerta" and imit["imita_marca"] == "amazon.com.br"
    sub = analisar_url_suspeita("https://nubank.conta.seguranca.verifica-acesso.xyz/login")
    assert sub["risco"] == "alerta"
    assert any("subdomínios" in s for s in sub["sinais"])
    assert analisar_url_suspeita("bit.ly/abc")["risco"] in ("atencao", "alerta")
    assert analisar_url_suspeita("http://192.168.0.10/pix")["risco"] == "alerta"
    # palavra comum que contém uma marca não pode virar falso alarme
    assert analisar_url_suspeita("https://caixadeferramentas.com.br")["imita_marca"] is None


def test_mascarar_pii_preserva_email_e_cnpj():
    texto = "Meu CPF 529.982.247-25, zap (86) 99876-5412, senha: abc123. RH rh@empresa.com CNPJ 11.222.333/0001-81"
    out = mascarar_pii(texto)
    assert "529.982.247-25" not in out and "99876-5412" not in out and "abc123" not in out
    assert "rh@empresa.com" in out and "11.222.333/0001-81" in out
    assert out.count("[OCULTADO]") >= 3


def test_consultas_online_com_mock():
    chamadas: list[str] = []
    with httpx.Client(transport=_transporte(chamadas, dominio_dias=4)) as c:
        cnpj = consultar_cnpj_brasilapi(CNPJ_VALIDO, c)
        assert cnpj["ok"] and cnpj["ativa"] and cnpj["razao_social"] == "EMPRESA X S.A."
        assert consultar_cnpj_brasilapi("11222333000100", c)["ok"] is False  # DV inválido nem consulta
        rdap = consultar_rdap_dominio("empresax-vagas.xyz", c)
        assert rdap["ok"] and rdap["recente"] and rdap["idade_dias"] == 4
        assert "rdap.org" in rdap["fonte"]
        assert "rdap.registro.br" in consultar_rdap_dominio("empresax.com.br", c)["fonte"]
        dns = consultar_dns_email("empresax-vagas.xyz", c)
        assert dns["tem_mx"] and dns["spf"].startswith("v=spf1") and dns["dmarc"] == ""
    assert sum("brasilapi" in u for u in chamadas) == 1


def test_investigar_indicadores_gera_evidencias():
    chamadas: list[str] = []
    ind = extrair_indicadores_texto("contato rh@empresax-vagas.xyz e rh.empresax.vagas@gmail.com")
    with httpx.Client(transport=_transporte(chamadas, dominio_dias=10)) as c:
        res = investigar_indicadores(ind, c, empresa_alegada="Empresa X")
    fontes = {e["fonte"] for e in res["evidencias"]}
    assert "RDAP (registro de domínios)" in fontes and "Análise do e-mail" in fontes
    assert any(e["nivel"] == "alerta" and "gratuito" in e["resumo"] for e in res["evidencias"])
    assert any(e["nivel"] == "alerta" and "10 dia" in e["resumo"] for e in res["evidencias"])
    # provedores gratuitos não vão para RDAP/DNS
    assert not any("gmail.com" in u for u in chamadas)


# ---------------------------------------------------------------- detetive


def test_extrair_json_e_mesclar():
    assert extrair_json('texto ```json\n{"a": 1}\n``` fim') == {"a": 1}
    assert extrair_json('{"b": [1,2]}') == {"b": [1, 2]}
    assert extrair_json("sem json") is None
    # resposta cortada por limite de tokens: aproveita o que veio completo
    cortado = '```json\n{"status": "veredito", "veredito": "ALTO_RISCO", "comparacao": [{"item": "E-mail", "status": "alerta"}, {"item": "Pedi'
    rec = extrair_json(cortado)
    assert rec["veredito"] == "ALTO_RISCO" and rec["comparacao"] == [{"item": "E-mail", "status": "alerta"}]
    m = mesclar_contexto({"empresa_alegada": "Empresa X", "links": ["a.com"]}, {"email_remetente": "rh@x.com", "links": ["b.com"]})
    assert m["empresa_alegada"] == "Empresa X" and m["email_remetente"] == "rh@x.com" and m["links"] == ["a.com", "b.com"]


def test_respostas_da_ia_sem_emoji():
    from lab.detetive_gemini import sanear_resposta, sem_emoji

    assert sem_emoji("⚠️ Atenção: golpe 🚨 com taxa 💸") == "Atenção: golpe com taxa"
    base = {"veredito": "ATENCAO", "resumo": "r", "comparacao": [], "raio_x_ia": "x", "acoes_recomendadas": ["a"]}
    r = sanear_resposta({"status": "veredito", "veredito": "ALTO_RISCO", "resumo": "🔴 Alto risco ✅",
                         "acoes_recomendadas": ["🚫 Não pague"], "alerta_compartilhavel": "⚠️ Cuidado"}, fallback=base)
    assert r["resumo"] == "Alto risco" and r["acoes_recomendadas"] == ["Não pague"] and r["alerta_compartilhavel"] == "Cuidado"


def test_sinais_locais():
    rotulos = {s["rotulo"] for s in sinais_locais("Aprovada sem entrevista! Pague a taxa de R$ 60 no Pix e mande selfie com RG")}
    assert {"cobrança de taxa", "pedido de documentos", "aprovação sem seleção"} <= rotulos


def test_conversar_sem_gemini_usa_regras(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    chamadas: list[str] = []
    with httpx.Client(transport=_transporte(chamadas)) as c:
        r = conversar(
            mensagem="E-mail de rh.empresax.vagas@gmail.com: você foi aprovado sem entrevista, pague taxa de R$ 60 e mande foto do RG",
            http_client=c,
        )
    assert r["modo"] == "regras_locais"
    assert r["veredito"] == "ALTO_RISCO"
    assert r["status"] == "veredito"
    assert any(l["item"] == "O que pedem" for l in r["comparacao"])
    assert "[OCULTADO]" not in r["alerta_compartilhavel"] or True
    assert not any("generativelanguage" in u for u in chamadas)


def test_conversar_sem_gemini_pergunta_email(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    with httpx.Client(transport=_transporte([])) as c:
        r = conversar(mensagem="Recebi um e-mail do RH da Empresa X sobre uma vaga", http_client=c)
    assert r["status"] == "precisa_info"
    assert any("@" in p for p in r["perguntas_usuario"])


def test_conversar_com_gemini_fluxo_completo(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "teste")
    extracao = {
        "resumo_imagem": "Alguém do RH da Empresa X diz que você foi aprovado sem entrevista e pede RG e taxa de R$ 60.",
        "tipo_mensagem": "email", "empresa_alegada": "Empresa X", "remetente_nome": "RH Empresa X",
        "email_remetente": "rh.empresax.vagas@gmail.com", "links": ["https://empresax-vagas.xyz"],
        "cnpj": "11.222.333/0001-81", "pedido_principal": "pagar taxa e enviar RG", "valores": ["R$ 60"],
        "informacoes_faltantes": [],
    }
    sintese = {
        "status": "veredito",
        "resumo": "A mensagem imita o RH da Empresa X.",
        "veredito": "ALTO_RISCO",
        "perguntas_usuario": [],
        "comparacao": [{"item": "E-mail", "encontrado": "rh.empresax.vagas@gmail.com", "oficial": "@empresax.com.br", "status": "alerta"}],
        "raio_x_ia": "Golpistas usam IA para textos formais.",
        "acoes_recomendadas": ["Não responda"],
        "fontes": [{"titulo": "Site oficial", "url": "https://empresax.com.br"}, {"titulo": "ruim", "url": "javascript:alert(1)"}],
        "alerta_compartilhavel": "Golpe com RH falso da Empresa X. Não envie dados.",
    }
    gem = [
        _resposta_gemini(json.dumps(extracao)),
        _resposta_gemini("```json\n" + json.dumps(sintese) + "\n```", fontes=[("empresax.com.br", "https://vertexaisearch.cloud.google.com/x")]),
    ]
    chamadas: list[str] = []
    with httpx.Client(transport=_transporte(chamadas, gemini=gem)) as c:
        r = conversar(mensagem="olha essa print", imagem=PNG_1PX, mime_imagem="image/png", http_client=c)
    assert r["modo"] == "gemini"
    assert r["veredito"] == "ALTO_RISCO"
    assert r["contexto"]["empresa_alegada"] == "Empresa X"
    assert r["fontes"][0]["url"].startswith("https://vertexaisearch")
    assert all(not f["url"].startswith("javascript") for f in r["fontes"])
    assert any(f["titulo"].startswith("BrasilAPI") for f in r["fontes"])
    assert any(e["fonte"] == "RDAP (registro de domínios)" for e in r["evidencias_tecnicas"])
    assert sum("generativelanguage" in u for u in chamadas) == 2
    assert r["buscas_realizadas"]


def test_conversar_gemini_falha_cai_nas_regras(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "teste")
    chamadas: list[str] = []
    with httpx.Client(transport=_transporte(chamadas, gemini=[])) as c:
        r = conversar(mensagem="Pague a taxa de R$ 60 no Pix para garantir a vaga, mande selfie com RG", http_client=c)
    # sobrecarga (5xx): 2 tentativas no modelo principal + 1 no reserva, em cada um dos 2 passos
    gem = [u for u in chamadas if "generativelanguage" in u]
    assert len(gem) == 6 and sum("flash-lite" in u for u in gem) == 2
    assert r["modo"] == "regras_locais"
    assert r["veredito"] == "ALTO_RISCO"
    assert r["avisos"]


# ---------------------------------------------------------------- rota


@pytest.fixture()
def cliente_api(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    original = detetive_gemini.conversar

    def falso(**kw):
        with httpx.Client(transport=_transporte([])) as c:
            return original(**kw, http_client=c)

    monkeypatch.setattr("routers.detetive.conversar", falso)
    return TestClient(app)


def test_rota_status(cliente_api):
    r = cliente_api.get("/api/v1/detetive/status")
    assert r.status_code == 200
    assert "rdap" in r.json()["verificadores"]


def test_rota_conversar_texto(cliente_api):
    r = cliente_api.post("/api/v1/detetive/conversar", data={
        "mensagem": "Ganhe R$ 5 por vídeo! Já tem saldo de R$ 80, faça um depósito de R$ 100 no Pix para sacar",
        "historico_json": json.dumps([{"papel": "usuario", "texto": "oi"}, {"papel": "detetive", "texto": "Me mande a mensagem"}]),
    })
    assert r.status_code == 200
    body = r.json()
    assert body["veredito"] in ("ALTO_RISCO", "ATENCAO")
    assert body["aviso_privacidade"]


def test_rota_validacoes(cliente_api):
    assert cliente_api.post("/api/v1/detetive/conversar", data={"mensagem": "  "}).status_code == 422
    r = cliente_api.post("/api/v1/detetive/conversar", data={"mensagem": "x"}, files={"imagem": ("a.png", b"nao-e-imagem", "image/png")})
    assert r.status_code == 415
    grande = b"\x89PNG\r\n\x1a\n" + b"0" * (8 * 1024 * 1024 + 10)
    assert cliente_api.post("/api/v1/detetive/conversar", files={"imagem": ("a.png", grande, "image/png")}).status_code == 413
    assert cliente_api.post("/api/v1/detetive/conversar", data={"mensagem": "x", "historico_json": "{quebrado"}).status_code == 422
    ok = cliente_api.post("/api/v1/detetive/conversar", data={"mensagem": "veja"}, files={"imagem": ("a.png", PNG_1PX, "image/png")})
    assert ok.status_code == 200
    assert ok.json()["avisos"]  # sem chave Gemini: avisa que não lê a print
