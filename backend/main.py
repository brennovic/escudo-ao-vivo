"""Veraz Jovem / Escudo ao Vivo - servidor FastAPI local (127.0.0.1).

Rodar:  uvicorn main:app --host 127.0.0.1 --port 8000
"""
import asyncio
import json
import logging
import time
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

load_dotenv(Path(__file__).resolve().with_name(".env"))

from analyzers.config import SETTINGS
from analyzers.imaging import FrameInputError
from analyzers.pipeline import MOCK_MODE, SessionState, analyze_frame, reset
from routers.lab import router as lab_router
from routers.lab_online import router as lab_online_router
from routers.detetive import router as detetive_router

CORS_ORIGINS_PERMITIDAS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:4173",
    "http://127.0.0.1:4173",
]

class JsonFormatter(logging.Formatter):
    """Logs estruturados em JSON, sem registrar imagem ou conteúdo pessoal."""
    def format(self, record: logging.LogRecord) -> str:
        payload = {"time": self.formatTime(record), "level": record.levelname,
                   "logger": record.name, "message": record.getMessage()}
        for key in ("seq", "status", "risk", "latency_ms", "model_path", "error_type"):
            if hasattr(record, key):
                payload[key] = getattr(record, key)
        if record.exc_info:
            payload["exception"] = self.formatException(record.exc_info)
        return json.dumps(payload, ensure_ascii=False)


handler = logging.StreamHandler()
handler.setFormatter(JsonFormatter())
logging.basicConfig(level=logging.INFO, handlers=[handler], force=True)
log = logging.getLogger("escudo")

app = FastAPI(title="Veraz Jovem — Laboratório Didático de IA")
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS_PERMITIDAS,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)
app.include_router(lab_router)
app.include_router(lab_online_router)
app.include_router(detetive_router)


@app.on_event("startup")
def startup_event():
    mode = getattr(SETTINGS.model, "detector_mode", "onnx")
    if mode == "onnx":
        from analyzers.custom_onnx_detector import CustomONNXDetector
        log.info("Inicializando CustomONNXDetector no startup...")
        CustomONNXDetector.get_instance()
    elif mode == "vision":
        from analyzers.vision_detector import VisionDeepfakeDetector
        log.info("Inicializando VisionDeepfakeDetector no startup...")
        VisionDeepfakeDetector.get_instance()


@app.get("/health")
def health():
    return {"ok": True, "mock": MOCK_MODE}


@app.post("/reset")
def reset_endpoint(reason: str = "manual"):
    reset()
    return {"ok": True, "reason": reason}


@app.get("/model-info")
def model_info():
    from analyzers.custom_onnx_detector import CustomONNXDetector
    det = CustomONNXDetector.get_instance()
    return {
        "loaded": det.is_loaded,
        "model_file": det.model_file_name,
        "input_name": det.input_name,
        "output_name": det.output_name,
        "last_latency_ms": round(det.last_inference_latency_ms, 2),
        "last_raw_risk": round(det.last_raw_risk, 4),
        "smoothed_risk": round(det.smoothed_risk, 4),
    }


from analyzers import telemetry_log

@app.post("/label")
def set_label(label: str, clip: str = ""):
    return telemetry_log.set_label(label, clip)


@app.websocket("/ws")
async def shield_ws(ws: WebSocket):
    await ws.accept()
    state = SessionState()  # memória por conexão (suavização temporal)
    reset(state)            # Reset limpo no início de conexão
    log.info("cliente conectado (mock=%s)", MOCK_MODE)
    # Fila de tamanho 1 para backpressure: se uma inferência demorar,
    # frames intermediários são descartados em vez de acumular fila/latência.
    frame_queue: asyncio.Queue[dict] = asyncio.Queue(maxsize=1)
    last_frame_ts = time.monotonic()

    async def frame_worker():
        nonlocal state, last_frame_ts
        try:
            while True:
                msg = await frame_queue.get()
                try:
                    now = time.monotonic()
                    # Troca de vídeo / ausência de frames por mais de 1.5s
                    if (now - last_frame_ts) > 1.5:
                        log.info("Intervalo sem frames > 1.5s (%.2fs). Resetando analisador...", now - last_frame_ts)
                        reset(state)
                    last_frame_ts = now

                    if msg.get("reset"):
                        reset(state)
                        log.info("estado resetado com frame", extra={"seq": msg.get("seq")})
                    t0 = time.perf_counter()
                    try:
                        result = await asyncio.to_thread(analyze_frame, msg, state)
                    except Exception as exc:
                        log.exception("falha ao analisar frame", extra={"seq": msg.get("seq"),
                                                                          "error_type": type(exc).__name__})
                        detail = str(exc) if isinstance(exc, FrameInputError) else "Falha interna ao analisar frame"
                        await ws.send_json({"type": "error", "seq": msg.get("seq"), "detail": detail})
                        continue
                    latency = round((time.perf_counter() - t0) * 1000, 2)
                    if isinstance(result.get("analysis"), dict):
                        result["analysis"]["latency_ms"] = latency
                    result.update(type="result", seq=msg.get("seq"), latency_ms=latency)
                    log.info("frame analisado", extra={"seq": msg.get("seq"), "status": result["status"],
                                                        "risk": result["risk"], "latency_ms": latency})
                    await ws.send_json(result)
                finally:
                    frame_queue.task_done()
        except asyncio.CancelledError:
            pass

    worker_task = asyncio.create_task(frame_worker())

    try:
        while True:
            raw = await ws.receive_text()
            if len(raw.encode("utf-8")) > SETTINGS.max_message_bytes:
                await ws.send_json({"type": "error", "seq": None, "detail": "Mensagem excede o limite"})
                continue
            try:
                msg = json.loads(raw)
            except json.JSONDecodeError:
                await ws.send_json({"type": "error", "seq": None, "detail": "JSON inválido"})
                continue
            if not isinstance(msg, dict):
                await ws.send_json({"type": "error", "seq": None, "detail": "Mensagem deve ser um objeto JSON"})
                continue
            if msg.get("type") == "reset":
                while not frame_queue.empty():
                    try:
                        frame_queue.get_nowait()
                        frame_queue.task_done()
                    except (asyncio.QueueEmpty, ValueError):
                        break
                reset(state)
                last_frame_ts = time.monotonic()
                log.info("estado resetado a pedido do cliente", extra={"reason": msg.get("reason")})
                await ws.send_json({"type": "reset_ack", "status": "ok"})
                continue

            if msg.get("type") != "frame":
                continue

            # Se a fila estiver cheia (worker ocupado), descarta o frame anterior não iniciado
            if frame_queue.full():
                try:
                    dropped = frame_queue.get_nowait()
                    frame_queue.task_done()
                    log.debug("descartando frame intermediário para evitar fila (seq=%s)", dropped.get("seq"))
                except (asyncio.QueueEmpty, ValueError):
                    pass
            await frame_queue.put(msg)
    except WebSocketDisconnect:
        log.info("cliente desconectou")
        reset(state)
    finally:
        reset(state)
        worker_task.cancel()
        try:
            await worker_task
        except asyncio.CancelledError:
            pass
