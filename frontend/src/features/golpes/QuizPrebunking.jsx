// Simulador "Você cairia?" (evolução do quiz de prebunking VJ-15): conversas fictícias com cara de
// WhatsApp, e-mail de empresa e áudio clonado. O feedback nomeia os sinais do golpe.
// Entra no passo 3 da Trilha. onConcluir() avisa quando a pessoa chega ao fim.
import { useRef, useState } from "react";
import quiz from "../../data/golpes/quiz.json";
import Icone from "../../app/Icone";
import "./golpes.css";
import "./simulador.css";

function TelaWhatsApp({ c }) {
  return (
    <div className="sim-zap" aria-label={`Conversa de WhatsApp inventada com ${c.contato}`}>
      <div className="sim-zap__topo">
        <span className="sim-zap__avatar" aria-hidden="true">{c.contato.slice(0, 1)}</span>
        <span>
          <strong>{c.contato}</strong>
          <small>{c.contato_info}</small>
        </span>
      </div>
      <div className="sim-zap__corpo">
        {c.canal === "audio" && (
          <div className="sim-zap__msg sim-zap__msg--audio">
            <span className="sim-zap__play" aria-hidden="true"><Icone nome="Play" tamanho={14} fill="currentColor" /></span>
            <span className="sim-zap__onda" aria-hidden="true">
              {Array.from({ length: 22 }, (_, i) => (
                <i key={i} style={{ height: `${6 + ((i * 7) % 16)}px` }} />
              ))}
            </span>
            <small>{c.audio_duracao}</small>
            <p className="sim-zap__transcricao">
              <span className="visualmente-oculto">Transcrição do áudio: </span><Icone nome="Mic" tamanho={14} /> “{c.transcricao}”
            </p>
          </div>
        )}
        {(c.mensagens ?? []).map((m, i) => (
          <p key={i} className={`sim-zap__msg${m.de === "eu" ? " sim-zap__msg--eu" : ""}`}>
            {m.texto}
            <small>{m.hora}</small>
          </p>
        ))}
      </div>
    </div>
  );
}

function TelaEmail({ c }) {
  return (
    <div className="sim-email" aria-label="E-mail inventado">
      <p className="sim-email__assunto">{c.assunto}</p>
      <div className="sim-email__de">
        <span className="sim-email__avatar" aria-hidden="true">{c.remetente_nome.slice(0, 1)}</span>
        <span>
          <strong>{c.remetente_nome}</strong>
          <small>&lt;{c.remetente_email}&gt;</small>
        </span>
      </div>
      <p className="sim-email__corpo">{c.corpo}</p>
    </div>
  );
}

const CANAL = {
  whatsapp: { icone: "MessageSquareText", nome: "WhatsApp" },
  email: { icone: "Mail", nome: "E-mail" },
  audio: { icone: "Mic", nome: "Áudio no WhatsApp" },
};

export default function QuizPrebunking({ onConcluir }) {
  const [indice, setIndice] = useState(0);
  const [respostas, setRespostas] = useState({});
  const concluiu = useRef(false);
  const total = quiz.cenarios.length;
  const fim = indice >= total;
  const acertos = quiz.cenarios.filter((c) => c.opcoes.find((o) => o.id === respostas[c.id])?.correta).length;

  function avancar() {
    const proximo = indice + 1;
    setIndice(proximo);
    if (proximo >= total && !concluiu.current) {
      concluiu.current = true;
      onConcluir?.();
    }
  }

  if (fim) {
    return (
      <div className="quiz cartao" role="status">
        <h3>Simulação concluída</h3>
        <p>
          Você acertou {acertos} de {total}. O mais importante: diante de pressa, segredo, número novo, voz pedindo Pix ou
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
          Simular de novo
        </button>
      </div>
    );
  }

  const c = quiz.cenarios[indice];
  const escolhida = c.opcoes.find((o) => o.id === respostas[c.id]);
  return (
    <div className="quiz simulador">
      <p className="quiz__progresso">
        Conversa {indice + 1} de {total} ·{" "}
        {CANAL[c.canal] ? <><Icone nome={CANAL[c.canal].icone} tamanho={15} /> {CANAL[c.canal].nome}</> : c.canal}
      </p>
      <h4 className="simulador__titulo">{c.titulo}</h4>
      <div className="simulador__grade">
        <div className="simulador__tela">
          <span className="visualmente-oculto">Mensagem inventada: </span>
          {c.canal === "email" ? <TelaEmail c={c} /> : <TelaWhatsApp c={c} />}
        </div>
        <div className="simulador__lado">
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
                {indice + 1 < total ? "Próxima conversa" : "Ver resultado"}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
