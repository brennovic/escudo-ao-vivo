// Extrai 8 quadros espaçados de uma amostra autorizada no navegador,
// aplica a transformação didática, desenha a malha facial em tempo real e recorta com cropFace.
import { DrawingUtils, FaceLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";
import { CROP_SIZE, MP_MODEL_PATH, MP_WASM_PATH } from "../../config";
import { cropFace } from "../../lib/frame";
import { aplicarTransformacao } from "./transformacoes";

const TOTAL_QUADROS = 8;
const LIMITE_BYTES_JPEG = 195_000;

let landmarkerPromise = null;

async function obterLandmarkerImagem() {
  if (!landmarkerPromise) {
    landmarkerPromise = (async () => {
      const fileset = await FilesetResolver.forVisionTasks(MP_WASM_PATH);
      const opcoes = {
        runningMode: "IMAGE",
        numFaces: 1,
        minFaceDetectionConfidence: 0.25,
        minFacePresenceConfidence: 0.25,
      };
      try {
        return await FaceLandmarker.createFromOptions(fileset, {
          ...opcoes,
          baseOptions: { modelAssetPath: MP_MODEL_PATH, delegate: "GPU" },
        });
      } catch {
        return await FaceLandmarker.createFromOptions(fileset, {
          ...opcoes,
          baseOptions: { modelAssetPath: MP_MODEL_PATH, delegate: "CPU" },
        });
      }
    })();
  }
  return landmarkerPromise;
}

/** Desenha o quadro transformado + malha facial do MediaPipe (estilo scanner ao vivo) em um data URL. */
export function renderizarQuadroComMalha(canvasOrigem, landmarks, cor = "#38d9a9") {
  const out = document.createElement("canvas");
  out.width = canvasOrigem.width;
  out.height = canvasOrigem.height;
  const ctx = out.getContext("2d");
  ctx.drawImage(canvasOrigem, 0, 0);

  if (landmarks && landmarks.length > 0) {
    const drawing = new DrawingUtils(ctx);
    drawing.drawConnectors(landmarks, FaceLandmarker.FACE_LANDMARKS_TESSELATION, {
      color: `${cor}66`,
      lineWidth: 0.9,
    });
    drawing.drawConnectors(landmarks, FaceLandmarker.FACE_LANDMARKS_FACE_OVAL, {
      color: cor,
      lineWidth: 2.2,
    });
    drawing.drawConnectors(landmarks, FaceLandmarker.FACE_LANDMARKS_LEFT_EYE, {
      color: "#ffffff",
      lineWidth: 1.5,
    });
    drawing.drawConnectors(landmarks, FaceLandmarker.FACE_LANDMARKS_RIGHT_EYE, {
      color: "#ffffff",
      lineWidth: 1.5,
    });
  }
  return out.toDataURL("image/jpeg", 0.82);
}

function carregarVideo(url) {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    video.crossOrigin = "anonymous";
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";

    const limpar = () => {
      video.removeEventListener("loadeddata", onLoaded);
      video.removeEventListener("error", onError);
    };
    const onLoaded = () => { limpar(); resolve(video); };
    const onError = () => { limpar(); reject(new Error("Não foi possível carregar o vídeo autorizado.")); };

    video.addEventListener("loadeddata", onLoaded, { once: true });
    video.addEventListener("error", onError, { once: true });
    video.src = url;
    video.load();
  });
}

function irParaInstante(video, tempoSegundos) {
  return new Promise((resolve, reject) => {
    const alvo = Math.max(0, Math.min(tempoSegundos, Math.max(0, (video.duration || 0) - 0.05)));
    if (Math.abs(video.currentTime - alvo) < 0.02 && video.readyState >= 2) {
      resolve();
      return;
    }
    const onSeeked = () => { video.removeEventListener("error", onError); resolve(); };
    const onError = () => { video.removeEventListener("seeked", onSeeked); reject(new Error("Falha ao posicionar o vídeo.")); };
    video.addEventListener("seeked", onSeeked, { once: true });
    video.addEventListener("error", onError, { once: true });
    video.currentTime = alvo;
  });
}

function extrairBase64Puro(dataUrl) {
  const idx = dataUrl.indexOf(",");
  return idx >= 0 ? dataUrl.slice(idx + 1) : dataUrl;
}

function tamanhoBytesBase64(b64) {
  return Math.floor((b64.length * 3) / 4);
}

function recorteCentralFallback(canvas, qualidadeJpeg) {
  const out = document.createElement("canvas");
  out.width = CROP_SIZE;
  out.height = CROP_SIZE;
  const ctx = out.getContext("2d");
  const lado = Math.min(canvas.width, canvas.height);
  const sx = Math.max(0, Math.round((canvas.width - lado) / 2));
  const sy = Math.max(0, Math.round((canvas.height - lado) / 2));
  ctx.drawImage(canvas, sx, sy, lado, lado, 0, 0, CROP_SIZE, CROP_SIZE);
  return out.toDataURL("image/jpeg", Math.min(qualidadeJpeg, 0.7));
}

function garantirLimiteJpeg(dataUrl, canvasOrigem, landmarks) {
  let b64 = extrairBase64Puro(dataUrl);
  if (tamanhoBytesBase64(b64) <= LIMITE_BYTES_JPEG) return b64;
  for (const q of [0.55, 0.4, 0.25]) {
    const novo = landmarks
      ? cropFace(canvasOrigem, landmarks, q).image
      : recorteCentralFallback(canvasOrigem, q);
    b64 = extrairBase64Puro(novo);
    if (tamanhoBytesBase64(b64) <= LIMITE_BYTES_JPEG) return b64;
  }
  return b64;
}

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

export async function extrairQuadrosDaAmostra({
  urlVideo,
  transformacao,
  onProgresso,
  onQuadroVisual,
  atrasoVisualMs = 190,
}) {
  let landmarker = null;
  let mediapipeIndisponivel = false;

  try {
    landmarker = await obterLandmarkerImagem();
  } catch {
    mediapipeIndisponivel = true;
    landmarkerPromise = null;
  }

  const video = await carregarVideo(urlVideo);
  const duracao = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 4;
  const inicio = duracao * 0.1;
  const fim = duracao * 0.9;
  const passo = TOTAL_QUADROS > 1 ? (fim - inicio) / (TOTAL_QUADROS - 1) : 0;

  const quadros = [];
  let ultimoFrameComMalha = null;
  let ultimoCanvas = null;
  let ultimosLandmarks = null;

  try {
    for (let i = 0; i < TOTAL_QUADROS; i++) {
      onProgresso?.(i + 1, TOTAL_QUADROS);
      const t = inicio + i * passo;
      await irParaInstante(video, t);

      const { canvas, qualidadeJpeg } = await aplicarTransformacao(video, transformacao);

      let rostoDetectado = false;
      let ladoRostoPx = 0;
      let imagemB64 = "";
      let landmarks = null;

      if (landmarker) {
        const det = landmarker.detect(canvas);
        landmarks = det?.faceLandmarks?.[0] ?? null;
        if (landmarks) {
          const recorte = cropFace(canvas, landmarks, qualidadeJpeg);
          rostoDetectado = true;
          ladoRostoPx = recorte.face_px;
          imagemB64 = garantirLimiteJpeg(recorte.image, canvas, landmarks);
        }
      }

      if (!rostoDetectado) {
        const fallbackUrl = recorteCentralFallback(canvas, qualidadeJpeg);
        imagemB64 = garantirLimiteJpeg(fallbackUrl, canvas, null);
      }

      // Gera visualização em tempo real com a malha facial desenhada (igual ao Escudo ao Vivo!)
      const frameVisual = renderizarQuadroComMalha(canvas, landmarks, "#38d9a9");
      ultimoFrameComMalha = frameVisual;
      ultimoCanvas = canvas;
      ultimosLandmarks = landmarks;

      onQuadroVisual?.({
        indice: i + 1,
        total: TOTAL_QUADROS,
        frameVisual,
        rostoDetectado,
        ladoRostoPx,
      });

      quadros.push({
        imagem_jpeg_b64: imagemB64,
        rosto_detectado: rostoDetectado,
        lado_rosto_px: ladoRostoPx,
      });

      if (atrasoVisualMs > 0) {
        await esperar(atrasoVisualMs);
      }
    }
  } finally {
    video.pause();
    video.removeAttribute("src");
    video.load();
  }

  return {
    quadros,
    previaDataUrl: ultimoFrameComMalha,
    ultimoCanvas,
    ultimosLandmarks,
    mediapipeIndisponivel,
  };
}
