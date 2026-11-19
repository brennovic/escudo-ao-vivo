import { useEffect, useRef, useState } from "react";
import { DrawingUtils, FaceLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";
import { DETECT_INTERVAL_MS, MP_MODEL_PATH, MP_WASM_PATH } from "../config";

async function createLandmarker() {
  const fileset = await FilesetResolver.forVisionTasks(MP_WASM_PATH);
  const options = { 
    runningMode: "VIDEO", 
    numFaces: 1,
    minFaceDetectionConfidence: 0.35,
    minFacePresenceConfidence: 0.35,
    minTrackingConfidence: 0.35
  };
  try {
    return await FaceLandmarker.createFromOptions(fileset, {
      ...options, baseOptions: { modelAssetPath: MP_MODEL_PATH, delegate: "GPU" },
    });
  } catch {
    // Sem WebGL/GPU (notebook do evento?) => CPU
    return await FaceLandmarker.createFromOptions(fileset, {
      ...options, baseOptions: { modelAssetPath: MP_MODEL_PATH, delegate: "CPU" },
    });
  }
}

/**
 * Carrega o MediaPipe uma vez e, enquanto `enabled`, roda detecção + desenho da malha.
 * onFace({ landmarks|null, width, height, now }) é chamado a cada detecção.
 */
export function useFaceMesh({ videoRef, canvasRef, enabled, meshColor, onFace }) {
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const landmarkerRef = useRef(null);
  const colorRef = useRef(meshColor);
  const onFaceRef = useRef(onFace);
  colorRef.current = meshColor;
  onFaceRef.current = onFace;

  useEffect(() => {
    let cancelled = false;
    createLandmarker()
      .then((lm) => {
        if (cancelled) return lm.close();
        landmarkerRef.current = lm;
        setReady(true);
      })
      .catch((e) => setLoadError(`MediaPipe não carregou (${e.message}). Rode "npm install" com internet.`));
    return () => {
      cancelled = true;
      landmarkerRef.current?.close();
      landmarkerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!enabled || !ready) return;
    const video = videoRef.current, canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    const drawing = new DrawingUtils(ctx);
    let raf, lastVideoTime = -1, lastRun = 0;

    const tick = (now) => {
      raf = requestAnimationFrame(tick);
      if (video.readyState < 2 || video.currentTime === lastVideoTime) return; // frame novo?
      if (now - lastRun < DETECT_INTERVAL_MS) return;
      lastRun = now;
      lastVideoTime = video.currentTime;

      if (canvas.width !== video.videoWidth) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
      }
      const result = landmarkerRef.current.detectForVideo(video, now);
      const landmarks = result.faceLandmarks?.[0] ?? null;

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (landmarks) {
        const c = colorRef.current;
        drawing.drawConnectors(landmarks, FaceLandmarker.FACE_LANDMARKS_TESSELATION, { color: c + "66", lineWidth: 0.6 });
        drawing.drawConnectors(landmarks, FaceLandmarker.FACE_LANDMARKS_FACE_OVAL, { color: c, lineWidth: 2 });
        drawing.drawConnectors(landmarks, FaceLandmarker.FACE_LANDMARKS_LEFT_EYE, { color: "#fff", lineWidth: 1.5 });
        drawing.drawConnectors(landmarks, FaceLandmarker.FACE_LANDMARKS_RIGHT_EYE, { color: "#fff", lineWidth: 1.5 });
      }
      onFaceRef.current({ landmarks, width: canvas.width, height: canvas.height, now });
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    };
  }, [enabled, ready, videoRef, canvasRef]);

  return { ready, loadError };
}
