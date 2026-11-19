export const WS_URL = import.meta.env.VITE_WS_URL ?? "ws://localhost:8000/ws";

export const FRAME_INTERVAL_MS = 1000; // 1 frame/s para o backend
export const DETECT_INTERVAL_MS = 40;  // ~25 fps de malha/piscadas, rodando no navegador
export const ACK_TIMEOUT_MS = 3000;    // se o backend não responder, libera o próximo envio

export const CROP_SIZE = 384;          // cena ao redor da cabeça, ombros e fundo próximo
export const CROP_PADDING = 0.30;       // margem de 30% ao redor da caixa delimitadora do rosto
export const JPEG_QUALITY = 0.7;

export const MP_WASM_PATH = "/mediapipe/wasm";
export const MP_MODEL_PATH = "/mediapipe/face_landmarker.task";

export const BLINK = { threshold: 0.21, minClosedFrames: 2, windowMs: 30000 };
