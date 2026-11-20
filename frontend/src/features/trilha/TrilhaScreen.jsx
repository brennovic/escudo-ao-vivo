// Tela 1 — Trilha no laboratório (stub do VJ-00; conteúdo completo no VJ-32).
import Externo from "../../app/Externo";

export default function TrilhaScreen({ onConcluir, concluida }) {
  return (
    <div className="trilha">
      <p>Esta etapa é feita no laboratório de informática da escola, com o professor junto.</p>
      <Externo id="LabDetector" />
      <Externo id="QuizPrebunking" props={{ onConcluir }} />
      {!concluida && (
        <button type="button" className="botao botao--primario" onClick={onConcluir}>Concluir a Trilha</button>
      )}
    </div>
  );
}
