// Tela 2 "Missão Família" (VJ-14): o jovem leva para casa um check-up de 15 minutos.
// Nada é guardado: a Palavra-Segredo e as caixas marcadas somem ao sair da tela.
import { useState } from "react";
import canaisJson from "../../data/golpes/canais.json";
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
    titulo: "Combinar a Palavra-Segredo",
    como: "Escolham juntos, pessoalmente, uma palavra que só a família sabe. Se alguém pedir dinheiro por mensagem, pergunte a palavra antes de qualquer Pix.",
    fonte: null,
  },
  {
    id: "whatsapp_duas_etapas",
    titulo: "Ativar a verificação em duas etapas no WhatsApp",
    como: "No WhatsApp: Configurações → Conta → Verificação em duas etapas → Ativar. Crie uma senha que só você sabe. Assim, mesmo que alguém consiga o código do SMS, não entra na sua conta.",
    fonte: { nome: "Central de Ajuda do WhatsApp", link: "https://faq.whatsapp.com/1920866721452534/?cms_platform=android&locale=pt_BR" },
  },
  {
    id: "bc_protege",
    titulo: "Ativar o BC Protege+",
    como: CANAIS.bc_protege.como,
    fonte: { nome: CANAIS.bc_protege.fonte_nome, link: CANAIS.bc_protege.fonte },
  },
  {
    id: "bo_facil",
    titulo: `Salvar o B.O. Fácil na agenda: ${CANAIS.bo_facil.contato}`,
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
      <p>
        Leve esta missão para casa: 15 minutos com a sua família para fechar as portas que os golpistas mais usam no
        Piauí. Você explica, eles fazem no celular deles.
      </p>

      <section className="cartao missao__palavra" aria-labelledby="missao-palavra">
        <h2 id="missao-palavra">1. Palavra-Segredo da família</h2>
        <p>Uma sugestão sorteada agora (pode trocar ou inventar outra):</p>
        <p className="missao__sugestao" aria-live="polite">
          {palavra}
        </p>
        <button type="button" className="botao botao--secundario" onClick={() => setPalavra(gerarPalavraSegredo())}>
          Sortear outra
        </button>
        <p className="missao__nota">
          Combine pessoalmente e não escreva a palavra em mensagem. O Veraz Jovem não guarda essa palavra.
        </p>
      </section>

      <section className="missao__checklist" aria-labelledby="missao-checkup">
        <h2 id="missao-checkup">2. Check-up da família</h2>
        <p>
          Marque o que vocês fizeram. Para cumprir a missão: a Palavra-Segredo e pelo menos mais {MINIMO - 1} itens.
        </p>
        <ul className="missao__itens">
          {ITENS.map((item) => (
            <li key={item.id} className={`cartao missao__item${feitos.has(item.id) ? " missao__item--feito" : ""}`}>
              <label className="missao__marcar">
                <input type="checkbox" checked={feitos.has(item.id)} onChange={() => alternar(item.id)} />
                <span>{item.titulo}</span>
              </label>
              <p>{item.como}</p>
              {item.fonte &&
                (item.fonte.link ? (
                  <a className="missao__fonte" href={item.fonte.link} target="_blank" rel="noopener noreferrer">
                    Fonte: {item.fonte.nome} ↗
                  </a>
                ) : (
                  <span className="missao__fonte">Onde achar: {item.fonte.nome}</span>
                ))}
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
          <p className="aviso-bloco aviso-bloco--ok" role="status">
            Missão cumprida! Sua família está mais preparada. Quando receberem uma mensagem estranha, a próxima etapa
            ajuda a checar.
          </p>
        ) : (
          <button
            type="button"
            className="botao botao--primario botao--largo"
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
