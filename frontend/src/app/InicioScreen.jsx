// Tela Inicial do Veraz Jovem — 3 verbos simples: Aprender, Checar Agora e Proteger & Crescer,
// com o botão "Continuar de onde parei" levando para a primeira etapa pendente.
import { ROTAS, hrefDaRota, proximaRotaPendente } from "./rotas";
import Icone from "./Icone";

function MascoteBoasVindas() {
  return (
    <svg className="inicio-hero__robo" viewBox="0 0 240 160" width="230" height="154" aria-hidden="true">
      <defs>
        <linearGradient id="escudoHeroGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#6c52f5" />
          <stop offset="100%" stopColor="#4328c9" />
        </linearGradient>
      </defs>
      <ellipse cx="140" cy="92" rx="90" ry="56" fill="#e6e5fb" />
      {/* Escudo roxo à direita */}
      <path d="M188 30l-34 12v24c0 22 14.5 40 34 48 19.5-8 34-26 34-48V42l-34-12Z" fill="url(#escudoHeroGrad)" />
      <path d="m174 71 10 10 20-21" fill="none" stroke="#ffffff" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      {/* Brilhos amarelos */}
      <path d="M40 38l8 6M34 54h10M42 70l7-5" stroke="#f7c948" strokeWidth="4.5" strokeLinecap="round" />
      {/* Robô simpático */}
      <line x1="106" y1="18" x2="106" y2="36" stroke="#2c63f0" strokeWidth="4.5" strokeLinecap="round" />
      <circle cx="106" cy="16" r="6" fill="#2c63f0" />
      <rect x="64" y="36" width="84" height="66" rx="24" fill="#ffffff" stroke="#c5d0f2" strokeWidth="3" />
      <rect x="76" y="48" width="60" height="38" rx="14" fill="#131c44" />
      <path d="M89 69c2-6 10-6 12 0M111 69c2-6 10-6 12 0" fill="none" stroke="#45e3ff" strokeWidth="4" strokeLinecap="round" />
      <path d="M100 78q6 5 12 0" fill="none" stroke="#45e3ff" strokeWidth="3" strokeLinecap="round" />
      <rect x="74" y="106" width="64" height="38" rx="18" fill="#ffffff" stroke="#c5d0f2" strokeWidth="3" />
      <circle cx="106" cy="124" r="7" fill="#4632d6" />
      <circle cx="54" cy="96" r="11" fill="#ffffff" stroke="#c5d0f2" strokeWidth="3" />
    </svg>
  );
}

function IlustracaoLivros() {
  return (
    <svg className="inicio-card__ilustra" viewBox="0 0 92 78" width="84" height="70" aria-hidden="true">
      <path d="M46 10l-3-8M62 14l5-6M28 16l-5-6" stroke="#f7c948" strokeWidth="3.5" strokeLinecap="round" />
      <rect x="14" y="44" width="64" height="22" rx="6" fill="#f7b731" stroke="#d99514" strokeWidth="2" />
      <rect x="20" y="49" width="52" height="5" rx="2.5" fill="#fff3c4" />
      <rect x="18" y="24" width="62" height="22" rx="6" fill="#2b74f5" stroke="#1b56c4" strokeWidth="2" />
      <rect x="24" y="29" width="48" height="5" rx="2.5" fill="#d7e6ff" />
    </svg>
  );
}

function IlustracaoNotebook() {
  return (
    <svg className="inicio-card__ilustra" viewBox="0 0 96 78" width="88" height="72" aria-hidden="true">
      <path d="M68 12l5-6M78 22l7-2M56 10l-2-7" stroke="#f7c948" strokeWidth="3.5" strokeLinecap="round" />
      <rect x="16" y="18" width="62" height="42" rx="8" fill="#1d2754" />
      <rect x="21" y="23" width="52" height="32" rx="4" fill="#2e74ff" />
      <polygon points="41,32 41,46 53,39" fill="#ffffff" />
      <rect x="8" y="60" width="78" height="8" rx="4" fill="#c7d3f2" />
    </svg>
  );
}

export default function InicioScreen({ pseudonimo, etapasFeitas = [] }) {
  const continuar = proximaRotaPendente(etapasFeitas);
  const comecou = etapasFeitas.length > 0;
  const feitas = ROTAS.filter((r) => r.etapa && etapasFeitas.includes(r.etapa)).length;
  const totalEtapas = ROTAS.filter((r) => r.etapa).length;

  return (
    <div className="inicio">
      <section className="inicio-hero">
        <div>
          <h2 className="inicio-hero__titulo">Olá, {pseudonimo}!</h2>
          <p className="inicio-hero__sub">
            <span className="inicio-hero__destaque">Aprenda,</span> cheque e se proteja no mundo digital.
          </p>
          <div className="inicio-continuar">
            <a className="botao botao--roxo inicio-continuar__botao" href={hrefDaRota(continuar.id)}>
              <span className="titulo-com-icone">
                {comecou ? "Continuar de onde parei" : "Começar agora"} <Icone nome="ArrowRight" tamanho={20} />
              </span>
              <span className="inicio-continuar__destino"><Icone nome={continuar.icone} tamanho={14} /> {continuar.titulo}</span>
            </a>
            <span className="inicio-continuar__progresso">
              <Icone nome="Trophy" tamanho={16} /> {feitas} de {totalEtapas} etapas para o Selo
            </span>
          </div>
        </div>
        <MascoteBoasVindas />
      </section>

      <div className="inicio-cards inicio-cards--tres">
        {/* 1 — Aprender */}
        <article className="inicio-card inicio-card--trilha">
          <div className="inicio-card__topo">
            <span className="inicio-card__icone inicio-card__icone--roxo" aria-hidden="true"><Icone nome="GraduationCap" tamanho={30} /></span>
            <h3 className="inicio-card__titulo">Aprender</h3>
            <IlustracaoLivros />
          </div>
          <p className="inicio-card__desc">
            Trilha Guiada em 4 passos rápidos: como a IA funciona, Mito ou Verdade e o simulador “Você cairia?”.
          </p>
          <div className="inicio-card__acoes">
            <a className="botao botao--roxo inicio-card__cta" href={hrefDaRota("trilha")}>
              → Abrir a Trilha
            </a>
          </div>
        </article>

        {/* 2 — Checar Agora */}
        <article className="inicio-card inicio-card--ferramentas">
          <div className="inicio-card__topo">
            <span className="inicio-card__icone inicio-card__icone--verde" aria-hidden="true"><Icone nome="ScanSearch" tamanho={30} /></span>
            <h3 className="inicio-card__titulo">Checar Agora</h3>
            <IlustracaoNotebook />
          </div>
          <p className="inicio-card__desc">
            Mande a print de um e-mail, WhatsApp ou vaga para o Detetive IA. Vídeo ou áudio estranho? Use o Laboratório.
          </p>
          <div className="inicio-card__acoes inicio-card__acoes--duplo">
            <a className="botao botao--roxo" href={hrefDaRota("checar")}>
              <Icone nome="ScanSearch" /> Detetive IA
            </a>
            <a className="botao botao--roxo" href={hrefDaRota("lab")}>
              <Icone nome="FlaskConical" /> Laboratório
            </a>
          </div>
        </article>

        {/* 3 — Proteger & Crescer */}
        <article className="inicio-card inicio-card--proteger">
          <div className="inicio-card__topo">
            <span className="inicio-card__icone inicio-card__icone--azul" aria-hidden="true"><Icone nome="Shield" tamanho={30} /></span>
            <h3 className="inicio-card__titulo">Proteger &amp; Crescer</h3>
          </div>
          <p className="inicio-card__desc">
            Palavra-Segredo e Círculo de Confiança com a família. Depois, o Selo Guardião, mentoria e oportunidades em IA.
          </p>
          <div className="inicio-card__acoes inicio-card__acoes--duplo">
            <a className="botao botao--roxo" href={hrefDaRota("missao")}>
              <Icone nome="Users" /> Missão Família
            </a>
            <a className="botao botao--roxo" href={hrefDaRota("guardiao")}>
              <Icone nome="Award" /> Selo Guardião
            </a>
          </div>
        </article>
      </div>
    </div>
  );
}
