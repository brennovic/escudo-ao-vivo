import { useEffect, useRef, useState } from "react";
import { DrawingUtils, FaceLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";
import { DETECT_INTERVAL_MS, MP_MODEL_PATH, MP_WASM_PATH } from "../config";

async function createLandmarker() {
  const fileset = await FilesetResolver.forVisionTasks(MP_WASM_PATH);
  const options = {
    runningMode: "VIDEO",
    numFaces: 4,
    minFaceDetectionConfidence: 0.3,
    minFacePresenceConfidence: 0.3,
    minTrackingConfidence: 0.3,
  };
  try {
    return await FaceLandmarker.createFromOptions(fileset, {
      ...options,
      baseOptions: { modelAssetPath: MP_MODEL_PATH, delegate: "GPU" },
    });
  } catch {
    // Sem WebGL/GPU (notebook do evento?) => CPU
    return await FaceLandmarker.createFromOptions(fileset, {
      ...options,
      baseOptions: { modelAssetPath: MP_MODEL_PATH, delegate: "CPU" },
    });
  }
}

/** Converte coordenadas do mouse no canvas para coordenadas normalizadas [0, 1] considerando object-fit: contain. */
function getNormalizedCoords(event, canvas) {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height || !canvas.width || !canvas.height) return null;
  const clickX = event.clientX - rect.left;
  const clickY = event.clientY - rect.top;

  const canvasAspect = canvas.width / canvas.height;
  const elemAspect = rect.width / rect.height;

  let renderW, renderH, offsetX, offsetY;
  if (elemAspect > canvasAspect) {
    renderH = rect.height;
    renderW = rect.height * canvasAspect;
    offsetX = (rect.width - renderW) / 2;
    offsetY = 0;
  } else {
    renderW = rect.width;
    renderH = rect.width / canvasAspect;
    offsetX = 0;
    offsetY = (rect.height - renderH) / 2;
  }

  const normX = (clickX - offsetX) / renderW;
  const normY = (clickY - offsetY) / renderH;
  if (normX < 0 || normX > 1 || normY < 0 || normY > 1) return null;
  return { x: normX, y: normY };
}

/**
 * Carrega o MediaPipe (ate 4 rostos) e executa rastreamento entre frames.
 * Permite selecionar a pessoa analisada por clique no canvas ou botoes.
 */
export function useFaceMesh({
  videoRef,
  canvasRef,
  enabled,
  meshColor,
  selectedFaceId,
  onSelectFace,
  onFace,
}) {
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [detectedFaces, setDetectedFaces] = useState([]);

  const landmarkerRef = useRef(null);
  const colorRef = useRef(meshColor);
  const onFaceRef = useRef(onFace);
  const onSelectFaceRef = useRef(onSelectFace);
  const selectedFaceIdRef = useRef(selectedFaceId);
  const hoveredFaceIdRef = useRef(null);
  const tracksRef = useRef([]);
  const nextTrackIdRef = useRef(1);

  colorRef.current = meshColor;
  onFaceRef.current = onFace;
  onSelectFaceRef.current = onSelectFace;
  selectedFaceIdRef.current = selectedFaceId;

  useEffect(() => {
    let cancelled = false;
    createLandmarker()
      .then((lm) => {
        if (cancelled) return lm.close();
        landmarkerRef.current = lm;
        setReady(true);
      })
      .catch((e) =>
        setLoadError(`MediaPipe nao carregou (${e.message}). Rode \"npm install\" com internet.`)
      );
    return () => {
      cancelled = true;
      landmarkerRef.current?.close();
      landmarkerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!enabled || !ready) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    const ctx = canvas.getContext("2d");
    const drawing = new DrawingUtils(ctx);
    let raf,
      lastVideoTime = -1,
      lastRun = 0;

    // Listeners de mouse no canvas para clique e hover
    const handleMouseMove = (e) => {
      const norm = getNormalizedCoords(e, canvas);
      if (!norm) {
        if (hoveredFaceIdRef.current !== null) {
          hoveredFaceIdRef.current = null;
          canvas.style.cursor = "default";
        }
        return;
      }
      let foundHover = null;
      for (const face of tracksRef.current) {
        if (face.id === selectedFaceIdRef.current) continue;
        const padX = (face.maxX - face.minX) * 0.15;
        const padY = (face.maxY - face.minY) * 0.15;
        if (
          norm.x >= face.minX - padX &&
          norm.x <= face.maxX + padX &&
          norm.y >= face.minY - padY &&
          norm.y <= face.maxY + padY
        ) {
          foundHover = face.id;
          break;
        }
      }
      if (hoveredFaceIdRef.current !== foundHover) {
        hoveredFaceIdRef.current = foundHover;
        canvas.style.cursor = foundHover ? "pointer" : "default";
      }
    };

    const handleClick = (e) => {
      const norm = getNormalizedCoords(e, canvas);
      if (!norm) return;
      for (const face of tracksRef.current) {
        if (face.id === selectedFaceIdRef.current) continue;
        const padX = (face.maxX - face.minX) * 0.15;
        const padY = (face.maxY - face.minY) * 0.15;
        if (
          norm.x >= face.minX - padX &&
          norm.x <= face.maxX + padX &&
          norm.y >= face.minY - padY &&
          norm.y <= face.maxY + padY
        ) {
          onSelectFaceRef.current?.(face.id);
          break;
        }
      }
    };

    const handleMouseLeave = () => {
      if (hoveredFaceIdRef.current !== null) {
        hoveredFaceIdRef.current = null;
        canvas.style.cursor = "default";
      }
    };

    canvas.addEventListener("mousemove", handleMouseMove);
    canvas.addEventListener("click", handleClick);
    canvas.addEventListener("mouseleave", handleMouseLeave);

    const tick = (now) => {
      raf = requestAnimationFrame(tick);
      if (video.readyState < 2 || video.currentTime === lastVideoTime) return;
      if (now - lastRun < DETECT_INTERVAL_MS) return;
      lastRun = now;
      lastVideoTime = video.currentTime;

      if (canvas.width !== video.videoWidth) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
      }

      const result = landmarkerRef.current.detectForVideo(video, now);
      const rawFaces = result.faceLandmarks || [];

      // 1. Calcular caixas delimitadoras e centroides
      const detections = rawFaces.map((landmarks) => {
        let minX = 1,
          maxX = 0,
          minY = 1,
          maxY = 0;
        for (let i = 0; i < landmarks.length; i++) {
          const p = landmarks[i];
          if (p.x < minX) minX = p.x;
          if (p.x > maxX) maxX = p.x;
          if (p.y < minY) minY = p.y;
          if (p.y > maxY) maxY = p.y;
        }
        return {
          landmarks,
          minX,
          maxX,
          minY,
          maxY,
          cx: (minX + maxX) / 2,
          cy: (minY + maxY) / 2,
        };
      });

      // 2. Rastreamento por proximidade de centroides entre frames
      const prevTracks = tracksRef.current;
      const updatedTracks = [];
      const matchedPrev = new Set();

      detections.forEach((det) => {
        let bestDist = Infinity;
        let bestTrack = null;
        prevTracks.forEach((t) => {
          if (matchedPrev.has(t.id)) return;
          const dist = Math.hypot(det.cx - t.cx, det.cy - t.cy);
          if (dist < 0.35 && dist < bestDist) {
            bestDist = dist;
            bestTrack = t;
          }
        });

        if (bestTrack) {
          matchedPrev.add(bestTrack.id);
          updatedTracks.push({
            ...det,
            id: bestTrack.id,
            displayNum: bestTrack.displayNum,
            missedFrames: 0,
            lastSeen: now,
          });
        } else {
          const newId = nextTrackIdRef.current++;
          updatedTracks.push({
            ...det,
            id: newId,
            displayNum: newId,
            missedFrames: 0,
            lastSeen: now,
          });
        }
      });

      // Tolerância de perda no rastreador: segurar rostos por até 8 frames antes de descartar
      const MAX_MISSED_FRAMES = 8;
      prevTracks.forEach((t) => {
        if (!matchedPrev.has(t.id)) {
          const missed = (t.missedFrames || 0) + 1;
          if (missed <= MAX_MISSED_FRAMES) {
            updatedTracks.push({
              ...t,
              missedFrames: missed,
            });
          }
        }
      });

      // Ordenar da esquerda para a direita para numeracao humana previsivel (Rosto 1, 2, ...)
      updatedTracks.sort((a, b) => a.cx - b.cx);
      updatedTracks.forEach((t, idx) => {
        t.displayNum = idx + 1;
      });

      tracksRef.current = updatedTracks;

      // 3. Determinar o rosto ativo selecionado
      let currentSelectedFace = updatedTracks.find(
        (t) => t.id === selectedFaceIdRef.current
      );
      if (!currentSelectedFace && updatedTracks.length > 0) {
        currentSelectedFace = updatedTracks[0];
        onSelectFaceRef.current?.(currentSelectedFace.id);
      }

      // Atualizar lista de rostos detectados para os botoes do frontend
      setDetectedFaces((prev) => {
        if (prev.length !== updatedTracks.length) {
          return updatedTracks.map((t) => ({ id: t.id, displayNum: t.displayNum }));
        }
        const hasDiff = prev.some(
          (p, i) =>
            p.id !== updatedTracks[i].id || p.displayNum !== updatedTracks[i].displayNum
        );
        return hasDiff
          ? updatedTracks.map((t) => ({ id: t.id, displayNum: t.displayNum }))
          : prev;
      });

      // 4. Renderizacao grafica no Canvas
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // (A) Desenhar caixas discretas nos rostos nao selecionados
      updatedTracks.forEach((face) => {
        if (face.id === currentSelectedFace?.id) return;
        const padX = (face.maxX - face.minX) * 0.12;
        const padY = (face.maxY - face.minY) * 0.12;
        const bx = Math.max(0, (face.minX - padX) * canvas.width);
        const by = Math.max(0, (face.minY - padY) * canvas.height);
        const bw = Math.min(
          canvas.width - bx,
          (face.maxX - face.minX + 2 * padX) * canvas.width
        );
        const bh = Math.min(
          canvas.height - by,
          (face.maxY - face.minY + 2 * padY) * canvas.height
        );

        const isHovered = hoveredFaceIdRef.current === face.id;

        ctx.save();
        ctx.strokeStyle = isHovered
          ? "rgba(255, 255, 255, 0.95)"
          : "rgba(255, 255, 255, 0.45)";
        ctx.lineWidth = isHovered ? 2.5 : 1.5;
        ctx.setLineDash([6, 6]);
        ctx.strokeRect(bx, by, bw, bh);
        ctx.setLineDash([]);

        // Rotulo discreto "Rosto N" ou "Clique para analisar" no hover
        const label = isHovered
          ? `Rosto ${face.displayNum} • Clique para analisar`
          : `Rosto ${face.displayNum}`;
        ctx.font = "600 12px 'IBM Plex Sans', -apple-system, sans-serif";
        const textWidth = ctx.measureText(label).width;
        const badgeH = 22;
        const badgeW = textWidth + 16;
        const badgeX = bx;
        const badgeY = Math.max(4, by - badgeH - 4);

        ctx.fillStyle = isHovered ? "rgba(15, 42, 46, 0.9)" : "rgba(11, 20, 24, 0.7)";
        if (ctx.roundRect) {
          ctx.beginPath();
          ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 4);
          ctx.fill();
        } else {
          ctx.fillRect(badgeX, badgeY, badgeW, badgeH);
        }

        ctx.fillStyle = isHovered ? "#38ef7d" : "#e0e8e6";
        ctx.fillText(label, badgeX + 8, badgeY + 15);
        ctx.restore();
      });

      // (B) Desenhar a malha facial completa apenas no rosto selecionado
      if (currentSelectedFace) {
        const c = colorRef.current;
        const lms = currentSelectedFace.landmarks;
        drawing.drawConnectors(lms, FaceLandmarker.FACE_LANDMARKS_TESSELATION, {
          color: c + "66",
          lineWidth: 0.6,
        });
        drawing.drawConnectors(lms, FaceLandmarker.FACE_LANDMARKS_FACE_OVAL, {
          color: c,
          lineWidth: 2,
        });
        drawing.drawConnectors(lms, FaceLandmarker.FACE_LANDMARKS_LEFT_EYE, {
          color: "#fff",
          lineWidth: 1.5,
        });
        drawing.drawConnectors(lms, FaceLandmarker.FACE_LANDMARKS_RIGHT_EYE, {
          color: "#fff",
          lineWidth: 1.5,
        });

        // Se houver mais de um rosto, exibir selo de status no rosto ativo
        if (updatedTracks.length > 1) {
          ctx.save();
          const padX = (currentSelectedFace.maxX - currentSelectedFace.minX) * 0.12;
          const padY = (currentSelectedFace.maxY - currentSelectedFace.minY) * 0.12;
          const bx = Math.max(0, (currentSelectedFace.minX - padX) * canvas.width);
          const by = Math.max(0, (currentSelectedFace.minY - padY) * canvas.height);
          const label = `Rosto ${currentSelectedFace.displayNum} • Analisando`;
          ctx.font = "600 12px 'IBM Plex Sans', -apple-system, sans-serif";
          const textWidth = ctx.measureText(label).width;
          const badgeH = 22;
          const badgeW = textWidth + 16;
          const badgeX = bx;
          const badgeY = Math.max(4, by - badgeH - 4);

          ctx.fillStyle = "rgba(15, 42, 46, 0.9)";
          if (ctx.roundRect) {
            ctx.beginPath();
            ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 4);
            ctx.fill();
          } else {
            ctx.fillRect(badgeX, badgeY, badgeW, badgeH);
          }
          ctx.fillStyle = c;
          ctx.fillText(label, badgeX + 8, badgeY + 15);
          ctx.restore();
        }
      }

      // Notificar o App.jsx apenas com os marcos da pessoa selecionada
      onFaceRef.current({
        landmarks: currentSelectedFace?.landmarks ?? null,
        selectedFace: currentSelectedFace,
        allFaces: updatedTracks,
        width: canvas.width,
        height: canvas.height,
        now,
      });
    };

    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      canvas.removeEventListener("mousemove", handleMouseMove);
      canvas.removeEventListener("click", handleClick);
      canvas.removeEventListener("mouseleave", handleMouseLeave);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    };
  }, [enabled, ready, videoRef, canvasRef]);

  return { ready, loadError, detectedFaces };
}
