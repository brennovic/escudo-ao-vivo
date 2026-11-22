// Etapa 1 "Aprender": fluxo sequencial limpo (1 passo focado por vez, zero emojis, zero textão).
import { useId, useState } from "react";
import licao from "../../data/trilha/microlicao.json";
import { hrefDaRota } from "../../app/rotas";
import Externo from "../../app/Externo";
import {
  IconeCartaoIA,
  IconeCartas,
  IconeCelular,
  IconeChapeu,
  IconeCheck,
  IconeDuvida,
  IconeFrasco,
  IconeLampada,
  IconeLupa,
  IconeProfessor,
  IconeRobo,
  IconeX,
} from "../../app/Icones";
import TextoComGlossario from "./Glossario.jsx";
import "./trilha.css";
import "./trilha-mapa.css";

export const IDS_PASSOS = licao.mapa.map((p) => p.id);
export const PASSOS_OBRIGATORIOS = ["como_funciona", "mito_verdade", "simulador"];
const G = licao.glossario;

function IconePasso({ id, size = 16 }) {
  if (id === "como_funciona") return <IconeRobo size={size} />;
  if (id === "mito_verdade") return <IconeCartas size={size} />;
  if (id === "simulador") return <IconeCelular size={size} />;
  return <IconeLupa size={size} />;
}

function ComoFunciona({ feito, onFeito, onSeguir }) {
  const total = licao.passos.length;
  const [i, setI] = useState(feito ? total + 1 : 0);
  const [escolha, setEscolha] = useState(null);
  const [confirmado, setConfirmado] = useState(false);
  const idGrupo = useId();
  const noAntesDepois = i === total;
  const naVerificacao = i > total;
  const cartao = licao.passos[i];
  const opcao = licao.verificacao.opcoes.find((o) => o.id === escolha);

  return (
    <section className="passo-card passo-card--focado" aria-labelledby="passo1-titulo">
      <div className="passo-card__topo-mini">
        <span className="passo-etiqueta">
          <IconeRobo size={15} /> Parte 1 · Como a IA funciona
        </span>
        <div className="passo-card__pontos" aria-hidden="true">
          {Array.from({ length: total + 2 }, (_, k) => (
            <span key={k} className={k <= i ? "passo-ponto passo-ponto--feito" : "passo-ponto"} />
          ))}
        </div>
      </div>

      {!noAntesDepois && !naVerificacao && (
        <div className="cartao-ia" key={cartao.id}>
          <span className="cartao-ia__badge-ico" aria-hidden="true">
            <IconeCartaoIA id={cartao.id} size={26} />
          </span>
          <h3 id="passo1-titulo" className="cartao-ia__titulo">{cartao.titulo}</h3>
          <p className="cartao-ia__texto">
            <TextoComGlossario texto={cartao.texto} glossario={G} />
          </p>
          <p className="cartao-ia__exemplo">
            <IconeCelular size={16} />
            <span>
              <strong>No dia a dia:</strong> <TextoComGlossario texto={cartao.exemplo} glossario={G} />
            </span>
          </p>
          <p className="cartao-ia__lembrete">
            <IconeLampada size={16} />
            <span>{cartao.lembrete}</span>
          </p>
        </div>
      )}

      {noAntesDepois && (
        <div className="antes-depois">
          <h3 id="passo1-titulo">{licao.antes_depois.titulo}</h3>
          <div className="antes-depois__grade">
            <div className="antes-depois__lado antes-depois__lado--antes">
              <span className="antes-depois__rotulo">Antes</span>
              <p>{licao.antes_depois.antes}</p>
            </div>
            <span className="antes-depois__seta" aria-hidden="true">→</span>
            <div className="antes-depois__lado antes-depois__lado--depois">
              <span className="antes-depois__rotulo">Com IA</span>
              <p><TextoComGlossario texto={licao.antes_depois.depois} glossario={G} /></p>
            </div>
          </div>
        </div>
      )}

      {naVerificacao && (
        <fieldset className="micro-verificacao">
          <legend id="passo1-titulo" className="micro-verificacao__legenda">
            <IconeDuvida size={18} />
            <span>{licao.verificacao.pergunta}</span>
          </legend>
          <div className="micro-opcoes-grid">
            {licao.verificacao.opcoes.map((o) => {
              const marcada = escolha === o.id;
              const classe = confirmado && marcada ? (o.correta ? " opcao--certa" : " opcao--errada") : "";
              return (
                <label key={o.id} className={`opcao${classe}`}>
                  <input
                    type="radio"
                    name={idGrupo}
                    value={o.id}
                    checked={marcada}
                    onChange={() => {
                      setEscolha(o.id);
                      setConfirmado(false);
                    }}
                  />
                  <span>{o.texto}</span>
                </label>
              );
            })}
          </div>
          {confirmado && opcao && (
            <p className={`aviso-bloco ${opcao.correta ? "aviso-bloco--ok" : "aviso-bloco--erro"}`} role="status">
              {opcao.feedback}
            </p>
          )}
        </fieldset>
      )}

      <div className="passo-card__acoes">
        {i > 0 ? (
          <button type="button" className="botao botao--secundario" onClick={() => setI((n) => n - 1)}>
            ← Anterior
          </button>
        ) : (
          <span />
        )}
        {!naVerificacao ? (
          <button type="button" className="botao botao--roxo" onClick={() => setI((n) => n + 1)}>
            {noAntesDepois ? "Responder pergunta →" : "Próximo →"}
          </button>
        ) : feito ? (
          <button type="button" className="botao botao--roxo" onClick={onSeguir}>
            Próxima etapa: Mito ou Verdade →
          </button>
        ) : (
          <button
            type="button"
            className="botao botao--roxo"
            disabled={!escolha}
            onClick={() => {
              setConfirmado(true);
              if (opcao?.correta) onFeito();
            }}
          >
            Verificar resposta →
          </button>
        )}
      </div>
    </section>
  );
}

function MitoOuVerdade({ feito, onFeito, onVoltar, onSeguir }) {
  const [viradas, setViradas] = useState(() => new Set(feito ? licao.mitos.map((m) => m.id) : []));

  function virar(id) {
    if (viradas.has(id)) return;
    const novo = new Set(viradas);
    novo.add(id);
    setViradas(novo);
    if (novo.size === licao.mitos.length) onFeito();
  }

  const todas = viradas.size === licao.mitos.length;
  return (
    <section className="passo-card passo-card--focado" aria-labelledby="passo2-titulo">
      <div className="passo-card__topo-mini">
        <span className="passo-etiqueta">
          <IconeCartas size={15} /> Parte 2 · Mito ou Verdade?
        </span>
      </div>
      <h3 id="passo2-titulo" className="passo-card__titulo">Toque em cada carta para descobrir.</h3>
      <div className="mitos">
        {licao.mitos.map((m) => {
          const virada = viradas.has(m.id);
          return (
            <button
              key={m.id}
              type="button"
              className={`mito${virada ? " mito--virada" : ""}${virada ? (m.verdade ? " mito--verdade" : " mito--mito") : ""}`}
              aria-pressed={virada}
              onClick={() => virar(m.id)}
            >
              {virada ? (
                <>
                  <span className="mito__selo">
                    {m.verdade ? <IconeCheck size={15} /> : <IconeX size={15} />}
                    {m.verdade ? "Verdade" : "Mito"}
                  </span>
                  <span className="mito__texto">{m.explicacao}</span>
                </>
              ) : (
                <>
                  <span className="mito__frase">“{m.frente}”</span>
                  <span className="mito__dica">Toque para virar</span>
                </>
              )}
            </button>
          );
        })}
      </div>
      <div className="passo-card__acoes">
        <button type="button" className="botao botao--secundario" onClick={onVoltar}>
          ← Anterior
        </button>
        <button type="button" className="botao botao--roxo" disabled={!todas} onClick={onSeguir}>
          {todas ? "Próxima etapa: Simulador →" : `Vire mais ${licao.mitos.length - viradas.size} carta(s)`}
        </button>
      </div>
    </section>
  );
}

function Simulador({ feito, onFeito, onVoltar, onSeguir }) {
  return (
    <section className="passo-card passo-card--focado" aria-labelledby="passo3-titulo">
      <div className="passo-card__topo-mini">
        <span className="passo-etiqueta">
          <IconeCelular size={15} /> Parte 3 · Simulador
        </span>
      </div>
      <h3 id="passo3-titulo" className="passo-card__titulo">Você cairia?</h3>
      <Externo id="QuizPrebunking" props={{ onConcluir: onFeito }} />
      <div className="passo-card__acoes">
        <button type="button" className="botao botao--secundario" onClick={onVoltar}>
          ← Anterior
        </button>
        {feito && (
          <button type="button" className="botao botao--roxo" onClick={onSeguir}>
            Próxima etapa: Prática e Conclusão →
          </button>
        )}
      </div>
    </section>
  );
}

function MaoNaMassa({ concluida, prontos, onFeito, onVoltar, onConcluir }) {
  const finalizarEAvancar = () => {
    onFeito();
    onConcluir?.();
    window.location.hash = hrefDaRota("missao");
  };

  return (
    <section className="passo-card passo-card--focado" aria-labelledby="passo4-titulo">
      <div className="passo-card__topo-mini">
        <span className="passo-etiqueta">
          <IconeLupa size={15} /> Parte 4 · Mão na massa
        </span>
      </div>
      <h3 id="passo4-titulo" className="passo-card__titulo">
        {concluida ? "Trilha concluída!" : "Pronto para praticar ou avançar?"}
      </h3>
      <p className="passo-card__sub">
        Se quiser, teste uma das ferramentas agora — ou conclua esta etapa e siga para Proteger.
      </p>

      <div className="mao-na-massa">
        <a className="mao-na-massa__opcao" href={hrefDaRota("checar")} onClick={onFeito}>
          <span className="mao-na-massa__ico" aria-hidden="true">
            <IconeLupa size={22} />
          </span>
          <strong>Detetive IA</strong>
          <span>Cheque mensagens, prints e vagas suspeitas.</span>
        </a>
        <a className="mao-na-massa__opcao" href={hrefDaRota("lab")} onClick={onFeito}>
          <span className="mao-na-massa__ico" aria-hidden="true">
            <IconeFrasco size={22} />
          </span>
          <strong>Laboratório de IA</strong>
          <span>Veja na prática quando a IA acerta ou diz “inconclusivo”.</span>
        </a>
      </div>

      <div className="passo-card__acoes">
        <button type="button" className="botao botao--secundario" onClick={onVoltar}>
          ← Anterior
        </button>
        <button
          type="button"
          className="botao botao--verde"
          disabled={!prontos && !concluida}
          onClick={finalizarEAvancar}
        >
          <IconeCheck size={16} />
          {concluida ? "Ir para Proteger →" : "Concluir Aprender e ir para Proteger →"}
        </button>
      </div>
    </section>
  );
}

export default function TrilhaScreen({ onConcluir, concluida }) {
  const [atual, setAtual] = useState("como_funciona");
  const [feitos, setFeitos] = useState(() => new Set(concluida ? IDS_PASSOS : []));
  const marcar = (id) => setFeitos((s) => (s.has(id) ? s : new Set([...s, id])));
  const idxAtual = Math.max(0, IDS_PASSOS.indexOf(atual));

  const irParaIndice = (novoIdx) => {
    const limitado = Math.max(0, Math.min(IDS_PASSOS.length - 1, novoIdx));
    setAtual(IDS_PASSOS[limitado]);
    window.scrollTo?.(0, 0);
  };

  const prontos = PASSOS_OBRIGATORIOS.every((id) => feitos.has(id));
  const pct = Math.round(((idxAtual + (concluida ? 1 : 0)) / IDS_PASSOS.length) * 100);

  return (
    <div className="trilha trilha--sequencial">
      {/* Cabeçalho minimalista + barra linear de sequência */}
      <header className="trilha-seq-topo">
        <div className="trilha-seq-topo__linha">
          <h2 className="trilha-topo__titulo">
            <IconeChapeu size={22} />
            <span>Aprender</span>
          </h2>
          <span className="trilha-seq-contagem">
            Passo {idxAtual + 1} de {IDS_PASSOS.length}
          </span>
        </div>

        <div className="trilha-seq-trilho" aria-hidden="true">
          <span style={{ width: `${Math.max(12, Math.min(100, pct))}%` }} />
        </div>

        <nav className="trilha-seq-nav" aria-label="Sequência de passos">
          {licao.mapa.map((p, idx) => {
            const feito = feitos.has(p.id);
            const ehAtual = atual === p.id;
            const liberado = idx === 0 || feito || ehAtual || feitos.has(IDS_PASSOS[idx - 1]);
            return (
              <button
                key={p.id}
                type="button"
                className={`trilha-seq-pill${ehAtual ? " ativa" : ""}${feito ? " feita" : ""}`}
                aria-current={ehAtual ? "step" : undefined}
                disabled={!liberado}
                onClick={() => irParaIndice(idx)}
              >
                <span className="trilha-seq-pill__num" aria-hidden="true">
                  {feito ? "✓" : p.numero}
                </span>
                <IconePasso id={p.id} size={14} />
                <span>{p.nome}</span>
              </button>
            );
          })}
        </nav>
      </header>

      {/* Apenas 1 etapa focada por vez */}
      {atual === "como_funciona" && (
        <ComoFunciona
          feito={feitos.has("como_funciona")}
          onFeito={() => marcar("como_funciona")}
          onSeguir={() => irParaIndice(1)}
        />
      )}
      {atual === "mito_verdade" && (
        <MitoOuVerdade
          feito={feitos.has("mito_verdade")}
          onFeito={() => marcar("mito_verdade")}
          onVoltar={() => irParaIndice(0)}
          onSeguir={() => irParaIndice(2)}
        />
      )}
      {atual === "simulador" && (
        <Simulador
          feito={feitos.has("simulador")}
          onFeito={() => {
            marcar("simulador");
            onConcluir?.();
          }}
          onVoltar={() => irParaIndice(1)}
          onSeguir={() => irParaIndice(3)}
        />
      )}
      {atual === "teste_real" && (
        <MaoNaMassa
          concluida={concluida}
          prontos={prontos}
          onFeito={() => marcar("teste_real")}
          onVoltar={() => irParaIndice(2)}
          onConcluir={onConcluir}
        />
      )}

      <details className="trilha-professores">
        <summary>
          <IconeProfessor size={16} />
          <span>{licao.para_professores.titulo}</span>
        </summary>
        <p>{licao.para_professores.texto}</p>
        <ul>
          {licao.para_professores.normas.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      </details>
    </div>
  );
}
