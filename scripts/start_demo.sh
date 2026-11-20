#!/usr/bin/env bash
# Sobe o Veraz Jovem localmente em modo offline (backend 127.0.0.1:8000 + frontend).
# Meta (VJ-27): subir em < 15 segundos, mesmo em modo avião.
set -euo pipefail

INICIO=$(date +%s)
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
BACKEND_DIR="$REPO_ROOT/backend"
FRONTEND_DIR="$REPO_ROOT/frontend"

MODEL_PATH="${VERAZ_MODEL_PATH:-}"
if [[ -z "$MODEL_PATH" ]]; then
  for candidato in \
    "$REPO_ROOT/effb0_deepfake_fp32V2.onnx" \
    "$BACKEND_DIR/models/effb0_deepfake_fp32V2.onnx" \
    "$BACKEND_DIR/models/effb0_deepfake_fp32.onnx" \
    "$HOME/Downloads/effb0_deepfake_fp32V2.onnx"; do
    if [[ -f "$candidato" ]]; then
      MODEL_PATH="$candidato"
      break
    fi
  done
fi

if [[ -n "$MODEL_PATH" ]]; then
  export VERAZ_MODEL_PATH="$MODEL_PATH"
  echo "[Veraz Jovem] Modelo configurado: $VERAZ_MODEL_PATH"
else
  echo "[Veraz Jovem] AVISO: modelo .onnx não encontrado; o laboratório responderá INCONCLUSIVO."
fi

if [[ ! -f "$FRONTEND_DIR/public/mediapipe/face_landmarker.task" ]]; then
  echo "[Veraz Jovem] AVISO: MediaPipe offline ausente em frontend/public/mediapipe/."
fi

MODE="${1:-auto}"
if [[ "$MODE" == "auto" ]]; then
  if [[ -f "$FRONTEND_DIR/dist/index.html" ]]; then
    MODE="preview"
  else
    MODE="dev"
  fi
fi

if [[ "$MODE" == "preview" ]]; then
  FRONT_PORT=4173
else
  FRONT_PORT=5173
fi
FRONT_URL="http://127.0.0.1:$FRONT_PORT"

cleanup() {
  echo ""
  echo "[Veraz Jovem] Encerrando servidores..."
  kill "${BACKEND_PID:-}" "${FRONTEND_PID:-}" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

echo "[Veraz Jovem] Iniciando backend em http://127.0.0.1:8000 ..."
(cd "$BACKEND_DIR" && python3 -m uvicorn main:app --host 127.0.0.1 --port 8000) &
BACKEND_PID=$!

echo "[Veraz Jovem] Iniciando frontend ($MODE) em $FRONT_URL ..."
if [[ "$MODE" == "preview" ]]; then
  (cd "$FRONTEND_DIR" && npm run preview -- --host 127.0.0.1 --port "$FRONT_PORT" --strictPort) &
else
  (cd "$FRONTEND_DIR" && npm run dev -- --host 127.0.0.1 --port "$FRONT_PORT" --strictPort) &
fi
FRONTEND_PID=$!

for _ in $(seq 1 40); do
  if curl -fsS "http://127.0.0.1:8000/api/v1/health" >/dev/null 2>&1 \
     && curl -fsS "$FRONT_URL" >/dev/null 2>&1; then
    break
  fi
  sleep 0.25
done

FIM=$(date +%s)
echo "====================================================="
echo " Veraz Jovem pronto em $((FIM - INICIO))s (modo offline)"
echo " Frontend : $FRONT_URL"
echo " Lab API  : http://127.0.0.1:8000/api/v1/health"
echo " Pressione Ctrl+C para encerrar."
echo "====================================================="

wait "$BACKEND_PID" "$FRONTEND_PID"
