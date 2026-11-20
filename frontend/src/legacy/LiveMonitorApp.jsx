// LEGADO (D-25): monitor ao vivo do "Escudo ao Vivo", movido de src/App.jsx em 20/11/2026.
// Não é roteado nem entra na demo do Veraz Jovem. Fica aqui só como referência do código
// do Brenno (components/, hooks/, lib/ continuam no lugar e são dele).
import { useCallback, useEffect, useRef, useState } from "react";
import CaptureStage from "../components/CaptureStage";
import ShieldStatus from "../components/ShieldStatus";
import { useScreenCapture } from "../hooks/useScreenCapture";
import { useFaceMesh } from "../hooks/useFaceMesh";
import { useShieldSocket } from "../hooks/useShieldSocket";
import { BlinkTracker } from "../lib/blink";
import { LandmarkJitterTracker } from "../lib/landmarkJitter";
import { cropFace } from "../lib/frame";
import { mockVerdict } from "../lib/mock";
import { STATUS } from "../lib/status";
import { BLINK, FRAME_INTERVAL_MS, WS_URL } from "../config";
import "../App.css";

const DEMO = new URLSearchParams(location.search).has("demo"); // ?demo=1 liga os botões de cenário

export default function LiveMonitorApp() {
  const canvasRef = useRef(null);
  const heatmapCanvasRef = useRef(null);
  const faceRef = useRef(null);
  const lastFaceAt = useRef(0);
  const blink = useRef(new BlinkTracker(BLINK));
  const jitter = useRef(new LandmarkJitterTracker());
  const jitterValue = useRef(null);

  const { videoRef, active, error, start, stop } = useScreenCapture();
  const { connected, result, sendFrame, sendReset } = useShieldSocket(WS_URL, active && !DEMO);
  const [faceSeen, setFaceSeen] = useState(false);
  const [selectedFaceId, setSelectedFaceId] = useState(null);
  const [blinkStats, setBlinkStats] = useState(null);
  const [scenario, setScenario] = useState(null); // cenário forçado (só no ?demo=1)

  const verdict = scenario ? mockVerdict(scenario) : result;
  const status = !active ? "idle" : !faceSeen ? "searching" : verdict?.status ?? "analyzing";

  const handleSelectFace = useCallback((faceId) => {
    setSelectedFaceId((prev) => {
      if (prev === faceId) return prev;
      blink.current.reset();
      jitter.current.reset();
      jitterValue.current = null;
      sendReset("face_switch");
      return faceId;
    });
  }, [sendReset]);

  const onFace = useCallback(({ landmarks, selectedFace, width, height, now }) => {
    if (landmarks) {
      faceRef.current = landmarks;
      lastFaceAt.current = now;
      blink.current.update(landmarks, width, height, now);
      jitterValue.current = jitter.current.update(landmarks);
      setFaceSeen(true);
      if (selectedFace?.id && selectedFaceId !== selectedFace.id) {
        setSelectedFaceId(selectedFace.id);
      }
    } else if (now - lastFaceAt.current > 2000) {
      faceRef.current = null;
      blink.current.reset();
      jitter.current.reset();
      jitterValue.current = null;
      setFaceSeen(false);
    }
  }, [selectedFaceId]);

  const { ready, loadError, detectedFaces } = useFaceMesh({
    videoRef,
    canvasRef,
    enabled: active,
    meshColor: STATUS[status].mesh,
    selectedFaceId,
    onSelectFace: handleSelectFace,
    onFace,
  });

  // Desenha a grade na área do vídeo que originou o recorte, respeitando a posição do crop.
  useEffect(() => {
    const canvas = heatmapCanvasRef.current, video = videoRef.current, heatmap = verdict?.heatmap;
    if (!canvas || !video || !video.videoWidth) return;
    canvas.width = video.videoWidth; canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!heatmap?.grid?.length) return;
    const [rx, ry, rw, rh] = heatmap.rect ?? [0, 0, 1, 1];
    const grid = heatmap.grid, rows = grid.length, cols = grid[0]?.length ?? 0;
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const value = Math.max(0, Math.min(1, Number(grid[y][x]) || 0));
      if (value < 0.08) continue;
      const red = Math.round(255 * Math.max(0, (value - 0.45) / 0.55));
      const green = Math.round(190 * (1 - Math.abs(value - 0.45) / 0.55));
      ctx.fillStyle = `rgba(${red},${green},35,${0.12 + value * 0.38})`;
      const x0 = (rx + (x / cols) * rw) * canvas.width;
      const y0 = (ry + (y / rows) * rh) * canvas.height;
      ctx.fillRect(x0, y0, (rw / cols) * canvas.width + 1, (rh / rows) * canvas.height + 1);
    }
  }, [verdict, active, videoRef]);

  // 1 frame por segundo para o Python (recorte do rosto + estatística de piscadas)
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => {
      const landmarks = faceRef.current, video = videoRef.current;
      if (!landmarks || !video) return;
      const stats = blink.current.stats(performance.now());
      setBlinkStats(stats);
      if (DEMO) return;
      sendFrame({ ...cropFace(video, landmarks), blink: stats, landmark_jitter: jitterValue.current });
    }, FRAME_INTERVAL_MS);
    return () => clearInterval(id);
  }, [active, sendFrame, videoRef]);

  // Alerta falado quando vira deepfake (impacto no pitch)
  useEffect(() => {
    if (status !== "deepfake" || !("speechSynthesis" in window)) return;
    const u = new SpeechSynthesisUtterance("Atenção. Possível deepfake detectado.");
    u.lang = "pt-BR";
    speechSynthesis.speak(u);
  }, [status]);

  useEffect(() => { document.title = active ? `${STATUS[status].label} · Escudo ao Vivo` : "Escudo ao Vivo"; }, [active, status]);

  return (
    <div className="app" style={{ "--tone": STATUS[status].color }}>
      <header>
        <svg viewBox="0 0 24 24" width="34" height="34" aria-hidden="true">
          <path d="M12 2 4 5v6c0 5 3.4 9.3 8 11 4.6-1.7 8-6 8-11V5l-8-3Z" fill="var(--tone)" />
          <circle cx="12" cy="11" r="3.2" fill="#fff" />
        </svg>
        <div>
          <h1>Escudo ao Vivo</h1>
          <p>Compartilhe a aba da videochamada e veja, em tempo real, se o rosto do outro lado parece manipulado.</p>
        </div>
      </header>

      <main>
      <CaptureStage
        videoRef={videoRef}
        canvasRef={canvasRef}
        heatmapCanvasRef={heatmapCanvasRef}
        active={active}
        status={status}
        faces={detectedFaces}
        selectedFaceId={selectedFaceId}
        onSelectFace={handleSelectFace}
      />
        <ShieldStatus
          status={status} verdict={verdict} active={active} connected={connected} error={error}
          blinkStats={blinkStats} onToggle={active ? stop : start} modelReady={ready} loadError={loadError}
          demo={DEMO} onDemo={setScenario}
        />
      </main>

      <footer>Indicador de risco, não prova pericial. As imagens são analisadas na hora e não são gravadas.</footer>
    </div>
  );
}
