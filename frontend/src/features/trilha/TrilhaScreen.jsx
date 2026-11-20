// Tela 1 — Trilha no laboratório da escola (VJ-32).
// Microlição "como uma IA aprende" → laboratório de IA (Brenno) → quiz dos golpes (Cadu).
// LabDetector e QuizPrebunking entram pelo app/Externo (fallback "em construção" se ainda não existem).
import { useId, useState } from "react";
import licao from "../../data/trilha/microlicao.json";
import Externo from "../../app/Externo";
import "./trilha.css";

function Microlicao({ onEntendeu, entendeu }) {
  const [passo, setPasso] = useState(0);
  const [escolha, setEscolha] = useState(null);
  const idGrupo = useId();
  const total = licao.passos.length;
  const atual = licao.passos[passo];
  const naVerificacao = passo >= total;
  const opcao = licao.verificacao.opcoes.find((o) => o.id === escolha);

  return (
    <div className="microlicao">
      <p className="microlicao__progresso" aria-live="polite">
        {naVerificacao ? "Verificação" : `Parte ${passo + 1} de ${total}`}
      </p>
      <div className="microlicao__trilho" aria-hidden="true">
        {licao.passos.map((p, i) => (
          <span key={p.id} className={i <= passo ? "microlicao__ponto microlicao__ponto--feito" : "microlicao__ponto"} />
        ))}
      </div>

      {!naVerificacao ? (
        <div className="microlicao__cartao">
          <h3>{atual.titulo}</h3>
          <p>{atual.texto}</p>
          <p className="microlicao__lembrete">{atual.lembrete}</p>
        </div>
      ) : (
        <fieldset className="microlicao__cartao microlicao__verificacao">
          <legend>{licao.verificacao.pergunta}</legend>
          {licao.verificacao.opcoes.map((o) => (
            <label key={o.id} className={`opcao${escolha === o.id ? (o.correta ? " opcao--certa" : " opcao--errada") : ""}`}>
              <input
                type="radio"
                name={idGrupo}
                value={o.id}
                checked={escolha === o.id}
                onChange={() => {
                  setEscolha(o.id);
                  if (o.correta) onEntendeu();
                }}
              />
              <span>{o.texto}</span>
            </label>
          ))}
          {opcao && (
            <p className={`aviso-bloco ${opcao.correta ? "aviso-bloco--ok" : "aviso-bloco--erro"}`} role="status">
              {opcao.feedback}
            </p>
          )}
        </fieldset>
      )}

      <div className="microlicao__nav">
        <button type="button" className="botao botao--secundario" disabled={passo === 0} onClick={() => setPasso((p) => p - 1)}>
          ← Voltar
        </button>
        {!naVerificacao && (
          <button type="button" className="botao botao--primario" onClick={() => setPasso((p) => p + 1)}>
            {passo === total - 1 ? "Ir para a verificação" : "Continuar →"}
          </button>
        )}
        {naVerificacao && entendeu && <span className="microlicao__ok">✓ Microlição concluída</span>}
      </div>
    </div>
  );
}

export default function TrilhaScreen({ onConcluir, concluida }) {
  const [entendeu, setEntendeu] = useState(concluida);
  const [quizFeito, setQuizFeito] = useState(concluida);

  return (
    <div className="trilha">
      <div className="aviso-bloco trilha__contexto">
        <strong>{licao.contexto.texto}</strong>
        {licao.contexto.normas.map((n) => <p key={n}>{n}</p>)}
      </div>

      <section className="trilha__parte" aria-labelledby="parte-licao">
        <h2 id="parte-licao"><span className="trilha__num">A</span> {licao.titulo}</h2>
        <Microlicao entendeu={entendeu} onEntendeu={() => setEntendeu(true)} />
      </section>

      <section className="trilha__parte" aria-labelledby="parte-lab">
        <h2 id="parte-lab"><span className="trilha__num">B</span> Laboratório: veja uma IA tentando</h2>
        <p>
          Escolha uma amostra autorizada e mude a qualidade do vídeo. Repare quando a IA passa a dizer
          &quot;inconclusivo&quot;. Nenhuma IA prova que um vídeo é original ou manipulado.
        </p>
        <Externo id="LabDetector" />
      </section>

      <section className="trilha__parte" aria-labelledby="parte-quiz">
        <h2 id="parte-quiz"><span className="trilha__num">C</span> Quiz: golpes que mais aparecem no Piauí</h2>
        <Externo id="QuizPrebunking" props={{ onConcluir: () => setQuizFeito(true) }} />
      </section>

      <section className="cartao trilha__fim" aria-labelledby="fim-trilha">
        <h2 id="fim-trilha">Fechar a Trilha</h2>
        <ul className="trilha__checklist">
          <li className={entendeu ? "feito" : undefined}>{entendeu ? "✓" : "○"} Microlição com a verificação</li>
          <li className={quizFeito ? "feito" : undefined}>{quizFeito ? "✓" : "○"} Quiz dos golpes (recomendado)</li>
        </ul>
        {concluida ? (
          <p className="trilha__dica">A Trilha já está marcada como concluída neste aparelho.</p>
        ) : (
          <>
            <button type="button" className="botao botao--primario botao--largo" disabled={!entendeu} onClick={onConcluir}>
              Concluir a Trilha
            </button>
            {!entendeu && <p className="trilha__dica">Responda a verificação da microlição para concluir.</p>}
          </>
        )}
      </section>
    </div>
  );
}
