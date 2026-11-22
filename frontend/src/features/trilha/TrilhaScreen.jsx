// Etapa 1 "Aprender": Trilha Guiada em um mapa visual de 4 passos rápidos (≈7 min).
// 1. Como a IA funciona (cartões curtos + antes/depois + verificação)  2. Mito ou Verdade?
// 3. Simulador: você cairia? (chat de WhatsApp, e-mail e áudio)        4. Mão na massa (Detetive IA / Laboratório)
// O andamento dos passos fica só na memória da tela; no aparelho vai apenas "trilha concluída".
import { useId, useState } from "react";
import licao from "../../data/trilha/microlicao.json";
import { hrefDaRota } from "../../app/rotas";
import Externo from "../../app/Externo";
import TextoComGlossario from "./Glossario.jsx";
import Icone from "../../app/Icone";
import "./trilha.css";
import "./trilha-mapa.css";

export const IDS_PASSOS = licao.mapa.map((p) => p.id);
export const PASSOS_OBRIGATORIOS = ["como_funciona", "mito_verdade", "simulador"];
const G = licao.glossario;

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
    <section className="passo-card" aria-labelledby="passo1-titulo">
      <div className="passo-card__pontos" aria-hidden="true">
        {Array.from({ length: total + 2 }, (_, k) => (
          <span key={k} className={k <= i ? "passo-ponto passo-ponto--feito" : "passo-ponto"} />
        ))}
      </div>

      {!noAntesDepois && !naVerificacao && (
        <div className="cartao-ia" key={cartao.id}>
          <span className="cartao-ia__icone" aria-hidden="true"><Icone nome={cartao.icone} tamanho={30} /></span>
          <h3 id="passo1-titulo" className="cartao-ia__titulo">{cartao.titulo}</h3>
          <p className="cartao-ia__texto"><TextoComGlossario texto={cartao.texto} glossario={G} /></p>
          <p className="cartao-ia__exemplo">
            <Icone nome="Smartphone" tamanho={18} /> <strong>No dia a dia:</strong> <TextoComGlossario texto={cartao.exemplo} glossario={G} />
          </p>
          <p className="cartao-ia__lembrete"><Icone nome="Lightbulb" tamanho={18} /> {cartao.lembrete}</p>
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
          <legend id="passo1-titulo">
            <Icone nome="CircleHelp" tamanho={20} /> {licao.verificacao.pergunta}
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
        {i > 0 && (
          <button type="button" className="botao botao--secundario" onClick={() => setI((n) => n - 1)}>
            ← Voltar
          </button>
        )}
        {!naVerificacao ? (
          <button type="button" className="botao botao--roxo" onClick={() => setI((n) => n + 1)}>
            {noAntesDepois ? "Testar o que aprendi →" : "Próximo cartão →"}
          </button>
        ) : feito ? (
          <button type="button" className="botao botao--roxo" onClick={onSeguir}>
            Ir para Mito ou Verdade →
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

function MitoOuVerdade({ feito, onFeito, onSeguir }) {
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
    <section className="passo-card" aria-labelledby="passo2-titulo">
      <h3 id="passo2-titulo" className="passo-card__titulo">Mito ou Verdade? Toque para virar cada carta.</h3>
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
                  <span className="mito__selo">{m.verdade ? <><Icone nome="CircleCheck" tamanho={22} /> Verdade</> : <><Icone nome="CircleX" tamanho={22} /> Mito</>}</span>
                  <span className="mito__texto">{m.explicacao}</span>
                </>
              ) : (
                <>
                  <span className="mito__frase">“{m.frente}”</span>
                  <span className="mito__dica"><Icone nome="RotateCcw" tamanho={15} /> Toque para virar</span>
                </>
              )}
            </button>
          );
        })}
      </div>
      {todas && (
        <p className="glossario-dica">
          Palavras novas: {Object.keys(G).slice(0, 4).map((t, k) => (
            <span key={t}>{k > 0 && " · "}<TextoComGlossario texto={t} glossario={G} /></span>
          ))}
        </p>
      )}
      <div className="passo-card__acoes">
        <button type="button" className="botao botao--roxo" disabled={!todas} onClick={onSeguir}>
          {todas ? "Ir para o Simulador →" : `Vire as ${licao.mitos.length - viradas.size} carta(s) que faltam`}
        </button>
      </div>
    </section>
  );
}

function Simulador({ feito, onFeito, onSeguir }) {
  return (
    <section className="passo-card" aria-labelledby="passo3-titulo">
      <h3 id="passo3-titulo" className="passo-card__titulo">Simulador: você cairia?</h3>
      <p className="passo-card__sub">4 conversas inventadas, parecidas com as que chegam no celular. Escolha o que você faria.</p>
      <Externo id="QuizPrebunking" props={{ onConcluir: onFeito }} />
      {feito && (
        <div className="passo-card__acoes">
          <button type="button" className="botao botao--roxo" onClick={onSeguir}>Ir para Mão na massa →</button>
        </div>
      )}
    </section>
  );
}

function MaoNaMassa({ onFeito }) {
  return (
    <section className="passo-card" aria-labelledby="passo4-titulo">
      <h3 id="passo4-titulo" className="passo-card__titulo">Mão na massa: teste uma mensagem ou um vídeo</h3>
      <div className="mao-na-massa">
        <a className="mao-na-massa__opcao" href={hrefDaRota("checar")} onClick={onFeito}>
          <span className="mao-na-massa__ico" aria-hidden="true"><Icone nome="ScanSearch" tamanho={30} /></span>
          <strong>Checar uma mensagem com o Detetive IA</strong>
          <span>Mande a print de um e-mail, WhatsApp ou vaga. Ele pesquisa a empresa e o site.</span>
        </a>
        <a className="mao-na-massa__opcao" href={hrefDaRota("lab")} onClick={onFeito}>
          <span className="mao-na-massa__ico" aria-hidden="true"><Icone nome="FlaskConical" tamanho={30} /></span>
          <strong>Testar um vídeo no Laboratório de IA</strong>
          <span>Veja na prática quando a IA acerta, erra ou diz “inconclusivo”.</span>
        </a>
      </div>
    </section>
  );
}

export default function TrilhaScreen({ onConcluir, concluida }) {
  const [atual, setAtual] = useState("como_funciona");
  const [feitos, setFeitos] = useState(() => new Set(concluida ? IDS_PASSOS : []));
  const marcar = (id) => setFeitos((s) => (s.has(id) ? s : new Set([...s, id])));
  const proximo = (id) => IDS_PASSOS[Math.min(IDS_PASSOS.indexOf(id) + 1, IDS_PASSOS.length - 1)];
  const seguir = (id) => {
    setAtual(proximo(id));
    window.scrollTo?.(0, 0);
  };
  const prontos = PASSOS_OBRIGATORIOS.every((id) => feitos.has(id));
  const pct = Math.round((feitos.size / IDS_PASSOS.length) * 100);

  return (
    <div className="trilha">
      <header className="trilha-topo">
        <div>
          <h2 className="trilha-topo__titulo titulo-com-icone"><Icone nome="GraduationCap" tamanho={28} /> Aprender: Trilha Guiada</h2>
          <p className="trilha-topo__sub">4 passos rápidos, uns 7 minutos. Sem textão.</p>
        </div>
        <div className="trilha-progresso" aria-label={`${feitos.size} de ${IDS_PASSOS.length} passos feitos`}>
          <div className="trilha-progresso__barra" aria-hidden="true">
            <span style={{ width: `${pct}%` }} />
          </div>
          <span className="trilha-progresso__texto">{feitos.size} de {IDS_PASSOS.length} passos</span>
        </div>
      </header>

      <nav aria-label="Mapa da trilha">
        <ol className="trilha-mapa">
          {licao.mapa.map((p) => {
            const feito = feitos.has(p.id);
            const ehAtual = atual === p.id;
            return (
              <li key={p.id}>
                <button
                  type="button"
                  className={`trilha-mapa__passo${ehAtual ? " trilha-mapa__passo--atual" : ""}${feito ? " trilha-mapa__passo--feito" : ""}`}
                  aria-current={ehAtual ? "step" : undefined}
                  onClick={() => setAtual(p.id)}
                >
                  <span className="trilha-mapa__numero" aria-hidden="true">{feito ? <Icone nome="Check" tamanho={15} traco={3} /> : p.numero}</span>
                  <span className="trilha-mapa__icone" aria-hidden="true"><Icone nome={p.icone} tamanho={22} /></span>
                  <span className="trilha-mapa__nome">{p.nome}</span>
                  <span className="trilha-mapa__meta"><Icone nome="Timer" tamanho={13} /> {p.tempo} · {p.formato}</span>
                  {feito && <span className="visualmente-oculto"> (feito)</span>}
                </button>
              </li>
            );
          })}
        </ol>
      </nav>
      {(() => {
        // No celular o mapa vira 4 bolinhas; esta linha diz em que passo a pessoa está.
        // aria-hidden: o leitor de tela já ouve o nome no botão com aria-current="step".
        const p = licao.mapa.find((m) => m.id === atual);
        return <p className="trilha-mapa__atual" aria-hidden="true">{`Passo ${p.numero} · ${p.nome} · ${p.tempo}`}</p>;
      })()}

      {atual === "como_funciona" && (
        <ComoFunciona feito={feitos.has("como_funciona")} onFeito={() => marcar("como_funciona")} onSeguir={() => seguir("como_funciona")} />
      )}
      {atual === "mito_verdade" && (
        <MitoOuVerdade feito={feitos.has("mito_verdade")} onFeito={() => marcar("mito_verdade")} onSeguir={() => seguir("mito_verdade")} />
      )}
      {atual === "simulador" && (
        <Simulador feito={feitos.has("simulador")} onFeito={() => marcar("simulador")} onSeguir={() => seguir("simulador")} />
      )}
      {atual === "teste_real" && <MaoNaMassa onFeito={() => marcar("teste_real")} />}

      <section className="cartao trilha__fim" aria-labelledby="fim-trilha">
        <h2 id="fim-trilha" className="visualmente-oculto">Fechar a Trilha</h2>
        <p className="trilha__fim-texto">
          {prontos ? "Você já sabe o essencial. Bora fechar a Trilha!" : "Faça os passos 1, 2 e 3 para concluir a Trilha."}
        </p>
        {concluida ? (
          <span className="trilha__ok titulo-com-icone"><Icone nome="CircleCheck" tamanho={20} /> Trilha concluída</span>
        ) : (
          <button type="button" className="botao botao--verde" disabled={!prontos} onClick={onConcluir}>
            {prontos ? <><Icone nome="Check" tamanho={18} /> Concluir a Trilha</> : "Complete os passos 1 a 3"}
          </button>
        )}
      </section>

      <details className="trilha-professores">
        <summary><Icone nome="Presentation" tamanho={18} /> {licao.para_professores.titulo}</summary>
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
