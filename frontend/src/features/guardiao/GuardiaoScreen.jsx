// Tela "Selo Guardião": sidebar esquerda + banner roxo-azul + card de selo com próximo nível + painel de oportunidades.
import { useId, useMemo, useState } from "react";
import { ETAPAS, seloLiberado } from "../../app/progresso";
import { hrefDaRota } from "../../app/rotas";
import { MUNICIPIOS } from "../../app/municipios";
import oportunidadesJson from "../../data/oportunidades.json";
import {
  IconeCadeado,
  IconeChapeu,
  IconeDownload,
  IconeEscudo,
  IconeGrafico,
  IconePin,
  IconeTrofeu,
} from "../../app/Icones";
import { gerarSelo, seloEmTexto, ROTULO_SEM_ASSINATURA } from "./selo";
import SalaMentoria from "./SalaMentoria";
import Oportunidades from "./Oportunidades";
import "./guardiao.css";

const NOME_TIPO = { graduacao: "Graduação", olimpiada: "Olimpíada", curso: "Curso", cursos: "Curso" };

function IconeEstrela({ size = 18 }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="icone-svg"
      aria-hidden="true"
    >
      <polygon points="12 2 15.1 8.3 22 9.3 17 14.1 18.2 21 12 17.7 5.8 21 7 14.1 2 9.3 8.9 8.3 12 2" />
    </svg>
  );
}

function TrofeuBannerSvg() {
  return (
    <svg className="guardiao-banner__trofeu" viewBox="0 0 110 100" width="96" height="86" aria-hidden="true">
      <defs>
        <linearGradient id="escudoBanner" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#8671ff" />
          <stop offset="100%" stopColor="#4328c9" />
        </linearGradient>
        <linearGradient id="ouroBanner" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#ffe055" />
          <stop offset="100%" stopColor="#f39c12" />
        </linearGradient>
      </defs>
      {/* Brilhos à esquerda */}
      <path d="M12 26l9 5M9 44h10M14 60l8-4" stroke="#ffd84d" strokeWidth="4" strokeLinecap="round" />
      {/* Escudo roxo atrás */}
      <path d="M62 8 24 21v26c0 24 16 42 38 50 22-8 38-26 38-50V21L62 8Z" fill="url(#escudoBanner)" stroke="#a898ff" strokeWidth="3" />
      {/* Alças da taça */}
      <path d="M40 34h-8c0 12 5 18 12 18" fill="none" stroke="url(#ouroBanner)" strokeWidth="5.5" strokeLinecap="round" />
      <path d="M84 34h8c0 12-5 18-12 18" fill="none" stroke="url(#ouroBanner)" strokeWidth="5.5" strokeLinecap="round" />
      {/* Corpo da taça */}
      <path d="M40 24h44v19c0 13-10 23-22 23s-22-10-22-23V24Z" fill="url(#ouroBanner)" />
      {/* Estrela central */}
      <polygon points="62,33 65,40 72,41 67,46 68,53 62,49 56,53 57,46 52,41 59,40" fill="#e58e0b" />
      {/* Base da taça */}
      <rect x="57" y="65" width="10" height="10" rx="2" fill="#e58e0b" />
      <rect x="46" y="74" width="32" height="9" rx="4.5" fill="url(#ouroBanner)" />
    </svg>
  );
}

function EscudoPrincipalSvg() {
  return (
    <svg className="selo-v2__escudo" viewBox="0 0 180 176" width="166" height="162" aria-hidden="true">
      <defs>
        <linearGradient id="escudoAzul3d" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#35a0ff" />
          <stop offset="55%" stopColor="#1e6ef5" />
          <stop offset="100%" stopColor="#1847c7" />
        </linearGradient>
        <linearGradient id="bordaEscudo3d" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#d7e1ff" />
        </linearGradient>
      </defs>
      {/* Louros suaves ao redor */}
      <g fill="#d5cdfc" opacity="0.9">
        <ellipse cx="32" cy="110" rx="14" ry="7" transform="rotate(-35 32 110)" />
        <ellipse cx="26" cy="92" rx="13" ry="6.5" transform="rotate(-15 26 92)" />
        <ellipse cx="44" cy="128" rx="15" ry="7" transform="rotate(-55 44 128)" />
        <ellipse cx="148" cy="110" rx="14" ry="7" transform="rotate(35 148 110)" />
        <ellipse cx="154" cy="92" rx="13" ry="6.5" transform="rotate(15 154 92)" />
        <ellipse cx="136" cy="128" rx="15" ry="7" transform="rotate(55 136 128)" />
      </g>
      {/* Borda clara externa do escudo */}
      <path d="M90 14 34 36v42c0 38 24 68 56 82 32-14 56-44 56-82V36L90 14Z" fill="url(#bordaEscudo3d)" />
      {/* Interior azul vibrante */}
      <path d="M90 24 44 42v36c0 32 19 56 46 68 27-12 46-36 46-68V42L90 24Z" fill="url(#escudoAzul3d)" />
      {/* Check branco grosso */}
      <path d="m68 85 15 15 30-32" fill="none" stroke="#ffffff" strokeWidth="13" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function MedalhaProximoNivelSvg() {
  return (
    <svg viewBox="0 0 96 104" width="84" height="90" aria-hidden="true">
      <defs>
        <linearGradient id="prataHex" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#e8edf7" />
          <stop offset="100%" stopColor="#c4ccde" />
        </linearGradient>
      </defs>
      <polygon
        points="48,6 86,28 86,76 48,98 10,76 10,28"
        fill="url(#prataHex)"
        stroke="#ffffff"
        strokeWidth="4"
        strokeLinejoin="round"
      />
      <polygon
        points="48,17 76,33 76,71 48,87 20,71 20,33"
        fill="#cfd6e6"
      />
      <polygon
        points="48,33 53,45 66,46 56,55 59,68 48,61 37,68 40,55 30,46 43,45"
        fill="#ffffff"
      />
    </svg>
  );
}

function MascoteMiniRobo() {
  return (
    <svg className="guardiao-rail__robo" viewBox="0 0 64 64" width="46" height="46" aria-hidden="true">
      <path d="M48 10l6-4M52 18h6" stroke="#f7c948" strokeWidth="3" strokeLinecap="round" />
      <line x1="32" y1="8" x2="32" y2="16" stroke="#2c63f0" strokeWidth="3" strokeLinecap="round" />
      <circle cx="32" cy="7" r="3" fill="#2c63f0" />
      <rect x="12" y="16" width="40" height="32" rx="12" fill="#ffffff" stroke="#c5d0f2" strokeWidth="2.5" />
      <rect x="18" y="22" width="28" height="20" rx="8" fill="#131c44" />
      <path d="M24 32c1-3 5-3 6 0M34 32c1-3 5-3 6 0" fill="none" stroke="#45e3ff" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M28 37q4 3 8 0" fill="none" stroke="#45e3ff" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function ComoConseguir({ progresso }) {
  return (
    <section className="guardiao-card" aria-labelledby="como-conseguir">
      <div className="guardiao-card__topo">
        <span className="guardiao-card__badge-ico" aria-hidden="true">
          <IconeEscudo size={18} />
        </span>
        <h3 id="como-conseguir">Como desbloquear seu Selo Guardião</h3>
      </div>
      <p style={{ margin: 0, color: "var(--cor-texto-suave)", fontSize: "0.94rem" }}>
        Conclua as 2 etapas da trilha (Aprender e Proteger) para desbloquear o seu selo, a sala de mentoria em grupo e as oportunidades gratuitas em IA.
      </p>
      <ol className="lista-etapas">
        {ETAPAS.map((e) => {
          const feita = progresso.etapas.includes(e.id);
          return (
            <li key={e.id} className={feita ? "lista-etapas__feita" : undefined}>
              <span aria-hidden="true">{feita ? "✓" : "○"}</span>{" "}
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

function PainelSeloPrincipal({ progresso, municipio, onMunicipio, onNovoPseudonimo, onVerOportunidades }) {
  const idMunicipio = useId();
  const selo = useMemo(() => gerarSelo({ progresso, municipio }), [progresso, municipio]);
  const feitas = ETAPAS.filter((e) => progresso.etapas.includes(e.id)).length;
  const pct = Math.min(100, Math.round((feitas / Math.max(1, ETAPAS.length)) * 100));
  const destaques = oportunidadesJson.slice(0, 3);

  const baixar = () => {
    if (!selo) return;
    const blob = new Blob([seloEmTexto(selo)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "selo-guardiao-veraz-jovem.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="guardiao-dashboard">
      {/* Cartão grande à esquerda: Seu Selo Guardião + Próximo nível + Progresso */}
      <section className="guardiao-card selo-v2" aria-labelledby="titulo-selo">
        <div className="guardiao-card__topo">
          <span className="guardiao-card__badge-ico" aria-hidden="true">
            <IconeEscudo size={18} />
          </span>
          <h3 id="titulo-selo">Seu Selo Guardião</h3>
        </div>

        <div className="selo-v2__corpo">
          <div className="selo-v2__principal">
            <EscudoPrincipalSvg />

            <div className="selo-v2__info">
              <label className="selo-v2__municipio-pill" htmlFor={idMunicipio}>
                <IconePin size={14} />
                <span>Seu município:</span>
                <select
                  id={idMunicipio}
                  value={municipio}
                  onChange={(e) => onMunicipio(e.target.value)}
                >
                  <option value="">Piauí (escolher…)</option>
                  {MUNICIPIOS.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </label>

              <h4 className="selo-v2__titulo">Selo Guardião</h4>

              <span className="selo-v2__caminho-pill">
                Você está no caminho certo! · {progresso.pseudonimo}
              </span>
            </div>
          </div>

          <div className="selo-v2__divisor" aria-hidden="true" />

          <div className="selo-v2__proximo">
            <span className="selo-v2__proximo-label">Próximo nível</span>
            <MedalhaProximoNivelSvg />
            <strong className="selo-v2__proximo-nome">Guardião Avançado</strong>
            <span className="selo-v2__proximo-lock" aria-label="Bloqueado">
              <IconeCadeado size={15} />
            </span>
          </div>
        </div>

        {/* Barra de progresso na base do cartão */}
        <div className="selo-v2__progresso">
          <div className="selo-v2__progresso-topo">
            <span>Progresso da jornada</span>
            <strong>{pct}%</strong>
          </div>
          <div className="selo-v2__trilho" aria-hidden="true">
            <span style={{ width: `${pct}%` }} />
          </div>
        </div>

        {/* Ações reais do selo (baixar JSON, trocar pseudônimo, aviso de privacidade) */}
        <div className="selo-v2__rodape">
          <div className="selo__acoes">
            {selo ? (
              <button type="button" className="botao botao--roxo" onClick={baixar}>
                <IconeDownload size={15} /> Baixar meu selo (.json)
              </button>
            ) : (
              <span className="selo__nota">Escolha seu município acima para gerar e baixar o selo (.json).</span>
            )}
            <button type="button" className="botao botao--secundario" onClick={onNovoPseudonimo}>
              Trocar pseudônimo
            </button>
          </div>
          {selo && (
            <details className="selo-v2__json">
              <summary>Ver dados do selo ({ROTULO_SEM_ASSINATURA})</summary>
              <pre className="codigo">{seloEmTexto(selo)}</pre>
            </details>
          )}
          <p className="selo__nota">O município fica só nesta tela: não é salvo nem enviado.</p>
        </div>
      </section>

      {/* Cartão à direita: Oportunidades em destaque */}
      <aside className="guardiao-card op-v2" aria-labelledby="titulo-op-resumo">
        <div className="op-v2__topo">
          <div className="guardiao-card__topo">
            <span className="guardiao-card__badge-ico guardiao-card__badge-ico--estrela" aria-hidden="true">
              <IconeEstrela size={16} />
            </span>
            <h3 id="titulo-op-resumo">Oportunidades</h3>
          </div>
          <button type="button" className="op-v2__ver-todas" onClick={onVerOportunidades}>
            Ver todas →
          </button>
        </div>

        <ul className="op-v2__lista">
          {destaques.map((o) => {
            const tipoNome = NOME_TIPO[o.tipo] ?? o.tipo;
            const classeTipo =
              o.tipo === "olimpiada" ? "olimpiada" : o.tipo === "graduacao" ? "graduacao" : "curso";
            return (
              <li key={o.id}>
                <a
                  className="op-v2__item"
                  href={o.link}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <span className={`op-v2__item-ico op-v2__item-ico--${classeTipo}`} aria-hidden="true">
                    {o.tipo === "olimpiada" ? (
                      <IconeTrofeu size={22} />
                    ) : o.tipo === "graduacao" ? (
                      <IconeEscudo size={22} />
                    ) : (
                      <IconeChapeu size={22} />
                    )}
                  </span>
                  <span className="op-v2__item-corpo">
                    <span className={`op-v2__tag op-v2__tag--${classeTipo}`}>{tipoNome}</span>
                    <strong>{o.nome}</strong>
                    <small>{o.orgao}</small>
                  </span>
                  <span className="op-v2__seta" aria-hidden="true">›</span>
                </a>
              </li>
            );
          })}
        </ul>
      </aside>
    </div>
  );
}

export default function GuardiaoScreen({ progresso, municipio, onMunicipio, onNovoPseudonimo }) {
  const [aba, setAba] = useState("selo"); // selo | mentoria | oportunidades
  const liberado = seloLiberado(progresso);

  const trocarAba = (novaAba) => {
    setAba(novaAba);
    window.scrollTo?.({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="guardiao-layout">
      {/* Sidebar esquerda slim com respiro interno e alinhamento polido */}
      <aside className="guardiao-rail" aria-label="Navegação do Selo Guardião">
        <div className="guardiao-rail__itens" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={aba === "selo"}
            className={`guardiao-rail__btn${aba === "selo" ? " ativa" : ""}`}
            onClick={() => trocarAba("selo")}
          >
            <span className="guardiao-rail__ico" aria-hidden="true">
              <IconeTrofeu size={21} />
            </span>
            <span>Selo</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={aba === "mentoria"}
            className={`guardiao-rail__btn${aba === "mentoria" ? " ativa" : ""}`}
            onClick={() => trocarAba("mentoria")}
            disabled={!liberado}
          >
            <span className="guardiao-rail__ico" aria-hidden="true">
              <IconeGrafico size={21} />
            </span>
            <span>Mentoria</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={aba === "oportunidades"}
            className={`guardiao-rail__btn${aba === "oportunidades" ? " ativa" : ""}`}
            onClick={() => trocarAba("oportunidades")}
            disabled={!liberado}
          >
            <span className="guardiao-rail__ico" aria-hidden="true">
              <IconeEstrela size={21} />
            </span>
            <span>Oportunidades</span>
          </button>
        </div>

        <div className="guardiao-rail__mascote-box" aria-hidden="true">
          <MascoteMiniRobo />
        </div>
      </aside>

      {/* Conteúdo principal à direita da sidebar */}
      <div className="guardiao-main">
        {/* Banner roxo-azul full-width igual ao mockup */}
        <header className="guardiao-banner">
          <div className="guardiao-banner__conteudo">
            <TrofeuBannerSvg />
            <div>
              <h2>{liberado ? "Seu Selo Guardião" : "Falta pouco para o Selo Guardião"}</h2>
              <p>
                {liberado
                  ? "Aprenda, evolua e conquiste novas conquistas!"
                  : "Complete Aprender e Proteger para desbloquear seu selo, mentoria e oportunidades."}
              </p>
            </div>
          </div>
          <svg className="guardiao-banner__estrelas" viewBox="0 0 140 90" aria-hidden="true">
            <polygon points="96,12 103,30 122,32 108,45 112,64 96,54 80,64 84,45 70,32 89,30" fill="#ffffff" opacity="0.22" />
            <polygon points="44,44 48,54 58,55 50,62 52,72 44,67 36,72 38,62 30,55 40,54" fill="#ffffff" opacity="0.16" />
          </svg>
        </header>

        {!liberado ? (
          <>
            <ComoConseguir progresso={progresso} />
            <p className="aviso-bloco aviso-bloco--atencao">
              <strong>Sala de mentoria e oportunidades: bloqueadas.</strong>{" "}
              Elas abrem junto com o selo. Mentoria sempre em grupo, com professor, sem mensagem privada.
            </p>
          </>
        ) : aba === "selo" ? (
          <PainelSeloPrincipal
            progresso={progresso}
            municipio={municipio}
            onMunicipio={onMunicipio}
            onNovoPseudonimo={onNovoPseudonimo}
            onVerOportunidades={() => trocarAba("oportunidades")}
          />
        ) : aba === "mentoria" ? (
          <section className="guardiao-card" aria-labelledby="titulo-sala-foco">
            <div className="guardiao-card__topo">
              <span className="guardiao-card__badge-ico" aria-hidden="true">
                <IconeGrafico size={18} />
              </span>
              <h3 id="titulo-sala-foco">Sala de Mentoria em Grupo</h3>
            </div>
            <SalaMentoria pseudonimo={progresso.pseudonimo} />
          </section>
        ) : (
          <section className="guardiao-card" aria-labelledby="titulo-op-foco">
            <div className="guardiao-card__topo">
              <span className="guardiao-card__badge-ico guardiao-card__badge-ico--estrela" aria-hidden="true">
                <IconeEstrela size={16} />
              </span>
              <h3 id="titulo-op-foco">Oportunidades Gratuitas em IA</h3>
            </div>
            <Oportunidades />
          </section>
        )}
      </div>
    </div>
  );
}
