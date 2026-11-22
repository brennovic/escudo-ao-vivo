// Shell Full-Width do Veraz Jovem: Tela Inicial (#/inicio), Laboratório dedicado (#/lab) e Jornada.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRota } from "./app/useRota";
import { ROTAS, ehDaJornada, hrefDaRota, infoDaRota, rotaVizinha } from "./app/rotas";
import {
  ETAPAS, apagarProgresso, carregarProgresso, concluirEtapa, etapaConcluida,
  gerarPseudonimo, progressoVazio, salvarProgresso, seloLiberado,
} from "./app/progresso";
import {
  NIVEIS_LETRA, PADRAO, aplicarPreferencias, apagarPreferencias, carregarPreferencias, salvarPreferencias,
} from "./app/preferencias";
import Externo from "./app/Externo";
import InicioScreen from "./app/InicioScreen";
import SeusDados from "./app/SeusDados";
import {
  IconeCasa,
  IconeChapeu,
  IconeEscudo,
  IconeFrasco,
  IconeLampada,
  IconeLixeira,
  IconeLupa,
  IconeMedalha,
  IconeRota,
  IconeTrofeu,
} from "./app/Icones";
import TrilhaScreen from "./features/trilha/TrilhaScreen";
import GuardiaoScreen from "./features/guardiao/GuardiaoScreen";

const NOME_LETRA = { normal: "normal", grande: "grande", maior: "maior" };

function ControlesLeitura({ prefs, onMudar }) {
  const nivel = NIVEIS_LETRA[prefs.letra];
  const proximo = NIVEIS_LETRA[(prefs.letra + 1) % NIVEIS_LETRA.length];
  return (
    <div className="leitura" role="group" aria-label="Preferências de leitura">
      <button
        type="button"
        className="leitura__botao"
        onClick={() => onMudar({ ...prefs, letra: (prefs.letra + 1) % NIVEIS_LETRA.length })}
        aria-label={`Tamanho da letra: ${NOME_LETRA[nivel]}. Tocar muda para ${NOME_LETRA[proximo]}.`}
      >
        <span aria-hidden="true">A<span className="leitura__mais">{"+".repeat(Math.max(1, prefs.letra))}</span></span>
      </button>
      <button
        type="button"
        className="leitura__botao leitura__botao--contraste"
        aria-pressed={prefs.contraste}
        onClick={() => onMudar({ ...prefs, contraste: !prefs.contraste })}
        aria-label="Alto contraste"
      >
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2" />
          <path d="M12 3a9 9 0 0 1 0 18Z" fill="currentColor" />
        </svg>
        <span className="leitura__texto-contraste">Alto Contraste</span>
      </button>
    </div>
  );
}

export default function App() {
  const rota = useRota();
  const [progresso, setProgresso] = useState(() => carregarProgresso());
  const [prefs, setPrefs] = useState(() => carregarPreferencias());
  const [municipio, setMunicipio] = useState("");
  const tituloRef = useRef(null);
  const primeiraRenderizacao = useRef(true);

  useEffect(() => {
    salvarProgresso(progresso);
  }, [progresso]);

  useEffect(() => {
    aplicarPreferencias(prefs);
    salvarPreferencias(prefs);
  }, [prefs]);

  const concluir = useCallback((etapa) => setProgresso((p) => concluirEtapa(p, etapa)), []);
  const aoConcluir = useMemo(
    () => Object.fromEntries(ETAPAS.map((e) => [e.id, () => concluir(e.id)])),
    [concluir],
  );

  const infoRota = infoDaRota(rota);
  const naJornada = ehDaJornada(rota);
  const anterior = rotaVizinha(rota, -1);
  const proxima = rotaVizinha(rota, +1);
  const feitas = progresso.etapas.length;

  useEffect(() => {
    document.title = `${infoRota.titulo} · Veraz Jovem`;
    if (primeiraRenderizacao.current) {
      primeiraRenderizacao.current = false;
      return;
    }
    window.scrollTo(0, 0);
    tituloRef.current?.focus();
  }, [rota, infoRota.titulo]);

  const apagar = () => {
    if (!window.confirm("Apagar tudo do Veraz Jovem neste aparelho? As etapas voltam a ficar pendentes.")) return false;
    apagarProgresso();
    apagarPreferencias();
    setProgresso(progressoVazio());
    setPrefs({ ...PADRAO });
    setMunicipio("");
    return true;
  };

  const liberado = seloLiberado(progresso);

  let tela;
  if (rota === "inicio") {
    tela = (
      <InicioScreen
        pseudonimo={progresso.pseudonimo}
        etapasFeitas={progresso.etapas}
        seloDesbloqueado={liberado}
      />
    );
  } else if (rota === "lab") {
    tela = (
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div className="lab-atalho-topo">
          <a className="botao botao--secundario" href={hrefDaRota("inicio")}>
            ← Voltar ao Início
          </a>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <a className="botao botao--secundario" href={hrefDaRota("checar")}>
              <IconeLupa size={16} /> Checar com o Detetive IA
            </a>
            <a className="botao botao--roxo" href={hrefDaRota("trilha")}>
              <IconeChapeu size={16} /> Aprender na Trilha
            </a>
          </div>
        </div>
        <Externo id="LabDetector" />
      </div>
    );
  } else if (rota === "trilha") {
    tela = <TrilhaScreen onConcluir={aoConcluir.trilha} concluida={etapaConcluida(progresso, "trilha")} />;
  } else if (rota === "missao") {
    tela = <Externo id="MissaoScreen" props={{ onConcluir: aoConcluir.missao_familia }} />;
  } else if (rota === "checar") {
    tela = (
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div className="lab-atalho-topo">
          <a className="botao botao--secundario" href={hrefDaRota("inicio")}>
            ← Voltar ao Início
          </a>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <a className="botao botao--secundario" href={hrefDaRota("lab")}>
              <IconeFrasco size={16} /> Laboratório de IA
            </a>
            <a className="botao botao--roxo" href={hrefDaRota("trilha")}>
              <IconeChapeu size={16} /> Aprender na Trilha
            </a>
          </div>
        </div>
        <Externo id="ChecadorScreen" props={{}} />
      </div>
    );
  } else if (rota === "seus-dados") {
    tela = <SeusDados onApagar={apagar} />;
  } else {
    tela = (
      <GuardiaoScreen
        progresso={progresso}
        municipio={municipio}
        onMunicipio={setMunicipio}
        onNovoPseudonimo={() => setProgresso((p) => ({ ...p, pseudonimo: gerarPseudonimo() }))}
      />
    );
  }

  const etapaDaRota = infoRota.etapa;
  const concluidaAgora = etapaDaRota && etapaConcluida(progresso, etapaDaRota);
  const mostrarH1Visivel = rota === "missao" || rota === "checar" || rota === "seus-dados";

  return (
    <div className="shell">
      <a className="pular" href="#conteudo" onClick={(e) => { e.preventDefault(); tituloRef.current?.focus(); }}>
        Pular para o conteúdo
      </a>

      {/* Faixa 1 — Marinho escuro */}
      <p className="faixa-prototipo" role="note">
        <IconeLampada size={14} /> Protótipo do Ideathon — mentores e salas são fictícios
      </p>

      {/* Faixa 2 — Topbar branca full-width */}
      <header className="topbar">
        <div className="topbar__esquerda">
          <a className="marca" href={hrefDaRota("inicio")} title="Voltar para a tela inicial">
            <svg viewBox="0 0 24 24" width="32" height="32" aria-hidden="true">
              <defs>
                <linearGradient id="vjGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#1e88ff" />
                  <stop offset="100%" stopColor="#5237e6" />
                </linearGradient>
              </defs>
              <path d="M12 2 4 5v6c0 5 3.4 9.3 8 11 4.6-1.7 8-6 8-11V5l-8-3Z" fill="url(#vjGrad)" />
              <path d="m8.5 11.5 2.5 2.5 4.5-5" fill="none" stroke="#fff" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span>Veraz <span className="marca__jovem">Jovem</span></span>
          </a>

          <span className="topbar__divisor" aria-hidden="true" />

          <span className="pseudonimo" title="Pseudônimo gerado pelo app. Não usamos seu nome.">
            <span className="pseudonimo__avatar" aria-hidden="true">
              <IconeEscudo size={15} />
            </span>
            {progresso.pseudonimo}
          </span>
        </div>

        <div className="topbar__direita">
          {rota !== "inicio" && (
            <a className="botao botao--texto" href={hrefDaRota("inicio")}>
              <IconeCasa size={16} /> Início
            </a>
          )}
          <ControlesLeitura prefs={prefs} onMudar={setPrefs} />
        </div>
      </header>

      {/* Faixa 3 — Stepper aparece nas etapas da jornada (tela inicial fica 100% limpa!) */}
      {naJornada && (
        <div className="stepper-barra">
          <nav className="jornada-wrap" aria-label="Etapas da jornada">
            <ol className="jornada">
              {ROTAS.map((r) => {
                const feita = r.etapa ? etapaConcluida(progresso, r.etapa) : seloLiberado(progresso);
                const atual = r.id === rota;
                return (
                  <li
                    key={r.id}
                    className={
                      feita
                        ? "jornada__item--feito"
                        : atual
                          ? "jornada__item--atual"
                          : undefined
                    }
                  >
                    <a
                      href={hrefDaRota(r.id)}
                      className={`jornada__passo${atual ? " jornada__passo--atual" : ""}${feita ? " jornada__passo--feito" : ""}`}
                      aria-current={atual ? "step" : undefined}
                    >
                      <span className="jornada__marcador" aria-hidden="true">{feita ? "✓" : r.numero}</span>
                      <span className="jornada__nome">
                        <IconeRota id={r.id} size={15} />
                        {r.curto}
                      </span>
                      {feita && <span className="visualmente-oculto"> (concluída)</span>}
                    </a>
                  </li>
                );
              })}
            </ol>
          </nav>

          <span className="trofeu-pill" title={feitas === ETAPAS.length ? "Jornada completa" : `${feitas} de ${ETAPAS.length} etapas`}>
            <IconeTrofeu size={15} /> {feitas} de {ETAPAS.length}
          </span>
          {feitas === ETAPAS.length && (
            <span className="visualmente-oculto">Jornada completa: o selo Guardião está liberado.</span>
          )}
        </div>
      )}

      {/* Área Principal 100% tela inteira */}
      <main id="conteudo" className="conteudo">
        <h1
          ref={tituloRef}
          tabIndex={-1}
          className={mostrarH1Visivel ? "conteudo__titulo conteudo__titulo-visivel" : "conteudo__titulo visualmente-oculto"}
        >
          {infoRota.titulo}
        </h1>

        {tela}

        {concluidaAgora && (
          <p className="aviso-bloco aviso-bloco--ok" role="status">
            ✓ Etapa concluída.{" "}
            {proxima
              ? `Siga para: ${proxima.titulo}.`
              : liberado
                ? "Selo Guardião desbloqueado! Acesse pelo botão abaixo ou no painel inicial."
                : ""}
          </p>
        )}
      </main>

      {naJornada && (
        <nav className="passos" aria-label="Navegar entre etapas">
          {anterior ? (
            <a className="botao botao--secundario" href={hrefDaRota(anterior.id)}>← {anterior.curto}</a>
          ) : (
            <a className="botao botao--secundario" href={hrefDaRota("inicio")}>← Início</a>
          )}
          {proxima ? (
            <a className="botao botao--primario" href={hrefDaRota(proxima.id)}>Próxima: {proxima.curto} →</a>
          ) : liberado ? (
            <a className="botao botao--roxo" href={hrefDaRota("guardiao")}>
              <IconeMedalha size={16} /> Acessar Selo Guardião →
            </a>
          ) : null}
        </nav>
      )}

      {/* Rodapé limpo full-width */}
      <footer className="rodape">
        <div className="rodape__esquerda">
          <IconeEscudo size={16} />
          <p>
            Sua privacidade importa. Saiba mais em:{" "}
            <a href={hrefDaRota("seus-dados")}>Veja o que fica guardado</a>
          </p>
        </div>
        <button
          type="button"
          className="botao botao--texto"
          onClick={() => { if (apagar()) window.location.hash = hrefDaRota("inicio"); }}
        >
          <IconeLixeira size={15} /> Apagar meu progresso
        </button>
      </footer>
    </div>
  );
}
