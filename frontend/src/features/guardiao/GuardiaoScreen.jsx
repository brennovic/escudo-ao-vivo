// Tela 4 — Guardião (stub do VJ-00; selo, sala e oportunidades no VJ-31).
import { seloLiberado } from "../../app/progresso";

export default function GuardiaoScreen({ progresso }) {
  return (
    <div className="guardiao">
      {seloLiberado(progresso)
        ? <p>Selo Guardião liberado para {progresso.pseudonimo}.</p>
        : <p>Conclua as 3 etapas para liberar o selo Guardião, a sala de mentoria e as oportunidades.</p>}
    </div>
  );
}
