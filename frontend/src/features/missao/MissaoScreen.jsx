// Tela 2 "Missão Família" (VJ-14): visual limpo com card hero e check-up em acordeões.
// Nada é guardado: a Palavra-Segredo e as caixas marcadas somem ao sair da tela.
import { useState } from "react";
import canaisJson from "../../data/golpes/canais.json";
import { gerarPalavraSegredo } from "./palavraSegredo.js";
import "./missao.css";

const CANAIS = Object.fromEntries(canaisJson.canais.map((c) => [c.id, c]));
const MINIMO = 3;

const ITENS = [
  {
    id: "palavra_segredo",
    titulo: "Combinar a Palavra-Segredo (obrigatório)",
    como: "Escolham juntos, pessoalmente, uma palavra que só a família sabe. Se alguém pedir dinheiro por mensagem, pergunte a palavra antes de qualquer Pix.",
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

export default function MissaoScreen({ onConcluir }) {
  const [palavra, setPalavra] = useState(() => gerarPalavraSegredo());
  const [feitos, setFeitos] = useState(() => new Set());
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

      <section className="missao__checklist" aria-labelledby="missao-checkup">
        <h2 id="missao-checkup">2. Check-up da família</h2>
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
