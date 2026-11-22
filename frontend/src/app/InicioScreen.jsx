// Tela Inicial limpa do Veraz Jovem: Robô mascote + 2 cartões principais + Selo Guardião no painel.
import { useState } from "react";
import { ROTAS, hrefDaRota, proximaRotaPendente } from "./rotas";
import { IconeCadeado, IconeFrasco, IconeLupa, IconeMedalha } from "./Icones";

function MascoteRoboInicio() {
  return (
    <svg className="inicio-v2__mascote" viewBox="0 0 240 164" width="214" height="146" aria-hidden="true">
      <defs>
        <linearGradient id="escudoRoboGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#6c52f5" />
          <stop offset="100%" stopColor="#4328c9" />
        </linearGradient>
      </defs>
      <ellipse cx="128" cy="96" rx="92" ry="56" fill="#e6e5fb" />
      {/* Escudo roxo ao lado */}
      <path d="M188 30l-34 12v24c0 22 14.5 40 34 48 19.5-8 34-26 34-48V42l-34-12Z" fill="url(#escudoRoboGrad)" />
      <path d="m174 71 10 10 20-21" fill="none" stroke="#ffffff" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      {/* Brilhos amarelos */}
      <path d="M36 40l8 6M30 56h10M38 72l7-5" stroke="#f7c948" strokeWidth="4.5" strokeLinecap="round" />
      {/* Robô simpático */}
      <line x1="102" y1="18" x2="102" y2="36" stroke="#2c63f0" strokeWidth="4.5" strokeLinecap="round" />
      <circle cx="102" cy="16" r="6" fill="#2c63f0" />
      <rect x="60" y="36" width="84" height="66" rx="24" fill="#ffffff" stroke="#c5d0f2" strokeWidth="3" />
      <rect x="72" y="48" width="60" height="38" rx="14" fill="#131c44" />
      <path d="M85 69c2-6 10-6 12 0M107 69c2-6 10-6 12 0" fill="none" stroke="#45e3ff" strokeWidth="4" strokeLinecap="round" />
      <path d="M96 78q6 5 12 0" fill="none" stroke="#45e3ff" strokeWidth="3" strokeLinecap="round" />
      <rect x="70" y="106" width="64" height="38" rx="18" fill="#ffffff" stroke="#c5d0f2" strokeWidth="3" />
      <circle cx="102" cy="124" r="7" fill="#4632d6" />
      <circle cx="50" cy="96" r="11" fill="#ffffff" stroke="#c5d0f2" strokeWidth="3" />
    </svg>
  );
}

function IlustraAprender() {
  return (
    <svg className="inicio-v2__ilustra" viewBox="0 0 116 96" width="106" height="88" aria-hidden="true">
      <defs>
        <linearGradient id="livroAzul" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#3c8dff" />
          <stop offset="100%" stopColor="#1b56d6" />
        </linearGradient>
        <linearGradient id="livroAmarelo" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ffd147" />
          <stop offset="100%" stopColor="#f09a14" />
        </linearGradient>
      </defs>
      <rect x="16" y="64" width="84" height="22" rx="7" fill="url(#livroAmarelo)" />
      <rect x="24" y="70" width="66" height="6" rx="3" fill="#fff5cc" />
      <rect x="20" y="44" width="80" height="22" rx="7" fill="url(#livroAzul)" />
      <rect x="28" y="50" width="62" height="6" rx="3" fill="#dbeaff" />
      <polygon points="58,10 14,29 58,46 102,29" fill="#2c3568" />
      <path d="M32 37v12c0 6 12 11 26 11s26-5 26-11V37" fill="#1d244a" />
      <line x1="94" y1="31" x2="94" y2="54" stroke="#f7b731" strokeWidth="3.2" strokeLinecap="round" />
      <circle cx="94" cy="56" r="4.5" fill="#f7b731" />
    </svg>
  );
}

function IlustraFerramentas() {
  return (
    <svg className="inicio-v2__ilustra" viewBox="0 0 118 96" width="108" height="88" aria-hidden="true">
      <defs>
        <linearGradient id="caixaAzul" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#2f85ff" />
          <stop offset="100%" stopColor="#1352c4" />
        </linearGradient>
      </defs>
      <path d="M74 14l4-9M86 20l8-5M92 31l8 1" stroke="#f7b731" strokeWidth="3.8" strokeLinecap="round" />
      <rect x="16" y="54" width="86" height="32" rx="9" fill="url(#caixaAzul)" />
      <rect x="12" y="46" width="94" height="14" rx="5" fill="#4697ff" />
      <rect x="49" y="64" width="20" height="10" rx="4" fill="#9bc7ff" />
      <path d="M30 22l12 28" stroke="#c8d6ee" strokeWidth="9" strokeLinecap="round" />
      <circle cx="28" cy="21" r="10" fill="#d9e4f6" />
      <circle cx="25" cy="18" r="4.5" fill="#dff8ea" />
      <path d="M60 18l-20 8v15c0 14 8.5 25 20 30 11.5-5 20-16 20-30V26l-20-8Z" fill="#296ff5" stroke="#ffffff" strokeWidth="3" />
      <path d="m52 43 6 6 12-13" fill="none" stroke="#ffffff" strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="88" cy="40" r="12" fill="#e9f4ff" stroke="#2457c5" strokeWidth="4" />
      <line x1="97" y1="49" x2="106" y2="58" stroke="#2457c5" strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}

export default function InicioScreen({
  pseudonimo,
  etapasFeitas = [],
  seloDesbloqueado = false,
}) {
  const [ferramentasAbertas, setFerramentasAbertas] = useState(false);

  const continuar = proximaRotaPendente(etapasFeitas);
  const feitas = ROTAS.filter((r) => r.etapa && etapasFeitas.includes(r.etapa)).length;
  const totalEtapas = ROTAS.length;
  const destinoAprender =
    continuar.id === "missao" ? hrefDaRota("missao") : hrefDaRota("trilha");
  const rotuloAprender =
    feitas === 1 ? "Continuar:\nProteger" : feitas >= totalEtapas ? "Revisar a\nTrilha" : "Começar a\nAprender";

  return (
    <div className="inicio-v2">
      <svg className="inicio-v2__escudo-bg" viewBox="0 0 180 200" aria-hidden="true">
        <path d="M90 12 18 40v52c0 48 30 85 72 100 42-15 72-52 72-100V40L90 12Z" fill="#c9d7fa" opacity="0.34" />
        <path d="m62 100 20 20 38-40" fill="none" stroke="#ffffff" strokeWidth="14" strokeLinecap="round" strokeLinejoin="round" opacity="0.7" />
      </svg>

      {/* Hero centralizado com o Robô mascote */}
      <section className="inicio-v2__hero">
        <MascoteRoboInicio />
        <div className="inicio-v2__saudacao">
          <h2 className="inicio-v2__titulo">Olá, Guardião!</h2>
          <p className="inicio-v2__sub">
            Tudo certo por aqui.
            <span className="inicio-v2__sublinhado" aria-hidden="true" />
          </p>
          <span className="inicio-v2__id-pill">{pseudonimo}</span>
        </div>
      </section>

      {/* 2 cartões grandes horizontais lado a lado */}
      <div className="inicio-v2__cards">
        <a className="inicio-v2__card inicio-v2__card--aprender" href={destinoAprender}>
          <IlustraAprender />
          <span className="inicio-v2__divisor" aria-hidden="true" />
          <span className="inicio-v2__card-texto">
            {rotuloAprender.split("\n").map((linha, i) => (
              <span key={i}>{linha}</span>
            ))}
          </span>
          <span className="inicio-v2__seta inicio-v2__seta--roxo" aria-hidden="true">→</span>
        </a>

        <button
          type="button"
          className={`inicio-v2__card inicio-v2__card--ferramentas${ferramentasAbertas ? " ativa" : ""}`}
          aria-expanded={ferramentasAbertas}
          onClick={() => setFerramentasAbertas((v) => !v)}
        >
          <IlustraFerramentas />
          <span className="inicio-v2__divisor" aria-hidden="true" />
          <span className="inicio-v2__card-texto">
            <span>Acessar</span>
            <span>Ferramentas</span>
          </span>
          <span className="inicio-v2__seta inicio-v2__seta--verde" aria-hidden="true">
            {ferramentasAbertas ? "↓" : "→"}
          </span>
        </button>
      </div>

      {/* Gaveta das 2 ferramentas com ícones SVG */}
      {ferramentasAbertas && (
        <div className="inicio-v2__ferramentas-painel" role="region" aria-label="Ferramentas disponíveis">
          <a className="inicio-v2__ferramenta-btn" href={hrefDaRota("checar")}>
            <span className="inicio-v2__ferramenta-ico" aria-hidden="true">
              <IconeLupa size={22} />
            </span>
            <span>
              <strong>Detetive IA</strong>
              <small>Analise mensagens, prints de WhatsApp, e-mails e vagas suspeitas</small>
            </span>
            <span aria-hidden="true">→</span>
          </a>
          <a className="inicio-v2__ferramenta-btn" href={hrefDaRota("lab")}>
            <span className="inicio-v2__ferramenta-ico" aria-hidden="true">
              <IconeFrasco size={22} />
            </span>
            <span>
              <strong>Laboratório de IA</strong>
              <small>Teste deepfake offline, vídeo/voz IA e contexto na internet</small>
            </span>
            <span aria-hidden="true">→</span>
          </a>
        </div>
      )}

      {/* Selo Guardião no painel principal */}
      {seloDesbloqueado ? (
        <a className="inicio-v2__selo inicio-v2__selo--liberado" href={hrefDaRota("guardiao")}>
          <span className="inicio-v2__selo-ico" aria-hidden="true">
            <IconeMedalha size={28} />
          </span>
          <span className="inicio-v2__selo-texto">
            <strong>Selo Guardião desbloqueado!</strong>
            <small>Você concluiu Aprender e Proteger — acesse seu selo, mentoria e oportunidades em IA.</small>
          </span>
          <span className="botao botao--roxo">Abrir Selo →</span>
        </a>
      ) : (
        <div className="inicio-v2__selo inicio-v2__selo--bloqueado" role="status">
          <IconeCadeado size={16} />
          <span>
            <strong>Selo Guardião</strong> · Conclua <strong>Aprender</strong> e <strong>Proteger</strong> para desbloquear ({feitas} de {totalEtapas})
          </span>
        </div>
      )}
    </div>
  );
}
