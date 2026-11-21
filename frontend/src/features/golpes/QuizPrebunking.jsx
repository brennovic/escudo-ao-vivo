// Quiz de prebunking (VJ-15): 3 cenários fictícios; o feedback nomeia o sinal.
// Entra na Tela 1 (Trilha). onConcluir() avisa o shell quando a pessoa chega ao fim.
import { useRef, useState } from "react";
import quiz from "../../data/golpes/quiz.json";
import "./golpes.css";

export default function QuizPrebunking({ onConcluir }) {
  const [indice, setIndice] = useState(0);
  const [respostas, setRespostas] = useState({});
  const concluiu = useRef(false);
  const fim = indice >= quiz.cenarios.length;
  const acertos = quiz.cenarios.filter((c) => c.opcoes.find((o) => o.id === respostas[c.id])?.correta).length;

  function avancar() {
    const proximo = indice + 1;
    setIndice(proximo);
    if (proximo >= quiz.cenarios.length && !concluiu.current) {
      concluiu.current = true;
      onConcluir?.();
    }
  }

  if (fim) {
    return (
      <div className="quiz cartao" role="status">
        <h3>Quiz concluído</h3>
        <p>
          Você acertou {acertos} de {quiz.cenarios.length}. O mais importante: diante de pressa, segredo, número novo ou
          taxa antes da vaga, pare e confirme por outro canal.
        </p>
        <button
          type="button"
          className="botao botao--secundario"
          onClick={() => {
            setRespostas({});
            setIndice(0);
          }}
        >
          Refazer o quiz
        </button>
      </div>
    );
  }

  const c = quiz.cenarios[indice];
  const escolhida = c.opcoes.find((o) => o.id === respostas[c.id]);
  return (
    <div className="quiz cartao">
      <p className="quiz__progresso">
        Cenário {indice + 1} de {quiz.cenarios.length} · {quiz.introducao}
      </p>
      <h3>{c.titulo}</h3>
      <p className="quiz__bolha">
        <span className="visualmente-oculto">Mensagem inventada: </span>
        {c.mensagem}
      </p>
      <fieldset className="quiz__opcoes" disabled={Boolean(escolhida)}>
        <legend>{c.pergunta}</legend>
        {c.opcoes.map((o) => (
          <button
            key={o.id}
            type="button"
            className={`botao botao--largo quiz__opcao${escolhida?.id === o.id ? (o.correta ? " quiz__opcao--certa" : " quiz__opcao--errada") : ""}`}
            aria-pressed={escolhida?.id === o.id}
            onClick={() => setRespostas((r) => ({ ...r, [c.id]: o.id }))}
          >
            {o.texto}
          </button>
        ))}
      </fieldset>
      {escolhida && (
        <div className={`aviso-bloco ${escolhida.correta ? "aviso-bloco--ok" : "aviso-bloco--atencao"}`} role="status">
          <strong>{escolhida.correta ? "Boa!" : "Quase."}</strong>
          <p>{escolhida.feedback}</p>
          <p className="quiz__sinais">Sinais: {c.sinais.join(" · ")}</p>
          <button type="button" className="botao botao--primario" onClick={avancar}>
            {indice + 1 < quiz.cenarios.length ? "Próximo cenário" : "Ver resultado"}
          </button>
        </div>
      )}
    </div>
  );
}
