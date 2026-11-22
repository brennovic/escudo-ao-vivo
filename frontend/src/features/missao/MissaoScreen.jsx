// "Proteger: Missão Família" (VJ-14): Palavra-Segredo, Círculo de Confiança e check-up em acordeões.
// Nada é guardado: a Palavra-Segredo, o círculo e as caixas marcadas somem ao sair da tela.
import { useState } from "react";
import canaisJson from "../../data/golpes/canais.json";
import { IconeEscudo, IconeProfessor, IconeUsuario } from "../../app/Icones";
import { gerarPalavraSegredo } from "./palavraSegredo.js";
import "./missao.css";

const CANAIS = Object.fromEntries(canaisJson.canais.map((c) => [c.id, c]));
const MINIMO = 3;

const CIRCULO = [
  {
    id: "palavra_segredo",
    titulo: "Familiar de referência",
    descricao: "Escolha um familiar de referência e combine pessoalmente com ele a Palavra-Segredo para confirmar pedidos urgentes.",
  },
  {
    id: "adulto_confiavel",
    titulo: "Adulto de confiança na escola",
    descricao: "Saiba qual professor ou pessoa da coordenação pode ajudar se algo on-line deixar você preocupado.",
  },
  {
    id: "canal_oficial",
    titulo: "Canal oficial de ajuda salvo",
    descricao: "Escolha um canal adequado e salve por conta própria no seu aparelho. Não informe seus dados aqui.",
    canais: ["bo_facil", "safernet_ajuda", "procon_mppi"],
  },
];

const ITENS = [
  {
    id: "palavra_segredo",
    titulo: "Combinar a Palavra-Segredo (obrigatório)",
    como: "Escolham juntos, pessoalmente, uma palavra que só a família sabe. Se alguém pedir dinheiro por mensagem, pergunte a palavra antes de qualquer Pix.",
    fonte: null,
  },
  {
    id: "circulo_confianca",
    titulo: "Montar o Círculo de Confiança",
    como: "Escolha até 3 pessoas (pelo papel, sem precisar escrever nomes) e combine: antes de pagar, mandar documento ou clicar em link estranho, você mostra a mensagem para uma delas.",
    fonte: null,
  },
  {
    id: "whatsapp_duas_etapas",
    titulo: "Ativar confirmação em duas etapas no WhatsApp",
    como: "No WhatsApp: Configurações → Conta → Confirmação em duas etapas. Crie um PIN que só você sabe.",
    fonte: { nome: "Central de Ajuda do WhatsApp", link: null },
  },
  {
    id: "bc_protege",
    titulo: "Ativar o BC Protege+",
    como: CANAIS.bc_protege.como,
    fonte: { nome: CANAIS.bc_protege.fonte_nome, link: CANAIS.bc_protege.fonte },
  },
  {
    id: "bo_facil",
    titulo: `Salvar o B.O. Fácil na agenda (${CANAIS.bo_facil.contato})`,
    como: CANAIS.bo_facil.como,
    fonte: { nome: CANAIS.bo_facil.fonte_nome, link: CANAIS.bo_facil.fonte },
  },
  {
    id: "med_pix",
    titulo: "Saber contestar um Pix (MED 2.0)",
    como: CANAIS.med_pix.como,
    fonte: { nome: CANAIS.med_pix.fonte_nome, link: CANAIS.med_pix.fonte },
  },
];

export const PAPEIS_CIRCULO = [
  { id: "mae_pai", rotulo: "Mãe ou pai", icone: "usuario" },
  { id: "responsavel", rotulo: "Responsável", icone: "usuario" },
  { id: "avos", rotulo: "Avó ou avô", icone: "usuario" },
  { id: "irmaos", rotulo: "Irmã(o) mais velha(o)", icone: "usuario" },
  { id: "tios", rotulo: "Tia ou tio", icone: "usuario" },
  { id: "professor", rotulo: "Professor(a)", icone: "professor" },
];
const MAX_CIRCULO = 3;

const QUANDO_ACIONAR = [
  "Pedido de Pix, depósito ou taxa (mesmo de \"parente\").",
  "Vaga ou prêmio que pede documento, selfie ou pagamento.",
  "Link para \"regularizar conta\" ou código que chegou por SMS.",
  "Áudio ou vídeo de alguém conhecido pedindo algo com pressa.",
];

function CirculoDeConfianca({ onMontado }) {
  const [escolhidos, setEscolhidos] = useState([]);
  const cheio = escolhidos.length >= MAX_CIRCULO;

  function alternar(id) {
    const atual = escolhidos;
    const novo = atual.includes(id) ? atual.filter((x) => x !== id) : atual.length < MAX_CIRCULO ? [...atual, id] : atual;
    setEscolhidos(novo);
    if (novo.length > 0) onMontado();
  }

  return (
    <section className="missao__circulo" aria-labelledby="missao-circulo">
      <h2 id="missao-circulo">2. Círculo de Confiança</h2>
      <p className="missao__intro">
        Escolha até {MAX_CIRCULO} pessoas que você vai procurar antes de agir numa mensagem suspeita. Só o papel, sem nomes.
      </p>
      <div className="missao__papeis" role="group" aria-label="Pessoas do seu Círculo de Confiança">
        {PAPEIS_CIRCULO.map((p) => {
          const marcado = escolhidos.includes(p.id);
          return (
            <button
              key={p.id}
              type="button"
              className={`missao__papel${marcado ? " missao__papel--marcado" : ""}`}
              aria-pressed={marcado}
              disabled={!marcado && cheio}
              onClick={() => alternar(p.id)}
            >
              {p.icone === "professor" ? <IconeProfessor size={16} /> : <IconeUsuario size={16} />} {p.rotulo}
            </button>
          );
        })}
      </div>
      {escolhidos.length > 0 && (
        <div className="missao__pacto" role="status">
          <strong><IconeEscudo size={15} /> Meu combinado:</strong>{" "}
          antes de pagar, mandar documento ou clicar em link estranho, eu mostro a mensagem para{" "}
          {escolhidos.map((id) => PAPEIS_CIRCULO.find((p) => p.id === id).rotulo.toLowerCase()).join(", ")}.
        </div>
      )}
      <details className="missao__detalhe">
        <summary>Quando acionar o círculo?</summary>
        <ul>
          {QUANDO_ACIONAR.map((q) => (
            <li key={q}>{q}</li>
          ))}
        </ul>
      </details>
      <p className="missao__nota">Nada disso é guardado. O Detetive IA e o Checador lembram você do seu círculo nas ações.</p>
    </section>
  );
}

export default function MissaoScreen({ onConcluir }) {
  const [palavra, setPalavra] = useState(() => gerarPalavraSegredo());
  const [feitos, setFeitos] = useState(() => new Set());
  const [circuloFeitos, setCirculoFeitos] = useState(() => new Set());
  const [cumprida, setCumprida] = useState(false);
  const pronto = feitos.has("palavra_segredo") && feitos.size >= MINIMO;

  function alternar(id) {
    setFeitos((atual) => {
      const novo = new Set(atual);
      if (novo.has(id)) novo.delete(id);
      else novo.add(id);
      return novo;
    });
  }

  function alternarCirculo(id) {
    setCirculoFeitos((atual) => {
      const novo = new Set(atual);
      if (novo.has(id)) novo.delete(id);
      else novo.add(id);
      return novo;
    });
  }

  return (
    <div className="missao">
      <p className="missao__intro">
        15 minutos com a sua família para fechar as portas que os golpistas mais usam no Piauí.
      </p>

      <section className="missao__palavra" aria-labelledby="missao-palavra">
        <h2 id="missao-palavra">1. Palavra-Segredo da família</h2>
        <div className="missao__palavra-linha">
          <p className="missao__sugestao" aria-live="polite">
            {palavra}
          </p>
          <button type="button" className="botao botao--roxo" onClick={() => setPalavra(gerarPalavraSegredo())}>
            Sortear outra
          </button>
        </div>
        <p className="missao__nota">
          Combine pessoalmente e não escreva em mensagem. O Veraz Jovem não guarda essa palavra.
        </p>
      </section>

      <CirculoDeConfianca onMontado={() => setFeitos((a) => (a.has("circulo_confianca") ? a : new Set([...a, "circulo_confianca"])))} />

      <section className="missao__checklist" aria-labelledby="missao-checkup">
        <h2 id="missao-checkup">3. Check-up da família</h2>
        <p className="missao__intro">
          Marque a Palavra-Segredo e pelo menos mais {MINIMO - 1} itens para concluir.
        </p>
        <ul className="missao__itens">
          {ITENS.map((item) => (
            <li key={item.id} className={`missao__item${feitos.has(item.id) ? " missao__item--feito" : ""}`}>
              <label className="missao__marcar">
                <input type="checkbox" checked={feitos.has(item.id)} onChange={() => alternar(item.id)} />
                <span>{item.titulo}</span>
              </label>
              <details className="missao__detalhe">
                <summary>Como fazer</summary>
                <p>{item.como}</p>
                {item.fonte &&
                  (item.fonte.link ? (
                    <a className="missao__fonte" href={item.fonte.link} target="_blank" rel="noopener noreferrer">
                      Fonte: {item.fonte.nome} ↗
                    </a>
                  ) : (
                    <span className="missao__fonte">Onde achar: {item.fonte.nome}</span>
                  ))}
              </details>
            </li>
          ))}
        </ul>
      </section>

      <section className="missao__circulo" aria-labelledby="missao-circulo">
        <h2 id="missao-circulo">Meu Círculo de Confiança</h2>
        <p>Reflita sobre quem pode ajudar. Estas marcações ficam só enquanto esta tela estiver aberta.</p>
        <ul className="missao__circulo-itens">
          {CIRCULO.map((item) => (
            <li key={item.id} className={`cartao missao__circulo-item${circuloFeitos.has(item.id) ? " missao__circulo-item--feito" : ""}`}>
              <label className="missao__marcar">
                <input type="checkbox" checked={circuloFeitos.has(item.id)} onChange={() => alternarCirculo(item.id)} />
                <span>{item.titulo}</span>
              </label>
              <p>{item.descricao}</p>
              {item.canais && (
                <ul className="missao__canais">
                  {item.canais.map((id) => {
                    const canal = CANAIS[id];
                    return (
                      <li key={id}>
                        <strong>{canal.nome}</strong>: {canal.contato} — {canal.quando}
                        <a href={canal.fonte} target="_blank" rel="noopener noreferrer"> Fonte oficial ↗</a>
                      </li>
                    );
                  })}
                </ul>
              )}
            </li>
          ))}
        </ul>
      </section>

      <div className="missao__final">
        <p className="missao__contagem" aria-live="polite">
          {feitos.size} de {ITENS.length} itens feitos
        </p>
        {cumprida ? (
          <p className="aviso-bloco aviso-bloco--ok" role="status" style={{ margin: 0 }}>
            ✓ Missão cumprida! Sua família está mais preparada.
          </p>
        ) : (
          <button
            type="button"
            className="botao botao--verde"
            disabled={!pronto}
            onClick={() => {
              setCumprida(true);
              onConcluir?.();
            }}
          >
            Missão cumprida
          </button>
        )}
      </div>
    </div>
  );
}
