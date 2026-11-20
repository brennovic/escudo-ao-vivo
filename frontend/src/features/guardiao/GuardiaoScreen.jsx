// Tela 4 — Guardião: selo (formato Open Badges 3.0, sem assinatura), sala de mentoria em grupo
// e oportunidades conferidas. O selo "desbloqueia" a sala e as oportunidades.
import { useId, useMemo } from "react";
import { ETAPAS, seloLiberado } from "../../app/progresso";
import { hrefDaRota } from "../../app/rotas";
import { MUNICIPIOS } from "../../app/municipios";
import { gerarSelo, seloEmTexto, ROTULO_SEM_ASSINATURA } from "./selo";
import SalaMentoria from "./SalaMentoria";
import Oportunidades from "./Oportunidades";
import "./guardiao.css";

const DATA_BR = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });

function ComoConseguir({ progresso }) {
  return (
    <section className="cartao" aria-labelledby="como-conseguir">
      <h2 id="como-conseguir">Como conseguir o selo Guardião</h2>
      <p>Faça as 3 etapas. Quando terminar, o selo sai e libera a sala de mentoria em grupo e as oportunidades.</p>
      <ol className="lista-etapas">
        {ETAPAS.map((e) => {
          const feita = progresso.etapas.includes(e.id);
          return (
            <li key={e.id} className={feita ? "lista-etapas__feita" : undefined}>
              <span aria-hidden="true">{feita ? "✓" : "○"}</span>{" "}
              {feita ? <>{e.titulo} <span className="visualmente-oculto">(concluída)</span></> : <a href={hrefDaRota(e.rota)}>{e.titulo}</a>}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function CartaoSelo({ progresso, municipio, onMunicipio, onNovoPseudonimo }) {
  const idMunicipio = useId();
  // O selo é recalculado quando muda pseudônimo/município; a data é a de hoje.
  const selo = useMemo(() => gerarSelo({ progresso, municipio }), [progresso, municipio]);

  const baixar = () => {
    const blob = new Blob([seloEmTexto(selo)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "selo-guardiao-veraz-jovem.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <section className="cartao selo" aria-labelledby="titulo-selo">
      <h2 id="titulo-selo">Seu selo Guardião</h2>
      <div className="campo">
        <label htmlFor={idMunicipio}>Seu município (escolha na lista)</label>
        <select id={idMunicipio} value={municipio} onChange={(e) => onMunicipio(e.target.value)}>
          <option value="">Escolha…</option>
          {MUNICIPIOS.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
      </div>
      <p className="selo__nota">O município fica só nesta tela: não é guardado no aparelho nem enviado.</p>

      {selo ? (
        <>
          <div className="selo__cartao">
            <svg className="selo__icone" viewBox="0 0 24 24" width="56" height="56" aria-hidden="true">
              <path d="M12 2 4 5v6c0 5 3.4 9.3 8 11 4.6-1.7 8-6 8-11V5l-8-3Z" fill="currentColor" />
              <path d="m8.5 11.5 2.5 2.5 4.5-5" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <div>
              <p className="selo__nome">{progresso.pseudonimo}</p>
              <p>{municipio} · {DATA_BR.format(new Date(selo.validFrom))}</p>
              <ul className="selo__conquistas">
                {ETAPAS.map((e) => <li key={e.id}>✓ {e.titulo}</li>)}
              </ul>
            </div>
          </div>
          <p className="selo-etiqueta">{ROTULO_SEM_ASSINATURA}</p>
          <details>
            <summary>Ver o JSON do selo</summary>
            <pre className="codigo">{seloEmTexto(selo)}</pre>
          </details>
          <div className="selo__acoes">
            <button type="button" className="botao botao--secundario" onClick={baixar}>Baixar o selo (.json)</button>
            <button type="button" className="botao botao--texto" onClick={onNovoPseudonimo}>Sortear outro pseudônimo</button>
          </div>
        </>
      ) : (
        <p className="aviso-bloco aviso-bloco--atencao">Escolha o município para ver o seu selo.</p>
      )}
    </section>
  );
}

export default function GuardiaoScreen({ progresso, municipio, onMunicipio, onNovoPseudonimo }) {
  if (!seloLiberado(progresso)) {
    return (
      <div className="guardiao">
        <ComoConseguir progresso={progresso} />
        <p className="aviso-bloco">
          <strong>Sala de mentoria e oportunidades: bloqueadas</strong>
          Elas abrem junto com o selo. A mentoria é sempre em grupo, com professor, e sem mensagem privada.
        </p>
      </div>
    );
  }

  return (
    <div className="guardiao">
      <CartaoSelo progresso={progresso} municipio={municipio} onMunicipio={onMunicipio} onNovoPseudonimo={onNovoPseudonimo} />

      <section className="guardiao__secao" aria-labelledby="titulo-sala">
        <h2 id="titulo-sala">Sala de mentoria em grupo</h2>
        <SalaMentoria pseudonimo={progresso.pseudonimo} />
      </section>

      <section className="guardiao__secao" aria-labelledby="titulo-oportunidades">
        <h2 id="titulo-oportunidades">Oportunidades conferidas</h2>
        <Oportunidades />
      </section>
    </div>
  );
}
