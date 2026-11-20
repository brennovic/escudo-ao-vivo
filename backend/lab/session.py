"""Sessão isolada por requisição e catálogo de amostras autorizadas do laboratório.

Garantias:
- Nenhum estado global compartilhado entre requisições (zero contaminação entre amostras).
- Nenhum quadro gravado em disco; logs nunca contêm imagem nem Base64.
- Sem modelo ou hash incorreto -> INCONCLUSIVO / modelo_indisponivel, sempre.
"""
from __future__ import annotations

import base64
import binascii
import json
import logging
import os
import re
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import cv2
import numpy as np

from analyzers.custom_onnx_detector import CustomONNXDetector, MODEL_ID
from lab.decision import ConfigLimiares, carregar_limiares, decidir_por_scores
from lab.gate import avaliar_lote_quadros
from lab.textos import AVISO_FIXO, obter_texto_pedagogico

log = logging.getLogger("escudo.lab.session")

REPO_DIR = Path(__file__).resolve().parents[2]
DEFAULT_ASSETS_DIR = REPO_DIR / "demo_assets_authorized"

MAX_QUADROS = 16
MAX_JPEG_BYTES = 200_000  # 200 kB por quadro
EXTENSOES_MIDIA_PERMITIDAS = {".mp4", ".webm", ".jpg", ".jpeg", ".png"}


class QuadroInvalidoError(ValueError):
    """Quadro fora dos limites ou com codificação JPEG/Base64 inválida."""


@dataclass(frozen=True)
class AmostraAutorizada:
    id: str
    titulo: str
    origem: str
    arquivo_nome: str
    consentimento: str

    def to_public_dict(self) -> dict[str, str]:
        return {
            "id": self.id,
            "titulo": self.titulo,
            "origem": self.origem,
            "arquivo": f"/lab-media/{self.arquivo_nome}",
            "consentimento": self.consentimento,
        }


# Catálogo padrão alinhado ao README_CONSENT.md (só aparecem quando o arquivo existe em disco)
CATALOGO_PADRAO: tuple[AmostraAutorizada, ...] = (
    AmostraAutorizada(
        id="brenno_real_01",
        titulo="Vídeo real (Brenno, autorizado)",
        origem="real",
        arquivo_nome="brenno_real_01.mp4",
        consentimento="README_CONSENT.md#brenno_real_01",
    ),
    AmostraAutorizada(
        id="brenno_manipulado_01",
        titulo="Vídeo manipulado (Brenno, autorizado)",
        origem="manipulado",
        arquivo_nome="brenno_manipulado_01.mp4",
        consentimento="README_CONSENT.md#brenno_manipulado_01",
    ),
)


def obter_pasta_amostras() -> Path:
    """Retorna o diretório de amostras autorizadas (sobregravável via VERAZ_ASSETS_DIR)."""
    env_dir = os.getenv("VERAZ_ASSETS_DIR", "").strip()
    if env_dir:
        return Path(env_dir)
    return DEFAULT_ASSETS_DIR


def _ler_catalogo_json(pasta: Path) -> list[AmostraAutorizada] | None:
    manifesto = pasta / "amostras.json"
    if not manifesto.is_file():
        return None
    try:
        bruto = json.loads(manifesto.read_text(encoding="utf-8"))
        if not isinstance(bruto, list):
            return None
        itens: list[AmostraAutorizada] = []
        for entry in bruto:
            nome_arq = Path(str(entry["arquivo_nome"])).name
            if Path(nome_arq).suffix.lower() not in EXTENSOES_MIDIA_PERMITIDAS:
                continue
            itens.append(
                AmostraAutorizada(
                    id=str(entry["id"]),
                    titulo=str(entry["titulo"]),
                    origem=str(entry.get("origem", "autorizado")),
                    arquivo_nome=nome_arq,
                    consentimento=str(
                        entry.get("consentimento", f"README_CONSENT.md#{entry['id']}")
                    ),
                )
            )
        return itens
    except Exception as exc:
        log.warning("Falha ao ler amostras.json: %s", exc)
        return None


def _ler_catalogo_readme(pasta: Path) -> list[AmostraAutorizada] | None:
    """Lê bloco JSON opcional dentro de demo_assets_authorized/README_CONSENT.md."""
    readme = pasta / "README_CONSENT.md"
    if not readme.is_file():
        return None
    try:
        texto = readme.read_text(encoding="utf-8")
        match = re.search(
            r"<!--\s*CATALOGO_AMOSTRAS_INICIO\s*-->\s*```json\s*(.*?)\s*```\s*<!--\s*CATALOGO_AMOSTRAS_FIM\s*-->",
            texto,
            flags=re.DOTALL,
        )
        if not match:
            return None
        bruto = json.loads(match.group(1))
        if not isinstance(bruto, list):
            return None
        itens: list[AmostraAutorizada] = []
        for entry in bruto:
            nome_arq = Path(str(entry["arquivo_nome"])).name
            if Path(nome_arq).suffix.lower() not in EXTENSOES_MIDIA_PERMITIDAS:
                continue
            itens.append(
                AmostraAutorizada(
                    id=str(entry["id"]),
                    titulo=str(entry["titulo"]),
                    origem=str(entry.get("origem", "autorizado")),
                    arquivo_nome=nome_arq,
                    consentimento=str(
                        entry.get("consentimento", f"README_CONSENT.md#{entry['id']}")
                    ),
                )
            )
        return itens
    except Exception as exc:
        log.warning("Falha ao ler catálogo em README_CONSENT.md: %s", exc)
        return None


def listar_amostras_autorizadas(
    pasta: Path | None = None,
    apenas_existentes: bool = True,
) -> list[AmostraAutorizada]:
    """Lista amostras autorizadas cujo arquivo de mídia está disponível localmente."""
    base = pasta or obter_pasta_amostras()
    catalogo = _ler_catalogo_json(base) or _ler_catalogo_readme(base) or list(CATALOGO_PADRAO)
    if not apenas_existentes:
        return catalogo
    return [a for a in catalogo if (base / a.arquivo_nome).is_file()]


def buscar_amostra_por_id(
    amostra_id: str,
    pasta: Path | None = None,
) -> AmostraAutorizada | None:
    """Busca amostra pelo ID entre os arquivos autorizados presentes em disco."""
    for amostra in listar_amostras_autorizadas(pasta=pasta, apenas_existentes=True):
        if amostra.id == amostra_id:
            return amostra
    return None


def resolver_arquivo_midia(
    nome_arquivo: str,
    pasta: Path | None = None,
) -> Path | None:
    """Resolve com segurança um arquivo de mídia listado nas amostras autorizadas."""
    nome_seguro = Path(nome_arquivo).name
    if nome_seguro != nome_arquivo:
        return None
    if Path(nome_seguro).suffix.lower() not in EXTENSOES_MIDIA_PERMITIDAS:
        return None

    base = (pasta or obter_pasta_amostras()).resolve()
    autorizadas = listar_amostras_autorizadas(pasta=base, apenas_existentes=True)
    if not any(a.arquivo_nome == nome_seguro for a in autorizadas):
        return None

    alvo = (base / nome_seguro).resolve()
    try:
        alvo.relative_to(base)
    except ValueError:
        return None
    return alvo if alvo.is_file() else None


def decodificar_quadro_jpeg(imagem_jpeg_b64: str) -> np.ndarray:
    """Decodifica Base64 (puro ou data URL JPEG) em memória, validando o limite de 200 kB."""
    if not isinstance(imagem_jpeg_b64, str) or not imagem_jpeg_b64.strip():
        raise QuadroInvalidoError("Imagem Base64 ausente.")

    bruto_b64 = imagem_jpeg_b64.strip()
    if bruto_b64.startswith("data:"):
        if "," not in bruto_b64:
            raise QuadroInvalidoError("Data URL malformada.")
        cabecalho, bruto_b64 = bruto_b64.split(",", 1)
        if "image/jpeg" not in cabecalho.lower() and "image/jpg" not in cabecalho.lower():
            raise QuadroInvalidoError("Apenas quadros JPEG são aceitos.")

    # Verificação rápida antes da decodificação para evitar alocação excessiva
    if len(bruto_b64) > (MAX_JPEG_BYTES * 4 // 3 + 16):
        raise QuadroInvalidoError("Quadro JPEG excede o limite de 200 kB.")

    try:
        raw_bytes = base64.b64decode(bruto_b64, validate=True)
    except (binascii.Error, ValueError) as exc:
        raise QuadroInvalidoError("Base64 inválido.") from exc

    if not raw_bytes or len(raw_bytes) > MAX_JPEG_BYTES:
        raise QuadroInvalidoError("Quadro JPEG vazio ou acima de 200 kB.")

    # Magic bytes JPEG (FF D8)
    if len(raw_bytes) < 3 or raw_bytes[:2] != b"\xff\xd8":
        raise QuadroInvalidoError("Conteúdo enviado não é um JPEG válido.")

    arr = np.frombuffer(raw_bytes, dtype=np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None or img.size == 0:
        raise QuadroInvalidoError("Não foi possível decodificar o quadro JPEG.")
    return img


def _montar_resposta(
    *,
    estado: str,
    motivo: str | None,
    transformacao: str,
    recebidos: int,
    aprovados_no_gate: int,
    detector: CustomONNXDetector | None,
    score_medio: float | None,
    dispersao: float | None,
    limiares: ConfigLimiares,
    latencia_ms: int,
) -> dict[str, Any]:
    texto = obter_texto_pedagogico(estado=estado, motivo=motivo, transformacao=transformacao)
    modelo_id = detector.model_id if detector is not None else MODEL_ID
    sha256_curto = (
        detector.sha256[:8]
        if (detector is not None and detector.sha256 and detector.sha256_ok)
        else None
    )

    return {
        "estado": estado,
        "motivo": motivo,
        "titulo": texto.titulo,
        "mensagem_pedagogica": texto.mensagem_pedagogica,
        "o_que_fazer": list(texto.o_que_fazer),
        "quadros": {
            "recebidos": recebidos,
            "aprovados_no_gate": aprovados_no_gate,
        },
        "detalhes_tecnicos": {
            "modelo_id": modelo_id,
            "sha256_curto": sha256_curto,
            "score_medio": score_medio,
            "dispersao": dispersao,
            "limiares": {
                "baixo": limiares.baixo,
                "alto": limiares.alto,
            },
            "calibrado": limiares.calibrado,
            "latencia_ms": latencia_ms,
        },
        "aviso": AVISO_FIXO,
    }


def analisar_sessao_lab(
    *,
    amostra_id: str,
    transformacao: str,
    quadros_decodificados: list[dict[str, Any]],
    detector: CustomONNXDetector,
    calibration_path: Path | None = None,
) -> dict[str, Any]:
    """Executa análise completa e totalmente isolada para uma única requisição."""
    t0 = time.perf_counter()
    recebidos = len(quadros_decodificados)
    limiares = carregar_limiares(calibration_path)

    # 1. Sem modelo ou hash incorreto -> INCONCLUSIVO / modelo_indisponivel, sempre.
    if not (detector.is_loaded and detector.sha256_ok and detector.session is not None):
        latencia_ms = int(round((time.perf_counter() - t0) * 1000))
        log.info(
            "Análise do lab concluída sem modelo (amostra=%s, transformacao=%s, estado=INCONCLUSIVO, motivo=modelo_indisponivel, latencia_ms=%d)",
            amostra_id,
            transformacao,
            latencia_ms,
        )
        return _montar_resposta(
            estado="INCONCLUSIVO",
            motivo="modelo_indisponivel",
            transformacao=transformacao,
            recebidos=recebidos,
            aprovados_no_gate=0,
            detector=detector,
            score_medio=None,
            dispersao=None,
            limiares=limiares,
            latencia_ms=latencia_ms,
        )

    # 2. Gate de presença de rosto e qualidade ANTES da inferência ONNX.
    gate = avaliar_lote_quadros(quadros_decodificados)
    if not gate.aprovado:
        latencia_ms = int(round((time.perf_counter() - t0) * 1000))
        log.info(
            "Análise do lab retida no gate (amostra=%s, transformacao=%s, aprovados=%d/%d, motivo=%s, latencia_ms=%d)",
            amostra_id,
            transformacao,
            gate.aprovados_no_gate,
            gate.recebidos,
            gate.motivo_dominante,
            latencia_ms,
        )
        return _montar_resposta(
            estado="INCONCLUSIVO",
            motivo=gate.motivo_dominante,
            transformacao=transformacao,
            recebidos=gate.recebidos,
            aprovados_no_gate=gate.aprovados_no_gate,
            detector=detector,
            score_medio=None,
            dispersao=None,
            limiares=limiares,
            latencia_ms=latencia_ms,
        )

    # 3. Inferência pura por quadro (sem estado compartilhado entre requisições).
    scores: list[float] = []
    try:
        for crop_bgr in gate.imagens_aprovadas:
            prob_fake, _ = detector.predict_pure(crop_bgr)
            scores.append(prob_fake)
    except Exception as exc:
        latencia_ms = int(round((time.perf_counter() - t0) * 1000))
        log.warning(
            "Erro de inferência no lab (amostra=%s, transformacao=%s, erro=%s, latencia_ms=%d)",
            amostra_id,
            transformacao,
            type(exc).__name__,
            latencia_ms,
        )
        return _montar_resposta(
            estado="INCONCLUSIVO",
            motivo="erro_inferencia",
            transformacao=transformacao,
            recebidos=gate.recebidos,
            aprovados_no_gate=gate.aprovados_no_gate,
            detector=detector,
            score_medio=None,
            dispersao=None,
            limiares=limiares,
            latencia_ms=latencia_ms,
        )

    # 4. Agregação e decisão em 3 estados.
    decisao = decidir_por_scores(scores, limiares=limiares)
    latencia_ms = int(round((time.perf_counter() - t0) * 1000))
    log.info(
        "Análise do lab concluída (amostra=%s, transformacao=%s, aprovados=%d/%d, estado=%s, motivo=%s, latencia_ms=%d)",
        amostra_id,
        transformacao,
        gate.aprovados_no_gate,
        gate.recebidos,
        decisao.estado,
        decisao.motivo,
        latencia_ms,
    )
    return _montar_resposta(
        estado=decisao.estado,
        motivo=decisao.motivo,
        transformacao=transformacao,
        recebidos=gate.recebidos,
        aprovados_no_gate=gate.aprovados_no_gate,
        detector=detector,
        score_medio=decisao.score_medio,
        dispersao=decisao.dispersao,
        limiares=decisao.limiares,
        latencia_ms=latencia_ms,
    )
