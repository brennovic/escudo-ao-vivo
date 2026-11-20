// Shell do Veraz Jovem: rotas por hash, progresso da jornada e faixa de protótipo.
// O monitor ao vivo antigo está em src/legacy/LiveMonitorApp.jsx (não roteado, D-25).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRota } from "./app/useRota";
import { ROTAS, hrefDaRota, rotaVizinha } from "./app/rotas";
import {
  ETAPAS, apagarProgresso, carregarProgresso, concluirEtapa, etapaConcluida,
  gerarPseudonimo, progressoVazio, salvarProgresso, seloLiberado,
} from "./app/progresso";
import Externo from "./app/Externo";
import TrilhaScreen from "./features/trilha/TrilhaScreen";
import GuardiaoScreen from "./features/guardiao/GuardiaoScreen";

export default function App() {
  const rota = useRota();
  const [progresso, setProgresso] = useState(() => carregarProgresso());
  // Município só na memória (não vai para o localStorage).
  const [municipio, setMunicipio] = useState("");
  const tituloRef = useRef(null);
  const primeiraRenderizacao = useRef(true);

  useEffect(() => {
    salvarProgresso(progresso);
  }, [progresso]);

  const concluir = useCallback((etapa) => setProgresso((p) => concluirEtapa(p, etapa)), []);
  const aoConcluir = useMemo(
    () => Object.fromEntries(ETAPAS.map((e) => [e.id, () => concluir(e.id)])),
    [concluir],
  );

  const infoRota = ROTAS.find((r) => r.id === rota);
  const anterior = rotaVizinha(rota, -1);
  const proxima = rotaVizinha(rota, +1);
  const feitas = progresso.etapas.length;

  // Troca de tela: volta ao topo e leva o foco ao título (leitor de tela anuncia a etapa).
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
    if (!window.confirm("Apagar o progresso deste aparelho? As etapas voltam a ficar pendentes.")) return;
    apagarProgresso();
    setProgresso(progressoVazio());
    setMunicipio("");
    window.location.hash = hrefDaRota("trilha");
  };

  let tela;
  if (rota === "trilha") {
    tela = <TrilhaScreen onConcluir={aoConcluir.trilha} concluida={etapaConcluida(progresso, "trilha")} />;
  } else if (rota === "missao") {
    tela = <Externo id="MissaoScreen" props={{ onConcluir: aoConcluir.missao_familia }} />;
  } else if (rota === "checar") {
    tela = <Externo id="ChecadorScreen" props={{ onConcluir: aoConcluir.checador }} />;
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

  return (
    <div className="shell">
      <a className="pular" href="#conteudo" onClick={(e) => { e.preventDefault(); tituloRef.current?.focus(); }}>
        Pular para o conteúdo
      </a>
      <p className="faixa-prototipo" role="note">
        Protótipo do Ideathon — mentores e salas são fictícios
      </p>

      <header className="topo">
        <div className="topo__linha">
          <a className="marca" href={hrefDaRota("trilha")}>
            <svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true">
              <path d="M12 2 4 5v6c0 5 3.4 9.3 8 11 4.6-1.7 8-6 8-11V5l-8-3Z" fill="currentColor" />
              <path d="m8.5 11.5 2.5 2.5 4.5-5" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span>Veraz Jovem</span>
          </a>
          <span className="pseudonimo" title="Pseudônimo gerado pelo app. Não usamos seu nome.">
            {progresso.pseudonimo}
          </span>
        </div>

        <nav aria-label="Etapas da jornada">
          <ol className="jornada">
            {ROTAS.map((r) => {
              const feita = r.etapa ? etapaConcluida(progresso, r.etapa) : seloLiberado(progresso);
              const atual = r.id === rota;
              return (
                <li key={r.id}>
                  <a
                    href={hrefDaRota(r.id)}
                    className={`jornada__passo${atual ? " jornada__passo--atual" : ""}${feita ? " jornada__passo--feito" : ""}`}
                    aria-current={atual ? "step" : undefined}
                  >
                    <span className="jornada__marcador" aria-hidden="true">{feita ? "✓" : r.numero}</span>
                    <span className="jornada__nome">{r.curto}</span>
                    {feita && <span className="visualmente-oculto"> (concluída)</span>}
                  </a>
                </li>
              );
            })}
          </ol>
        </nav>
        <div className="progresso" aria-label={`${feitas} de ${ETAPAS.length} etapas concluídas`}>
          <div className="progresso__barra" style={{ width: `${(feitas / ETAPAS.length) * 100}%` }} />
        </div>
        <p className="progresso__texto">
          {feitas === ETAPAS.length
            ? "Jornada completa: o selo Guardião está liberado."
            : `${feitas} de ${ETAPAS.length} etapas concluídas`}
        </p>
      </header>

      <main id="conteudo" className="conteudo">
        <p className="conteudo__etapa">Etapa {infoRota.numero} de {ROTAS.length}</p>
        <h1 ref={tituloRef} tabIndex={-1} className="conteudo__titulo">{infoRota.titulo}</h1>
        {tela}
        {concluidaAgora && (
          <p className="aviso-bloco aviso-bloco--ok" role="status">
            ✓ Etapa concluída. {proxima ? `Siga para: ${proxima.titulo}.` : ""}
          </p>
        )}
      </main>

      <nav className="passos" aria-label="Navegar entre etapas">
        {anterior ? (
          <a className="botao botao--secundario" href={hrefDaRota(anterior.id)}>← {anterior.curto}</a>
        ) : <span />}
        {proxima && (
          <a className="botao botao--primario" href={hrefDaRota(proxima.id)}>Próxima: {proxima.curto} →</a>
        )}
      </nav>

      <footer className="rodape">
        <p>
          A jornada não pede nome, CPF, telefone, e-mail nem foto. O progresso fica só neste aparelho,
          com um pseudônimo gerado pelo app.
        </p>
        <button type="button" className="botao botao--texto" onClick={apagar}>Apagar meu progresso</button>
      </footer>
    </div>
  );
}
