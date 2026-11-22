// Tela "Checar Agora": duas abas bem claras.
// 💬 Detetive IA (online): conversa com print/texto, pesquisa em fontes reais e veredito com fontes.
// ⚡ Checagem Rápida Offline: motor antigolpe local; a mensagem não sai do aparelho e não é guardada.
import { useRef, useState } from "react";
import canaisJson from "../../data/golpes/canais.json";
import { analisarMensagem } from "../../engine/antigolpe/index.js";
import { hrefDaRota } from "../../app/rotas";
import { IconeAlerta, IconeChat, IconeFrasco, IconeInfo, IconeRaio, IconeRobo, IconeX } from "../../app/Icones";
import DetetiveChat from "./DetetiveChat.jsx";
import { gerarAlertaSeguro } from "./alertaSeguro.js";
import "./golpes.css";
import "./detetive.css";

export const EXEMPLOS = [
  {
    id: "familiar",
    rotulo: "Familiar em Apuros",
    texto: "Oi mãe, troquei de número, salva esse. Preciso de um Pix de R$ 400 urgente, depois te explico. Não conta pro pai.",
  },
  {
    id: "emprego",
    rotulo: "Emprego dos Sonhos",
    texto: "Parabéns! Você foi selecionada para jovem aprendiz sem entrevista. Para garantir a vaga, mande uma selfie segurando seu RG e pague a taxa do uniforme de R$ 60 no Pix.",
  },
  {
    id: "tarefa",
    rotulo: "Golpe da Tarefa",
    texto: "Ganhe R$ 5 por cada vídeo que você curtir! Você já tem R$ 80 de saldo. Para sacar, faça um depósito de ativação de R$ 100.",
  },
];

const AVISO_FIXO = "Triagem educativa: não prova que é golpe nem garante que é seguro. A mensagem não sai do seu aparelho.";
const ERRO = "Não consegui analisar. Na dúvida, não envie dados e confirme por outro canal.";
const TAMANHO_MAXIMO = 2000;

const NIVEL_UI = {
  ALTO: { icone: <IconeX size={20} />, classe: "nao" },
  ATENCAO: { icone: <IconeAlerta size={20} />, classe: "confirmar" },
  SEM_SINAIS_FORTES: { icone: <IconeInfo size={20} />, classe: "sem" },
};

const RESPOSTA_UI = {
  NAO: { titulo: "Não envie seus dados.", classe: "nao" },
  SO_DEPOIS_DE_CONFIRMAR: { titulo: "Só depois de confirmar.", classe: "confirmar" },
  NAO_HA_PEDIDO_DE_DADOS: { titulo: "A mensagem não pede seus dados.", classe: "sem" },
};
export const TITULO_ALTO_SEM_DADOS = { titulo: "Sinais fortes de golpe: não envie nada", classe: "nao" };

const CANAIS = Object.fromEntries(canaisJson.canais.map((c) => [c.id, c]));

export function destacar(texto, trechos) {
  const faixas = [];
  for (const t of trechos) {
    if (!t) continue;
    const i = texto.indexOf(t);
    if (i >= 0) faixas.push([i, i + t.length]);
  }
  faixas.sort((a, b) => a[0] - b[0]);
  const unidas = [];
  for (const f of faixas) {
    const ultima = unidas.at(-1);
    if (ultima && f[0] <= ultima[1]) ultima[1] = Math.max(ultima[1], f[1]);
    else unidas.push([...f]);
  }
  const pedacos = [];
  let pos = 0;
  for (const [a, b] of unidas) {
    if (a > pos) pedacos.push({ texto: texto.slice(pos, a), marcado: false });
    pedacos.push({ texto: texto.slice(a, b), marcado: true });
    pos = b;
  }
  if (pos < texto.length) pedacos.push({ texto: texto.slice(pos), marcado: false });
  return pedacos;
}

const ROTEIRO = [
  "Recebi um pedido suspeito. Você pode me ajudar a confirmar por um contato que já conhecemos?",
  "Se o pedido for de um familiar, ligue para ele e pergunte qual foi a Palavra-Segredo combinada pessoalmente.",
].join("\n");

function CartaoCopia({ texto, rotulo, confirmacao }) {
  const campo = useRef(null);
  const [status, setStatus] = useState("");

  async function copiar() {
    try {
      await navigator.clipboard.writeText(texto);
      setStatus(confirmacao);
    } catch {
      campo.current?.focus();
      campo.current?.select();
      setStatus("Texto selecionado. Use a opção Copiar do seu aparelho.");
    }
  }

  return (
    <>
      <textarea ref={campo} readOnly value={texto} rows={3} aria-label={rotulo} />
      <button type="button" className="botao botao--secundario" onClick={copiar}>{rotulo}</button>
      <p className="checador__copia-status" role="status" aria-live="polite">{status}</p>
    </>
  );
}

function Resultado({ r, texto, tituloRef }) {
  const [alerta, setAlerta] = useState("");
  const temSinais = r.sinais.length > 0 || r.padroes.length > 0;
  const confirmarComCirculo = r.posso_enviar.resposta !== "NAO_HA_PEDIDO_DE_DADOS" || r.nivel === "ATENCAO";
  const nivel = NIVEL_UI[r.nivel] || NIVEL_UI.ATENCAO;
  const respostaBase = RESPOSTA_UI[r.posso_enviar.resposta] || RESPOSTA_UI.SO_DEPOIS_DE_CONFIRMAR;
  const resposta =
    r.nivel === "ALTO" && r.posso_enviar.resposta === "NAO_HA_PEDIDO_DE_DADOS" ? TITULO_ALTO_SEM_DADOS : respostaBase;
  const classeBanner = r.nivel === "ALTO" ? "nao" : resposta.classe;
  const fortes = r.padroes.filter((p) => p.forca === "forte");
  const parciais = r.padroes.filter((p) => p.forca !== "forte");

  return (
    <section className="checador-card" aria-labelledby="checador-resultado">
      <div className={`checador__banner checador__banner--${classeBanner}`}>
        <span aria-hidden="true" className="checador__icone">{nivel.icone}</span>
        <div>
          <h3 id="checador-resultado" ref={tituloRef} tabIndex={-1} className="checador__nivel">
            {resposta.titulo}
          </h3>
          <p>{r.posso_enviar.motivo || r.rotulo}</p>
        </div>
      </div>

      <p className="checador__mensagem" aria-label="Mensagem com os trechos destacados">
        {destacar(texto, r.sinais.map((s) => s.trecho)).map((p, i) =>
          p.marcado ? <mark key={i}>{p.texto}</mark> : <span key={i}>{p.texto}</span>
        )}
      </p>

      <div className="checador__acordeoes">
        <details className="checador__acordeao" open>
          <summary>Por que suspeitamos? ({r.rotulo})</summary>
          <div className="checador__acordeao-corpo">
            {fortes.length > 0 && (
              <p style={{ margin: 0 }}>
                Tem cara de: <strong>{fortes.map((p) => p.nome).join(", ")}</strong>
              </p>
            )}
            {r.nivel !== "ALTO" && parciais.length > 0 && (
              <p style={{ margin: 0 }}>
                Lembra: <strong>{parciais.map((p) => p.nome).join(", ")}</strong>
              </p>
            )}
            <p style={{ margin: 0 }}>{r.explicacao}</p>
            {r.sinais.length > 0 && (
              <ul className="checador__sinais">
                {r.sinais.map((s) => (
                  <li key={s.id}>
                    <strong>{s.rotulo}</strong>
                    <span className="checador__trecho">“{s.trecho}”</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </details>

        {confirmarComCirculo && (
          <section className="checador__complemento" aria-labelledby="checador-circulo">
            <h4 id="checador-circulo">Está na dúvida? Confirme com seu Círculo de Confiança</h4>
            <CartaoCopia texto={ROTEIRO} rotulo="Copiar roteiro" confirmacao="Roteiro copiado!" />
          </section>
        )}

        {temSinais && (
          <details className="checador__complemento">
            <summary><IconeRobo size={15} /> Raio-X da IA: como a IA é usada nesse golpe</summary>
            <p>{r.como_ia_e_usada ?? "A IA pode criar textos, imagens ou vozes convincentes. Os sinais encontrados orientam o que verificar. Confirme o pedido por um contato que você já conhece."}</p>
          </details>
        )}

        <details className="checador__acordeao">
          <summary>O que fazer agora?</summary>
          <div className="checador__acordeao-corpo">
            <ul className="checador__acoes">
              {r.acoes.map((a) => (
                <li key={a.id}>{a.texto}</li>
              ))}
              <li>
                <a href={hrefDaRota("missao")}>Fale com alguém do seu Círculo de Confiança antes de agir →</a>
              </li>
            </ul>
          </div>
        </details>

        {r.canais.length > 0 && (
          <details className="checador__acordeao">
            <summary>Canais oficiais de ajuda</summary>
            <div className="checador__acordeao-corpo">
              <ul className="checador__canais">
                {r.canais.map((id) => CANAIS[id]).filter(Boolean).map((c) => (
                  <li key={c.id} className="checador__canal">
                    <strong>{c.nome}</strong>
                    {c.contato && <span className="checador__contato">{c.contato}</span>}
                    <span>{c.como}</span>
                    <a href={c.fonte} target="_blank" rel="noopener noreferrer">
                      Fonte: {c.fonte_nome} ↗
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </details>
        )}

        {temSinais && (
          <div className="checador__complemento">
            {alerta ? (
              <>
                <h4>Prévia do alerta preventivo</h4>
                <CartaoCopia texto={alerta} rotulo="Copiar alerta seguro" confirmacao="Copiado sem dados pessoais!" />
              </>
            ) : (
              <button type="button" className="botao botao--secundario" onClick={() => setAlerta(gerarAlertaSeguro(r))}>
                Gerar alerta seguro para a família/escola
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

function ChecagemRapida({ onConcluir }) {
  const [texto, setTexto] = useState("");
  const [analisado, setAnalisado] = useState("");
  const [resultado, setResultado] = useState(null);
  const [analiseId, setAnaliseId] = useState(0);
  const [erro, setErro] = useState(false);
  const concluiu = useRef(false);
  const tituloRef = useRef(null);

  function analisar(t = texto) {
    setErro(false);
    try {
      const r = analisarMensagem(t);
      setResultado(r);
      setAnaliseId((id) => id + 1);
      setAnalisado(t);
      if (!concluiu.current) {
        concluiu.current = true;
        onConcluir?.();
      }
      requestAnimationFrame(() => tituloRef.current?.focus());
    } catch {
      setResultado(null);
      setErro(true);
    }
  }

  function usarExemplo(ex) {
    setTexto(ex.texto);
    analisar(ex.texto);
  }

  return (
    <div className="checador-grid">
      {/* Coluna esquerda — entrada limpa */}
      <div className="checador-card">
        <div className="checador-card__topo">
          <span className="checador-card__ico" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
          </span>
          <div>
            <h2 style={{ margin: 0, fontSize: "1.1rem" }}>Analisar mensagem suspeita</h2>
            <p className="checador-card__sub">
              Cole o texto recebido e descubra em segundos quais sinais de golpe aparecem.
            </p>
          </div>
        </div>

        <form
          className="checador__form"
          onSubmit={(e) => {
            e.preventDefault();
            analisar();
          }}
        >
          <label htmlFor="checador-texto" className="visualmente-oculto">
            Mensagem recebida
          </label>
          <textarea
            id="checador-texto"
            rows={5}
            maxLength={TAMANHO_MAXIMO}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="Cole aqui a mensagem (WhatsApp, SMS, vaga, etc.)..."
            autoComplete="off"
            spellCheck={false}
          />

          <div className="checador__exemplos" style={{ marginTop: 12 }}>
            <p id="checador-exemplos">Testar com um exemplo:</p>
            <div className="checador__exemplos-botoes" role="group" aria-labelledby="checador-exemplos">
              {EXEMPLOS.map((ex) => (
                <button key={ex.id} type="button" className="checador__chip" onClick={() => usarExemplo(ex)}>
                  {ex.rotulo}
                </button>
              ))}
            </div>
          </div>

          <div className="checador__botoes">
            <button type="submit" className="botao botao--primario" disabled={!texto.trim()}>
              Analisar mensagem
            </button>
            {texto && (
              <button
                type="button"
                className="botao botao--secundario"
                onClick={() => {
                  setTexto("");
                  setResultado(null);
                  setAnalisado("");
                }}
              >
                Limpar
              </button>
            )}
          </div>
        </form>

        <p className="checador__aviso">{AVISO_FIXO}</p>
      </div>

      {/* Coluna direita — resultado ou estado vazio convidativo */}
      <div aria-live="polite">
        {erro && <p className="aviso-bloco aviso-bloco--erro" role="alert">{ERRO}</p>}
        {resultado ? (
          <Resultado key={analiseId} r={resultado} texto={analisado} tituloRef={tituloRef} />
        ) : (
          <div className="checador-card checador-vazio">
            <span className="checador-vazio__ico" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 2 4 5v6c0 5 3.4 9.3 8 11 4.6-1.7 8-6 8-11V5l-8-3Z" />
                <path d="m9 12 2 2 4-4" />
              </svg>
            </span>
            <h3 style={{ margin: 0, color: "#1d2d4a" }}>O resultado aparece aqui</h3>
            <p>Cole uma mensagem ao lado ou clique em um dos 3 exemplos prontos para ver os sinais destacados.</p>
          </div>
        )}
      </div>
    </div>
  );
}

const ABAS = [
  { id: "detetive", icone: <IconeChat size={20} />, nome: "Detetive IA (print ou chat)", desc: "Online · lê prints e pesquisa em fontes reais" },
  { id: "rapida", icone: <IconeRaio size={20} />, nome: "Checagem Rápida Offline", desc: "Sem internet · a mensagem não sai do aparelho" },
];

function abaInicial() {
  try {
    return globalThis.navigator?.onLine === false ? "rapida" : "detetive";
  } catch {
    return "detetive";
  }
}

export default function ChecadorScreen({ onConcluir }) {
  const [aba, setAba] = useState(abaInicial);
  const concluiu = useRef(false);
  const concluir = () => {
    if (concluiu.current) return;
    concluiu.current = true;
    onConcluir?.();
  };

  return (
    <div className="checar">
      <div className="checar__abas" role="tablist" aria-label="Como você quer checar">
        {ABAS.map((a) => (
          <button
            key={a.id}
            type="button"
            role="tab"
            id={`aba-${a.id}`}
            aria-selected={aba === a.id}
            aria-controls={`painel-${a.id}`}
            className={`checar__aba${aba === a.id ? " checar__aba--ativa" : ""}`}
            onClick={() => setAba(a.id)}
          >
            <span className="checar__aba-icone" aria-hidden="true">{a.icone}</span>
            <span>
              <strong>{a.nome}</strong>
              <small>{a.desc}</small>
            </span>
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`painel-${aba}`} aria-labelledby={`aba-${aba}`}>
        {aba === "detetive" ? (
          <DetetiveChat onVeredito={concluir} onAbrirRapida={() => setAba("rapida")} />
        ) : (
          <ChecagemRapida onConcluir={concluir} />
        )}
      </div>

      <p className="checar__lab">
        Recebeu um vídeo ou áudio estranho?{" "}
        <a href={hrefDaRota("lab")}>
          <IconeFrasco size={15} /> Teste no Laboratório de IA →
        </a>
      </p>
    </div>
  );
}
