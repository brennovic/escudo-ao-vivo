// Deixa o MediaPipe 100% local (sem CDN): copia o WASM e baixa o modelo UMA vez.
// Rode `npm install` com internet antes do evento. Nunca derruba o install.
import { cpSync, existsSync, mkdirSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import path from "node:path";

const out = path.resolve("public/mediapipe");
const wasmSrc = path.resolve("node_modules/@mediapipe/tasks-vision/wasm");
const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";

mkdirSync(out, { recursive: true });

try {
  cpSync(wasmSrc, path.join(out, "wasm"), { recursive: true });
  console.log("[mediapipe] WASM copiado para public/mediapipe/wasm");
} catch (e) {
  console.warn("[mediapipe] não consegui copiar o WASM:", e.message);
}

const modelPath = path.join(out, "face_landmarker.task");
if (!existsSync(modelPath)) {
  try {
    const res = await fetch(MODEL_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    await writeFile(modelPath, Buffer.from(await res.arrayBuffer()));
    console.log("[mediapipe] modelo baixado");
  } catch (e) {
    console.warn(`[mediapipe] baixe manualmente:\n  ${MODEL_URL}\n  -> ${modelPath}\n  (${e.message})`);
  }
}
