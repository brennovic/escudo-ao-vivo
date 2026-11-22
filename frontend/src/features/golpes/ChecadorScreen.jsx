// Tela 3 "Posso enviar meus dados?" (VJ-13). Tudo roda no navegador: a mensagem colada
// não sai do aparelho e não é guardada (some ao trocar de tela).
import { useRef, useState } from "react";
import canaisJson from "../../data/golpes/canais.json";
import { analisarMensagem } from "../../engine/antigolpe/index.js";
import { gerarAlertaSeguro } from "./alertaSeguro.js";
import "./golpes.css";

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
  ALTO: { icone: "⛔", classe: "alto" },
  ATENCAO: { icone: "⚠", classe: "atencao" },
  SEM_SINAIS_FORTES: { icone: "ℹ", classe: "sem" },
};

const RESPOSTA_UI = {
  NAO: { titulo: "Não envie seus dados.", classe: "nao" },
  SO_DEPOIS_DE_CONFIRMAR: { titulo: "Só depois de confirmar.", classe: "confirmar" },
  NAO_HA_PEDIDO_DE_DADOS: { titulo: "A mensagem não pede seus dados.", classe: "sem" },
};

const CANAIS = Object.fromEntries(canaisJson.canais.map((c) => [c.id, c]));

/** Divide o texto em pedaços, marcando os trechos que ativaram sinais. */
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
  const nivel = NIVEL_UI[r.nivel];
  const resposta = RESPOSTA_UI[r.posso_enviar.resposta];
  const fortes = r.padroes.filter((p) => p.forca === "forte");
  const parciais = r.padroes.filter((p) => p.forca !== "forte");
  return (
    <section className={`cartao checador__resultado checador__resultado--${nivel.classe}`} aria-labelledby="checador-resultado">
      <h3 id="checador-resultado" ref={tituloRef} tabIndex={-1} className="checador__nivel">
        <span aria-hidden="true" className="checador__icone">{nivel.icone}</span> {r.rotulo}
      </h3>

      <div className={`checador__resposta checador__resposta--${resposta.classe}`}>
        <p className="checador__pergunta">Posso enviar meus dados?</p>
        <p className="checador__resposta-titulo">{resposta.titulo}</p>
        <p>{r.posso_enviar.motivo}</p>
      </div>

      {fortes.length > 0 && (
        <p className="checador__padrao">
          Tem cara de: <strong>{fortes.map((p) => p.nome).join(", ")}</strong>
        </p>
      )}
      {r.nivel !== "ALTO" && parciais.length > 0 && (
        <p className="checador__padrao">
          Lembra: <strong>{parciais.map((p) => p.nome).join(", ")}</strong> (sem fechar o padrão)
        </p>
      )}

      <p>{r.explicacao}</p>

      {confirmarComCirculo && (
        <section className="checador__complemento" aria-labelledby="checador-circulo">
          <h4 id="checador-circulo">Está na dúvida? Confirme com seu Círculo de Confiança</h4>
          <CartaoCopia texto={ROTEIRO} rotulo="Copiar roteiro" confirmacao="Roteiro copiado!" />
        </section>
      )}

      {temSinais && (
        <details className="checador__complemento">
          <summary>🤖 Raio-X da IA: como a IA é usada nesse golpe</summary>
          <p>{r.como_ia_e_usada ?? "A IA pode criar textos, imagens ou vozes convincentes. Os sinais encontrados orientam o que verificar. Confirme o pedido por um contato que você já conhece."}</p>
        </details>
      )}

      {r.sinais.length > 0 && (
        <>
          <h4>Sinais que encontrei</h4>
          <p className="checador__mensagem" aria-label="Mensagem com os trechos destacados">
            {destacar(texto, r.sinais.map((s) => s.trecho)).map((p, i) => (p.marcado ? <mark key={i}>{p.texto}</mark> : <span key={i}>{p.texto}</span>))}
          </p>
          <ul className="checador__sinais">
            {r.sinais.map((s) => (
              <li key={s.id}>
                <strong>{s.rotulo}</strong>
                <span className="checador__trecho">“{s.trecho}”</span>
              </li>
            ))}
          </ul>
        </>
      )}

      <h4>O que fazer</h4>
      <ul className="checador__acoes">
        {r.acoes.map((a) => (
          <li key={a.id}>{a.texto}</li>
        ))}
      </ul>

      {r.canais.length > 0 && (
        <>
          <h4>Onde pedir ajuda</h4>
          <ul className="checador__canais">
            {r.canais.map((id) => CANAIS[id]).filter(Boolean).map((c) => (
              <li key={c.id} className="checador__canal">
                <strong>{c.nome}</strong>
                {c.contato && <span className="checador__contato">{c.contato}</span>}
                <span>{c.como}</span>
                <a href={c.fonte} target="_blank" rel="noopener noreferrer">Fonte: {c.fonte_nome} ↗</a>
              </li>
            ))}
          </ul>
        </>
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
    </section>
  );
}

export default function ChecadorScreen({ onConcluir }) {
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
    <div className="checador">
      <p>
        Recebeu uma mensagem estranha pedindo Pix, código, selfie ou documento? Cole aqui antes de responder. Eu mostro os
        sinais, digo se dá para enviar os seus dados e o que fazer.
      </p>
      <p className="aviso-bloco aviso-bloco--atencao">{AVISO_FIXO}</p>

      <form
        className="checador__form"
        onSubmit={(e) => {
          e.preventDefault();
          analisar();
        }}
      >
        <div className="campo">
          <label htmlFor="checador-texto">Mensagem recebida</label>
          <textarea
            id="checador-texto"
            rows={5}
            maxLength={TAMANHO_MAXIMO}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="Cole aqui a mensagem do WhatsApp, SMS ou e-mail"
            autoComplete="off"
            spellCheck={false}
          />
        </div>
        <div className="checador__botoes">
          <button type="submit" className="botao botao--primario" disabled={!texto.trim()}>
            Analisar
          </button>
          {texto && (
            <button
              type="button"
              className="botao botao--texto"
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

      <div className="checador__exemplos">
        <p id="checador-exemplos">Ou teste com um exemplo inventado:</p>
        <div className="checador__exemplos-botoes" role="group" aria-labelledby="checador-exemplos">
          {EXEMPLOS.map((ex) => (
            <button key={ex.id} type="button" className="botao botao--secundario" onClick={() => usarExemplo(ex)}>
              {ex.rotulo}
            </button>
          ))}
        </div>
      </div>

      <div aria-live="polite">
        {erro && <p className="aviso-bloco aviso-bloco--erro" role="alert">{ERRO}</p>}
        {resultado && <Resultado key={analiseId} r={resultado} texto={analisado} tituloRef={tituloRef} />}
      </div>
    </div>
  );
}
