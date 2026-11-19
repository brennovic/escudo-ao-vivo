import { STATUS } from "../lib/status";

/** Palco: vídeo da aba compartilhada + canvas da malha + seletor de pessoas detectadas. */
export default function CaptureStage({
  videoRef,
  canvasRef,
  heatmapCanvasRef,
  active,
  status,
  faces = [],
  selectedFaceId = null,
  onSelectFace = () => {},
}) {
  const { color } = STATUS[status];
  return (
    <div className="stage-wrapper">
      <div className={`stage ${active ? "stage--on" : ""}`} style={{ "--tone": color }}>
        <video ref={videoRef} muted playsInline />
        <canvas ref={heatmapCanvasRef} className="stage__heatmap" aria-hidden="true" />
        <canvas ref={canvasRef} className="stage__mesh" aria-label="Malha facial e seleção de pessoas" />
        {!active && <p className="stage__empty">A aba da videochamada vai aparecer aqui.</p>}
        {active && <span className="stage__legend">Sinais visuais: baixo → alto</span>}
        <span className="corner tl" /><span className="corner tr" />
        <span className="corner bl" /><span className="corner br" />
      </div>

      {active && faces && faces.length >= 2 && (
        <div className="face-selector" aria-label="Seleção de pessoa para análise">
          <span className="face-selector__label">Pessoas detectadas:</span>
          <div className="face-selector__pills">
            {faces.map((f) => {
              const isSelected = f.id === selectedFaceId;
              return (
                <button
                  key={f.id}
                  type="button"
                  className={`face-pill ${isSelected ? "face-pill--active" : ""}`}
                  onClick={() => onSelectFace(f.id)}
                  title={`Clique para analisar Rosto ${f.displayNum}`}
                >
                  <span className="face-pill__dot" />
                  <span>Rosto {f.displayNum}</span>
                  {isSelected && <span className="face-pill__badge">Analisando</span>}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
