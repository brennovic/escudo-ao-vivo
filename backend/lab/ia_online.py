"""Detectores experimentais online via Hugging Face (vídeo/imagem IA e áudio IA).

Upgrades implementados:
- Vídeo/Imagem IA: Ateeqq/ai-vs-human-image-detector (SigLIP moderno) com gate de
  nitidez (Laplaciano) + inferência em lote + opção de dupla verificação (ensemble)
  com dima806/ai_vs_human_generated_image_detection.
- Áudio IA: DavidCombei/wavLM-base-Deepfake_V2 (WavLM treinado no ASVspoof5, mais
  robusto contra TTS moderno e ruído) + perfil rápido (MelodyMachine) + VAD adaptativo
  por energia RMS + normalização por janela + agregação robusta contra ruído/música.
- Mantém rigorosamente os 3 estados éticos: INDICIOS, SEM_INDICIOS_SUFICIENTES, INCONCLUSIVO.
"""
from __future__ import annotations

import logging
import os
import shutil
import subprocess
import tempfile
import threading
import time
from pathlib import Path
from typing import Any

import cv2
import numpy as np
from PIL import Image
from scipy.io import wavfile
from scipy.signal import resample_poly

from lab.decision import ConfigLimiares, decidir_por_scores
from lab.textos import AVISO_FIXO, obter_texto_pedagogico

log = logging.getLogger("escudo.lab.ia_online")

DEFAULT_HF_VIDEO_MODEL = os.getenv(
    "VERAZ_HF_VIDEO_MODEL", "Ateeqq/ai-vs-human-image-detector"
)
DEFAULT_HF_VIDEO_ENSEMBLE_MODEL = os.getenv(
    "VERAZ_HF_VIDEO_ENSEMBLE_MODEL", "dima806/ai_vs_human_generated_image_detection"
)
DEFAULT_HF_AUDIO_MODEL_PRECISO = os.getenv(
    "VERAZ_HF_AUDIO_MODEL", "DavidCombei/wavLM-base-Deepfake_V2"
)
DEFAULT_HF_AUDIO_MODEL_RAPIDO = os.getenv(
    "VERAZ_HF_AUDIO_MODEL_RAPIDO", "MelodyMachine/Deepfake-audio-detection-V2"
)

ROTULOS_FAKE = (
    "fake",
    "artificial",
    "ai",
    "generated",
    "spoof",
    "deepfake",
    "synthetic",
    "manipulated",
    "label_1",
)
ROTULOS_REAL = (
    "real",
    "human",
    "bonafide",
    "authentic",
    "realism",
    "original",
    "label_0",
)

SAMPLE_RATE_ALVO = 16_000
MIN_DURACAO_AUDIO_S = 1.0
MIN_RMS_AUDIO = 0.004
MAX_JANELAS_AUDIO = 8
DURACAO_JANELA_S = 4.0
BLOCO_VAD_S = 0.25

MIN_LAP_VAR_ONLINE = 25.0
BRILHO_MIN_ONLINE = 15.0
BRILHO_MAX_ONLINE = 245.0
CONTRASTE_MIN_ONLINE = 6.0


def ffmpeg_disponivel() -> bool:
    return shutil.which("ffmpeg") is not None


def _extrair_prob_fake(resultados: list[dict[str, Any]]) -> float:
    """Interpreta a saída padrão do pipeline Hugging Face (lista de {label, score})."""
    if not resultados:
        raise RuntimeError("Saída vazia do modelo Hugging Face.")

    for item in resultados:
        rotulo = str(item.get("label", "")).strip().lower()
        if any(chave == rotulo or chave in rotulo.split("_") or chave in rotulo.split() for chave in ROTULOS_FAKE):
            return float(np.clip(float(item["score"]), 0.0, 1.0))

    for item in resultados:
        rotulo = str(item.get("label", "")).strip().lower()
        if any(chave in rotulo for chave in ROTULOS_FAKE):
            return float(np.clip(float(item["score"]), 0.0, 1.0))

    for item in resultados:
        rotulo = str(item.get("label", "")).strip().lower()
        if any(chave in rotulo for chave in ROTULOS_REAL):
            return float(np.clip(1.0 - float(item["score"]), 0.0, 1.0))

    raise RuntimeError(
        f"Rótulos não reconhecidos pelo adaptador: {[r.get('label') for r in resultados]}"
    )


def extrair_frames_video_bytes(
    conteudo: bytes,
    extensao: str,
    max_frames: int = 8,
) -> list[np.ndarray]:
    """Extrai até `max_frames` quadros BGR espaçados de um vídeo ou decodifica uma imagem."""
    ext = extensao.lower()
    if ext in {".jpg", ".jpeg", ".png", ".webp"}:
        arr = np.frombuffer(conteudo, dtype=np.uint8)
        img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
        if img is None or img.size == 0:
            raise ValueError("Imagem inválida ou corrompida.")
        return [img]

    with tempfile.TemporaryDirectory(prefix="veraz_vid_") as tmp_dir:
        caminho = Path(tmp_dir) / f"entrada{ext}"
        caminho.write_bytes(conteudo)
        cap = cv2.VideoCapture(str(caminho))
        if not cap.isOpened():
            raise ValueError("Não foi possível abrir o arquivo de vídeo.")
        try:
            total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
            frames: list[np.ndarray] = []
            if total > 0:
                inicio = int(total * 0.1)
                fim = max(inicio, int(total * 0.9) - 1)
                n = min(max_frames, max(1, total))
                indices = np.unique(np.linspace(inicio, fim, n, dtype=int))
                for idx in indices:
                    cap.set(cv2.CAP_PROP_POS_FRAMES, int(idx))
                    ok, frame = cap.read()
                    if ok and frame is not None and frame.size > 0:
                        frames.append(frame)
            else:
                lidos = 0
                while len(frames) < max_frames and lidos < 300:
                    ok, frame = cap.read()
                    if not ok:
                        break
                    if lidos % 15 == 0 and frame is not None and frame.size > 0:
                        frames.append(frame)
                    lidos += 1
            if not frames:
                raise ValueError("Nenhum quadro legível encontrado no vídeo.")
            return frames
        finally:
            cap.release()


def carregar_audio_mono_16k(conteudo: bytes, extensao: str) -> tuple[np.ndarray, int]:
    """Carrega áudio em float32 [-1, 1] mono 16 kHz. Usa ffmpeg para formatos não-WAV."""
    ext = extensao.lower()
    with tempfile.TemporaryDirectory(prefix="veraz_aud_") as tmp_dir:
        entrada = Path(tmp_dir) / f"entrada{ext}"
        entrada.write_bytes(conteudo)

        if ext == ".wav":
            wav_path = entrada
        else:
            if not ffmpeg_disponivel():
                raise RuntimeError(
                    "ffmpeg não encontrado no PATH. Envie um arquivo .wav ou use a interface web (que converte MP4/MP3 automaticamente no navegador)."
                )
            wav_path = Path(tmp_dir) / "audio_16k.wav"
            cmd = [
                "ffmpeg",
                "-y",
                "-i",
                str(entrada),
                "-vn",
                "-ac",
                "1",
                "-ar",
                str(SAMPLE_RATE_ALVO),
                "-f",
                "wav",
                str(wav_path),
            ]
            proc = subprocess.run(cmd, capture_output=True, text=True, timeout=30)
            if proc.returncode != 0 or not wav_path.is_file():
                raise ValueError("Não foi possível extrair faixa de áudio do arquivo enviado.")

        sr, data = wavfile.read(str(wav_path))
        if data is None or data.size == 0:
            raise ValueError("Arquivo de áudio vazio.")

        if data.ndim > 1:
            data = data.mean(axis=1)
        if np.issubdtype(data.dtype, np.integer):
            max_val = float(np.iinfo(data.dtype).max)
            audio = data.astype(np.float32) / max(max_val, 1.0)
        else:
            audio = data.astype(np.float32)
            pico = float(np.max(np.abs(audio)))
            if pico > 1.0:
                audio = audio / pico

        if sr != SAMPLE_RATE_ALVO:
            from math import gcd

            g = gcd(SAMPLE_RATE_ALVO, int(sr))
            audio = resample_poly(audio, SAMPLE_RATE_ALVO // g, int(sr) // g).astype(np.float32)
            sr = SAMPLE_RATE_ALVO

        return audio, int(sr)


def filtrar_trechos_com_fala(
    audio: np.ndarray,
    sample_rate: int = SAMPLE_RATE_ALVO,
    rms_min: float = MIN_RMS_AUDIO,
) -> np.ndarray:
    """VAD adaptativo por energia RMS: descarta silêncios e fundo baixo antes de fatiar janelas."""
    tam_bloco = max(1, int(BLOCO_VAD_S * sample_rate))
    blocos: list[tuple[np.ndarray, float]] = []
    for inicio in range(0, len(audio), tam_bloco):
        bloco = audio[inicio : inicio + tam_bloco]
        if bloco.size == 0:
            continue
        rms = float(np.sqrt(np.mean(np.square(bloco))))
        if rms >= rms_min:
            blocos.append((bloco, rms))
    if not blocos:
        return np.empty(0, dtype=np.float32)

    # Limiar adaptativo: descarta ruído de fundo muito abaixo da energia mediana da fala
    rms_vals = np.array([r for _, r in blocos], dtype=np.float32)
    limiar_adaptativo = max(rms_min, float(np.median(rms_vals)) * 0.25)
    ativos = [b for b, r in blocos if r >= limiar_adaptativo]
    if not ativos:
        ativos = [b for b, _ in blocos]
    return np.concatenate(ativos).astype(np.float32)


def _normalizar_janela_audio(trecho: np.ndarray) -> np.ndarray:
    """Remove offset DC e normaliza pico para ~0.9, estabilizando a entrada do modelo."""
    sinal = trecho.astype(np.float32) - float(np.mean(trecho))
    pico = float(np.max(np.abs(sinal)))
    if pico > 1e-6:
        sinal = (sinal / pico) * 0.9
    return sinal


def _aparar_extremos_audio(scores: list[float]) -> list[float]:
    """Descarta 1 extremo inferior e 1 superior quando há >= 4 janelas (reduz ruído/música)."""
    if len(scores) < 4:
        return list(scores)
    ordenados = sorted(scores)
    return ordenados[1:-1]


def _executar_pipeline_imagens(pipe, imagens: list[Image.Image]) -> list[float]:
    """Executa inferência em lote no pipeline HF, com fallback seguro para stubs."""
    try:
        saidas = pipe(imagens, batch_size=min(4, len(imagens)))
        if isinstance(saidas, list) and saidas and isinstance(saidas[0], list):
            return [_extrair_prob_fake(item) for item in saidas]
    except TypeError:
        pass
    return [_extrair_prob_fake(pipe(img)) for img in imagens]


class DetectorVideoIAOnline:
    """Detector de vídeo/imagem gerada por IA via Hugging Face (com ensemble opcional)."""

    _instance: DetectorVideoIAOnline | None = None
    _lock = threading.Lock()

    def __init__(
        self,
        model_name: str | None = None,
        ensemble_model_name: str | None = None,
    ):
        self.model_name = model_name or os.getenv("VERAZ_HF_VIDEO_MODEL", DEFAULT_HF_VIDEO_MODEL)
        self.ensemble_model_name = ensemble_model_name or os.getenv(
            "VERAZ_HF_VIDEO_ENSEMBLE_MODEL", DEFAULT_HF_VIDEO_ENSEMBLE_MODEL
        )
        self._pipe = None
        self._pipe_ensemble = None
        self._load_error: str | None = None
        self._pipe_lock = threading.Lock()

    @classmethod
    def get_instance(cls) -> DetectorVideoIAOnline:
        if cls._instance is None:
            with cls._lock:
                if cls._instance is None:
                    cls._instance = cls()
        return cls._instance

    def _carregar_pipe(self, nome: str):
        from transformers import pipeline

        log.info("Carregando detector visual IA no Hugging Face: %s", nome)
        return pipeline("image-classification", model=nome, device=-1)

    def _garantir_pipeline(self):
        if self._pipe is not None:
            return self._pipe
        with self._pipe_lock:
            if self._pipe is not None:
                return self._pipe
            try:
                self._pipe = self._carregar_pipe(self.model_name)
                self._load_error = None
                return self._pipe
            except Exception as exc:
                self._load_error = str(exc)
                log.warning("Falha ao carregar modelo HF visual (%s): %s", self.model_name, exc)
                return None

    def _garantir_pipeline_ensemble(self):
        if self._pipe_ensemble is not None:
            return self._pipe_ensemble
        with self._pipe_lock:
            if self._pipe_ensemble is not None:
                return self._pipe_ensemble
            try:
                self._pipe_ensemble = self._carregar_pipe(self.ensemble_model_name)
                return self._pipe_ensemble
            except Exception as exc:
                log.warning(
                    "Falha ao carregar modelo secundário de ensemble (%s): %s",
                    self.ensemble_model_name,
                    exc,
                )
                return None

    def analisar_frames(
        self,
        frames_bgr: list[np.ndarray],
        usar_ensemble: bool = False,
    ) -> dict[str, Any]:
        t0 = time.perf_counter()
        limiares = ConfigLimiares(baixo=0.35, alto=0.65, dispersao_max=0.28, calibrado=False)
        pipe = self._garantir_pipeline()
        if pipe is None:
            return _resposta_online(
                tipo="video_ia",
                modelo_id=self.model_name,
                estado="INCONCLUSIVO",
                motivo="modelo_indisponivel",
                unidades_recebidas=len(frames_bgr),
                unidades_aprovadas=0,
                score_medio=None,
                dispersao=None,
                limiares=limiares,
                latencia_ms=int(round((time.perf_counter() - t0) * 1000)),
                nota_extra="Verifique conexão com a internet para baixar o modelo do Hugging Face na primeira execução.",
            )

        # Gate de qualidade: nitidez (Laplaciano) + brilho + contraste antes da inferência
        aprovados: list[Image.Image] = []
        for frame in frames_bgr:
            padrao = cv2.resize(frame, (256, 256), interpolation=cv2.INTER_AREA)
            gray = cv2.cvtColor(padrao, cv2.COLOR_BGR2GRAY)
            brilho = float(np.mean(gray))
            contraste = float(np.std(gray))
            lap_var = float(np.var(cv2.Laplacian(gray, cv2.CV_32F, ksize=3)))
            if (
                BRILHO_MIN_ONLINE <= brilho <= BRILHO_MAX_ONLINE
                and contraste >= CONTRASTE_MIN_ONLINE
                and lap_var >= MIN_LAP_VAR_ONLINE
            ):
                rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
                aprovados.append(Image.fromarray(rgb))

        if not aprovados or len(aprovados) * 2 < len(frames_bgr):
            return _resposta_online(
                tipo="video_ia",
                modelo_id=self.model_name,
                estado="INCONCLUSIVO",
                motivo="baixa_qualidade",
                unidades_recebidas=len(frames_bgr),
                unidades_aprovadas=len(aprovados),
                score_medio=None,
                dispersao=None,
                limiares=limiares,
                latencia_ms=int(round((time.perf_counter() - t0) * 1000)),
            )

        modelo_usado = self.model_name
        nota_extra: str | None = None
        try:
            scores_primario = _executar_pipeline_imagens(pipe, aprovados)
            scores = scores_primario

            if usar_ensemble:
                pipe2 = self._garantir_pipeline_ensemble()
                if pipe2 is not None:
                    scores_sec = _executar_pipeline_imagens(pipe2, aprovados)
                    modelo_usado = f"{self.model_name} + {self.ensemble_model_name}"
                    media_1 = float(np.mean(scores_primario))
                    media_2 = float(np.mean(scores_sec))
                    # Se os dois modelos discordarem fortemente, retorna INCONCLUSIVO honesto
                    if abs(media_1 - media_2) > 0.35:
                        latencia_ms = int(round((time.perf_counter() - t0) * 1000))
                        return _resposta_online(
                            tipo="video_ia",
                            modelo_id=modelo_usado,
                            estado="INCONCLUSIVO",
                            motivo="quadros_discordantes",
                            unidades_recebidas=len(frames_bgr),
                            unidades_aprovadas=len(aprovados),
                            score_medio=round((media_1 + media_2) / 2.0, 4),
                            dispersao=round(abs(media_1 - media_2) / 2.0, 4),
                            limiares=limiares,
                            latencia_ms=latencia_ms,
                            nota_extra="Os dois modelos de IA discordaram entre si sobre este conteúdo, por isso o resultado é inconclusivo.",
                        )
                    scores = [(a + b) / 2.0 for a, b in zip(scores_primario, scores_sec)]
                    nota_extra = "Avaliado por dupla verificação (2 modelos complementares do Hugging Face)."
        except Exception as exc:
            log.warning("Erro na inferência HF visual: %s", type(exc).__name__)
            return _resposta_online(
                tipo="video_ia",
                modelo_id=modelo_usado,
                estado="INCONCLUSIVO",
                motivo="erro_inferencia",
                unidades_recebidas=len(frames_bgr),
                unidades_aprovadas=len(aprovados),
                score_medio=None,
                dispersao=None,
                limiares=limiares,
                latencia_ms=int(round((time.perf_counter() - t0) * 1000)),
            )

        decisao = decidir_por_scores(scores, limiares=limiares)
        return _resposta_online(
            tipo="video_ia",
            modelo_id=modelo_usado,
            estado=decisao.estado,
            motivo=decisao.motivo,
            unidades_recebidas=len(frames_bgr),
            unidades_aprovadas=len(aprovados),
            score_medio=decisao.score_medio,
            dispersao=decisao.dispersao,
            limiares=limiares,
            latencia_ms=int(round((time.perf_counter() - t0) * 1000)),
            nota_extra=nota_extra,
        )


class DetectorAudioIAOnline:
    """Detector de áudio gerado por IA via Hugging Face (suporta XLS-R multilíngue e perfil rápido)."""

    _instances: dict[str, DetectorAudioIAOnline] = {}
    _lock = threading.Lock()

    def __init__(self, model_name: str):
        self.model_name = model_name
        self._pipe = None
        self._load_error: str | None = None
        self._pipe_lock = threading.Lock()

    @classmethod
    def get_instance(cls, perfil: str = "preciso") -> DetectorAudioIAOnline:
        chave = "rapido" if perfil == "rapido" else "preciso"
        if chave not in cls._instances:
            with cls._lock:
                if chave not in cls._instances:
                    modelo = (
                        os.getenv("VERAZ_HF_AUDIO_MODEL_RAPIDO", DEFAULT_HF_AUDIO_MODEL_RAPIDO)
                        if chave == "rapido"
                        else os.getenv("VERAZ_HF_AUDIO_MODEL", DEFAULT_HF_AUDIO_MODEL_PRECISO)
                    )
                    cls._instances[chave] = cls(model_name=modelo)
        return cls._instances[chave]

    def _garantir_pipeline(self):
        if self._pipe is not None:
            return self._pipe
        with self._pipe_lock:
            if self._pipe is not None:
                return self._pipe
            try:
                from transformers import pipeline

                log.info("Carregando detector de áudio IA no Hugging Face: %s", self.model_name)
                self._pipe = pipeline("audio-classification", model=self.model_name, device=-1)
                self._load_error = None
                return self._pipe
            except Exception as exc:
                self._load_error = str(exc)
                log.warning("Falha ao carregar modelo HF de áudio (%s): %s", self.model_name, exc)
                return None

    def analisar_audio(self, audio: np.ndarray, sample_rate: int = SAMPLE_RATE_ALVO) -> dict[str, Any]:
        t0 = time.perf_counter()
        limiares = ConfigLimiares(baixo=0.35, alto=0.62, dispersao_max=0.35, calibrado=False)

        # VAD: remove blocos silenciosos antes da análise
        audio_ativo = filtrar_trechos_com_fala(audio, sample_rate=sample_rate)
        duracao_ativa_s = float(len(audio_ativo)) / max(sample_rate, 1)

        if duracao_ativa_s < MIN_DURACAO_AUDIO_S:
            return _resposta_online(
                tipo="audio_ia",
                modelo_id=self.model_name,
                estado="INCONCLUSIVO",
                motivo="baixa_qualidade",
                unidades_recebidas=1,
                unidades_aprovadas=0,
                score_medio=None,
                dispersao=None,
                limiares=limiares,
                latencia_ms=int(round((time.perf_counter() - t0) * 1000)),
                nota_extra=f"Trecho com fala ativa muito curto ({duracao_ativa_s:.1f}s) ou silencioso demais para avaliar.",
            )

        pipe = self._garantir_pipeline()
        if pipe is None:
            return _resposta_online(
                tipo="audio_ia",
                modelo_id=self.model_name,
                estado="INCONCLUSIVO",
                motivo="modelo_indisponivel",
                unidades_recebidas=1,
                unidades_aprovadas=0,
                score_medio=None,
                dispersao=None,
                limiares=limiares,
                latencia_ms=int(round((time.perf_counter() - t0) * 1000)),
                nota_extra="Verifique conexão com a internet para baixar o modelo de áudio do Hugging Face.",
            )

        tam_janela = int(DURACAO_JANELA_S * sample_rate)
        janelas: list[np.ndarray] = []
        if len(audio_ativo) <= tam_janela:
            janelas.append(audio_ativo)
        else:
            n_janelas = min(MAX_JANELAS_AUDIO, max(2, int(np.ceil(duracao_ativa_s / DURACAO_JANELA_S))))
            starts = np.linspace(0, len(audio_ativo) - tam_janela, n_janelas, dtype=int)
            for st in starts:
                janelas.append(audio_ativo[int(st) : int(st) + tam_janela])

        scores: list[float] = []
        try:
            for trecho in janelas:
                trecho_norm = _normalizar_janela_audio(trecho)
                out = pipe({"array": trecho_norm, "sampling_rate": sample_rate})
                scores.append(_extrair_prob_fake(out))
        except Exception as exc:
            log.warning("Erro na inferência HF de áudio: %s", type(exc).__name__)
            return _resposta_online(
                tipo="audio_ia",
                modelo_id=self.model_name,
                estado="INCONCLUSIVO",
                motivo="erro_inferencia",
                unidades_recebidas=len(janelas),
                unidades_aprovadas=len(janelas),
                score_medio=None,
                dispersao=None,
                limiares=limiares,
                latencia_ms=int(round((time.perf_counter() - t0) * 1000)),
            )

        scores_robustos = _aparar_extremos_audio(scores)
        decisao = decidir_por_scores(scores_robustos, limiares=limiares)
        nome_lower = self.model_name.lower()
        if "wavlm" in nome_lower:
            nota_idioma = (
                "Modelo WavLM (ASVspoof5) mais robusto a TTS moderno e ruído; música de fundo ou compressão forte ainda podem afetar a análise."
            )
        elif "xlsr" in nome_lower or "xls-r" in nome_lower:
            nota_idioma = (
                "Modelo multilíngue (XLS-R), mas ruído de fundo ou música ainda podem afetar a análise."
            )
        else:
            nota_idioma = (
                "Modelo rápido treinado majoritariamente em inglês; em português os resultados são indicativos."
            )
        return _resposta_online(
            tipo="audio_ia",
            modelo_id=self.model_name,
            estado=decisao.estado,
            motivo=decisao.motivo,
            unidades_recebidas=len(janelas),
            unidades_aprovadas=len(janelas),
            score_medio=decisao.score_medio,
            dispersao=decisao.dispersao,
            limiares=limiares,
            latencia_ms=int(round((time.perf_counter() - t0) * 1000)),
            nota_extra=nota_idioma,
        )


def _resposta_online(
    *,
    tipo: str,
    modelo_id: str,
    estado: str,
    motivo: str | None,
    unidades_recebidas: int,
    unidades_aprovadas: int,
    score_medio: float | None,
    dispersao: float | None,
    limiares: ConfigLimiares,
    latencia_ms: int,
    nota_extra: str | None = None,
) -> dict[str, Any]:
    texto = obter_texto_pedagogico(estado=estado, motivo=motivo)
    mensagem = texto.mensagem_pedagogica
    if tipo == "audio_ia":
        mensagem = mensagem.replace("nos quadros analisados", "nos trechos de áudio analisados")
    if nota_extra:
        mensagem = f"{mensagem} {nota_extra}"
    return {
        "tipo": tipo,
        "estado": estado,
        "motivo": motivo,
        "titulo": texto.titulo,
        "mensagem_pedagogica": mensagem,
        "o_que_fazer": list(texto.o_que_fazer),
        "unidades": {
            "recebidas": unidades_recebidas,
            "aprovadas_no_gate": unidades_aprovadas,
        },
        "detalhes_tecnicos": {
            "modelo_id": modelo_id,
            "score_medio": score_medio,
            "dispersao": dispersao,
            "limiares": {"baixo": limiares.baixo, "alto": limiares.alto},
            "calibrado": limiares.calibrado,
            "latencia_ms": latencia_ms,
        },
        "aviso": AVISO_FIXO,
    }
