// Tela 4 — Guardião Full-Width (idêntico à Foto 3: Banner Hero + 3 abas + 3 colunas no PC).
import { useId, useMemo, useState } from "react";
import { ETAPAS, seloLiberado } from "../../app/progresso";
import { hrefDaRota } from "../../app/rotas";
import Icone from "../../app/Icone";
import { MUNICIPIOS } from "../../app/municipios";
import { gerarSelo, seloEmTexto, ROTULO_SEM_ASSINATURA } from "./selo";
import SalaMentoria from "./SalaMentoria";
import Oportunidades from "./Oportunidades";
import "./guardiao.css";

const DATA_BR = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });

function MascoteGuardiao() {
  return (
    <svg className="guardiao-hero__robo" viewBox="0 0 110 86" width="96" height="75" aria-hidden="true">
      <line x1="58" y1="6" x2="58" y2="18" stroke="#9ec5ff" strokeWidth="4" strokeLinecap="round" />
      <circle cx="58" cy="6" r="5" fill="#ffd447" />
      <rect x="24" y="18" width="68" height="54" rx="20" fill="#ffffff" />
      <rect x="34" y="28" width="48" height="32" rx="12" fill="#131c44" />
      <path d="M44 45c2-5 8-5 10 0M62 45c2-5 8-5 10 0" fill="none" stroke="#45e3ff" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M52 52q6 4 12 0" fill="none" stroke="#45e3ff" strokeWidth="2.8" strokeLinecap="round" />
      <circle cx="14" cy="48" r="8" fill="#ffffff" />
      <path d="M6 34l8 4M4 44h8" stroke="#ffd447" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

function ComoConseguir({ progresso }) {
  return (
    <section className="cartao" aria-labelledby="como-conseguir">
      <h2 id="como-conseguir">Como conseguir o selo Guardião</h2>
      <p style={{ color: "var(--cor-texto-suave)", fontSize: "0.94rem" }}>
        Conclua as 3 etapas da jornada para desbloquear o seu selo, a sala de mentoria em grupo e as oportunidades gratuitas em IA.
      </p>
      <ol className="lista-etapas">
        {ETAPAS.map((e) => {
          const feita = progresso.etapas.includes(e.id);
          return (
            <li key={e.id} className={feita ? "lista-etapas__feita" : undefined}>
              {feita ? <Icone nome="CircleCheck" tamanho={18} /> : <Icone nome="Circle" tamanho={18} />}{" "}
              {feita ? (
                <>
                  {e.titulo} <span className="visualmente-oculto">(concluída)</span>
                </>
              ) : (
                <a href={hrefDaRota(e.rota)}>{e.titulo} →</a>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function CartaoSelo({ progresso, municipio, onMunicipio, onNovoPseudonimo }) {
  const idMunicipio = useId();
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
    <section className="guardiao__secao selo" aria-labelledby="titulo-selo">
      <div className="guardiao__secao-topo">
        <h2 id="titulo-selo">Seu selo Guardião</h2>
      </div>

      <div className="campo" style={{ marginTop: 0 }}>
        <label htmlFor={idMunicipio}>Seu município (Piauí)</label>
        <select id={idMunicipio} value={municipio} onChange={(e) => onMunicipio(e.target.value)}>
          <option value="">Escolha na lista…</option>
          {MUNICIPIOS.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
      </div>
      <p className="selo__nota">Fica só nesta tela: não é salvo nem enviado.</p>

      {selo ? (
        <>
          <div className="selo__cartao">
            <svg className="selo__icone" viewBox="0 0 24 24" width="48" height="48" aria-hidden="true">
              <path d="M12 2 4 5v6c0 5 3.4 9.3 8 11 4.6-1.7 8-6 8-11V5l-8-3Z" fill="currentColor" />
              <path d="m8.5 11.5 2.5 2.5 4.5-5" fill="none" stroke="#141c38" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <div>
              <p className="selo__nome">{progresso.pseudonimo}</p>
              <p style={{ opacity: 0.92, fontSize: "0.86rem" }}>
                {municipio} · {DATA_BR.format(new Date(selo.validFrom))}
              </p>
              <ul className="selo__conquistas">
                {ETAPAS.map((e) => <li key={e.id}><Icone nome="Check" tamanho={16} traco={3} /> {e.titulo}</li>)}
              </ul>
            </div>
          </div>
          <p className="selo-etiqueta">{ROTULO_SEM_ASSINATURA}</p>
          <details>
            <summary>Ver o JSON do selo</summary>
            <pre className="codigo">{seloEmTexto(selo)}</pre>
          </details>
          <div className="selo__acoes">
            <button type="button" className="botao botao--secundario botao--largo" onClick={baixar}>
              <Icone nome="Download" tamanho={17} /> Baixar meu selo (.json)
            </button>
            <button type="button" className="botao botao--texto" onClick={onNovoPseudonimo}>
              Sortear outro pseudônimo
            </button>
          </div>
        </>
      ) : (
        <p className="aviso-bloco aviso-bloco--atencao">Escolha o município para ver o seu selo.</p>
      )}
    </section>
  );
}

export default function GuardiaoScreen({ progresso, municipio, onMunicipio, onNovoPseudonimo }) {
  const [aba, setAba] = useState("todos"); // todos (3 colunas igual Foto 3) | selo | sala | oportunidades

  if (!seloLiberado(progresso)) {
    return (
      <div className="guardiao">
        <div className="guardiao-hero">
          <div className="guardiao-hero__esq">
            <span className="guardiao__ico-grande" aria-hidden="true"><Icone nome="ShieldCheck" tamanho={40} /></span>
            <div>
              <h2>Falta pouco para o Guardião!</h2>
              <p>Complete as 3 etapas para conquistar seu selo, entrar na mentoria em grupo e ver oportunidades em IA.</p>
            </div>
          </div>
          <MascoteGuardiao />
        </div>
        <ComoConseguir progresso={progresso} />
        <p className="aviso-bloco aviso-bloco--atencao">
          <strong>Sala de mentoria e oportunidades: bloqueadas</strong>
          Elas abrem junto com o selo. Mentoria sempre em grupo, com professor, sem mensagem privada.
        </p>
      </div>
    );
  }

  return (
    <div className="guardiao">
      {/* Banner Hero full-width igual à Foto 3 */}
      <div className="guardiao-hero">
        <div className="guardiao-hero__esq">
          <span className="guardiao__ico-grande" aria-hidden="true"><Icone nome="Trophy" tamanho={42} /></span>
          <div>
            <h2>Você chegou ao Guardião!</h2>
            <p>Conquiste seu selo, acesse a mentoria segura em grupo e explore oportunidades gratuitas.</p>
          </div>
        </div>
        <MascoteGuardiao />
      </div>

      {/* 3 abas grandes full-width (clicar foca 1 em tela cheia; clicar novamente volta às 3 colunas!) */}
      <div className="guardiao-abas" role="tablist" aria-label="Áreas do Guardião">
        <button
          type="button"
          role="tab"
          aria-selected={aba === "todos" || aba === "selo"}
          className={`guardiao-aba${aba === "todos" || aba === "selo" ? " ativa" : ""}`}
          onClick={() => setAba(aba === "selo" ? "todos" : "selo")}
        >
          <Icone nome="ShieldCheck" tamanho={17} /> Meu Selo
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={aba === "sala"}
          className={`guardiao-aba${aba === "sala" ? " ativa" : ""}`}
          onClick={() => setAba(aba === "sala" ? "todos" : "sala")}
        >
          <Icone nome="Users" tamanho={17} /> Sala de Mentoria
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={aba === "oportunidades"}
          className={`guardiao-aba${aba === "oportunidades" ? " ativa" : ""}`}
          onClick={() => setAba(aba === "oportunidades" ? "todos" : "oportunidades")}
        >
          <Icone nome="Briefcase" tamanho={17} /> Oportunidades
        </button>
      </div>

      <div className={`guardiao-colunas${aba !== "todos" ? " guardiao-colunas--foco" : ""}`}>
        <div className={aba !== "todos" && aba !== "selo" ? "guardiao__secao--oculta" : undefined}>
          <CartaoSelo
            progresso={progresso}
            municipio={municipio}
            onMunicipio={onMunicipio}
            onNovoPseudonimo={onNovoPseudonimo}
          />
        </div>

        <section
          className={`guardiao__secao${aba !== "todos" && aba !== "sala" ? " guardiao__secao--oculta" : ""}`}
          aria-labelledby="titulo-sala"
        >
          <div className="guardiao__secao-topo">
            <h2 id="titulo-sala">Sala de mentoria em grupo</h2>
          </div>
          <SalaMentoria pseudonimo={progresso.pseudonimo} />
        </section>

        <section
          className={`guardiao__secao${aba !== "todos" && aba !== "oportunidades" ? " guardiao__secao--oculta" : ""}`}
          aria-labelledby="titulo-oportunidades"
        >
          <div className="guardiao__secao-topo">
            <h2 id="titulo-oportunidades">Oportunidades conferidas</h2>
            <span className="selo-etiqueta" style={{ background: "#e7f8ef", color: "#167a45" }}>
              Gratuito
            </span>
          </div>
          <Oportunidades />
        </section>
      </div>
    </div>
  );
}
