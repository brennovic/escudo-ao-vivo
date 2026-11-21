// Página "Seus dados" (Q4): em linguagem simples, o que o Veraz Jovem guarda, o que nunca pede
// e o que não sai do aparelho. Mostra o conteúdo REAL guardado, lido na hora.
import { useState } from "react";
import { lerDadosDoAparelho } from "./preferencias";
import { hrefDaRota } from "./rotas";

const NUNCA_PEDE = ["nome", "CPF ou RG", "telefone", "e-mail", "foto ou selfie", "endereço ou localização", "data de nascimento"];

const NAO_SAI = [
  ["Mensagem colada no checador", "É analisada no próprio navegador e some quando você sai da tela."],
  ["Palavra-Segredo da família", "Aparece só na tela para vocês combinarem pessoalmente. Não é guardada."],
  ["Município do selo", "Fica só na memória da tela do selo. Não é guardado nem enviado."],
  ["Mensagens da sala de mentoria", "No protótipo, ficam só na memória desta tela. Telefone, CPF, e-mail e convites para conversa privada são barrados antes de publicar."],
];

const SAI = [
  ["Laboratório de IA (na escola)", "Quadros dos vídeos autorizados da equipe vão para o servidor do próprio laboratório (127.0.0.1), não para a internet. Não usa câmera nem aceita upload."],
  ["Links de oportunidades", "Só abrem o site oficial quando você toca no link."],
];

export default function SeusDados({ onApagar }) {
  const [dados, setDados] = useState(() => lerDadosDoAparelho());

  return (
    <div className="seus-dados">
      <p>
        O Veraz Jovem foi feito para não precisar dos seus dados. Esta página mostra, sem juridiquês, o que fica no seu
        aparelho e como apagar.
      </p>

      <section className="cartao" aria-labelledby="sd-guardado">
        <h2 id="sd-guardado">O que está guardado neste aparelho agora</h2>
        {dados.length === 0 ? (
          <p>Nada. Este aparelho não tem nada do Veraz Jovem guardado.</p>
        ) : (
          <>
            <p>Só isto, lido agora do armazenamento do navegador:</p>
            <ul className="seus-dados__lista">
              {dados.map((d) => (
                <li key={d.chave}>
                  <code>{d.chave}</code>
                  <pre className="codigo">{d.valor}</pre>
                </li>
              ))}
            </ul>
            <p className="seus-dados__nota">
              O pseudônimo é sorteado pelo app (por exemplo, "Guardião Buriti 42") e as etapas são só os nomes das telas
              concluídas. As preferências de leitura guardam o tamanho da letra e o contraste.
            </p>
          </>
        )}
        <button
          type="button"
          className="botao botao--perigo"
          disabled={dados.length === 0}
          onClick={() => {
            if (onApagar?.()) setDados(lerDadosDoAparelho());
          }}
        >
          Apagar tudo deste aparelho
        </button>
      </section>

      <section className="cartao" aria-labelledby="sd-nunca">
        <h2 id="sd-nunca">O que o Veraz Jovem nunca pede</h2>
        <ul className="seus-dados__chips">
          {NUNCA_PEDE.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
        <p>Se alguém pedir algum desses dados em nome do Veraz Jovem, desconfie e confirme com o professor.</p>
      </section>

      <section className="cartao" aria-labelledby="sd-nao-sai">
        <h2 id="sd-nao-sai">O que não sai do aparelho</h2>
        <dl className="seus-dados__dl">
          {NAO_SAI.map(([t, d]) => (
            <div key={t}>
              <dt>{t}</dt>
              <dd>{d}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="cartao" aria-labelledby="sd-sai">
        <h2 id="sd-sai">O que sai, e para onde</h2>
        <dl className="seus-dados__dl">
          {SAI.map(([t, d]) => (
            <div key={t}>
              <dt>{t}</dt>
              <dd>{d}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="cartao" aria-labelledby="sd-por-que">
        <h2 id="sd-por-que">Por que fazemos assim</h2>
        <p>
          A jornada é para adolescentes. O ECA Digital (Lei 15.211/2025), em vigor desde 17/03/2026, proíbe usar o
          perfil de crianças e adolescentes para publicidade. A LGPD (art. 14) pede cuidado especial com dados de
          crianças e adolescentes. O jeito mais simples de cumprir é não coletar.
        </p>
        <p>
          <a href="https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2025/lei/L15211.htm" target="_blank" rel="noopener noreferrer">
            Ler o ECA Digital no Planalto ↗
          </a>
        </p>
      </section>

      <p>
        <a className="botao botao--secundario" href={hrefDaRota("trilha")}>← Voltar para a jornada</a>
      </p>
    </div>
  );
}
