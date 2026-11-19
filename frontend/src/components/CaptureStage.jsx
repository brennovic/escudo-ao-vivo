import { STATUS } from "../lib/status";

/** Palco: vídeo da aba compartilhada + canvas da malha + moldura de "scanner" que muda de cor. */
export default function CaptureStage({ videoRef, canvasRef, heatmapCanvasRef, active, status }) {
  const { color } = STATUS[status];
  return (
    <div className={`stage ${active ? "stage--on" : ""}`} style={{ "--tone": color }}>
      <video ref={videoRef} muted playsInline />
      <canvas ref={heatmapCanvasRef} className="stage__heatmap" aria-hidden="true" />
      <canvas ref={canvasRef} className="stage__mesh" aria-hidden="true" />
      {!active && <p className="stage__empty">A aba da videochamada vai aparecer aqui.</p>}
      {active && <span className="stage__legend">Sinais visuais: baixo → alto</span>}
      <span className="corner tl" /><span className="corner tr" />
      <span className="corner bl" /><span className="corner br" />
    </div>
  );
}
