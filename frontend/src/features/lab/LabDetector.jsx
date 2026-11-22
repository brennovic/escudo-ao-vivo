import { useCallback, useEffect, useState } from "react";
import Icone from "../../app/Icone";
import {
  analisarAmostra,
  buscarSaude,
  listarAmostras,
  urlMidiaAmostra,
} from "./labApi";
import { extrairQuadrosDaAmostra, renderizarQuadroComMalha } from "./extrairQuadros";
import { TRANSFORMACOES } from "./transformacoes";
import LabOnlinePanel from "./LabOnlinePanel";
import "./LabDetector.css";

const AVISO_FIXO =
  "Laboratório didático. Nenhuma IA prova que um vídeo é real ou falso.";

const ICONES_ESTADO = {
  INDICIOS: "TriangleAlert",
  SEM_INDICIOS_SUFICIENTES: "CircleCheck",
  INCONCLUSIVO: "CircleHelp",
};

const CORES_MALHA = {
  INDICIOS: "#ff4d4f",
  SEM_INDICIOS_SUFICIENTES: "#22c55e",
  INCONCLUSIVO: "#f59e0b",
};

const ICONES_TRANSF = {
  original: "Clapperboard",
  compressao_forte: "MessageSquareText",
  desfoque: "Droplet",
  rosto_pequeno: "UserRound",
};

const ROTULOS_TRANSF = {
  original: "Original",
  compressao_forte: "WhatsApp",
  desfoque: "Desfoque",
  rosto_pequeno: "Rosto Pequeno",
};

const ROTULOS_MOTIVO = {
  modelo_indisponivel: "Modelo indisponível ou hash não verificado.",
  sem_rosto: "Rosto não localizado nos quadros.",
  rosto_pequeno: "Rosto pequeno demais para avaliar.",
  baixa_qualidade: "Compressão ou desfoque apagou detalhes.",
  faixa_de_incerteza: "Resultado ficou na faixa de dúvida.",
  quadros_discordantes: "Quadros tiveram notas muito diferentes.",
  erro_inferencia: "Falha técnica na inferência.",
};

const EXEMPLOS_PLANO_B = [
  {
    id: "gravado-indicios",
    titulo: "Manipulado · Original",
    estado: "Indícios de manipulação",
    imagem: "/lab-planob/manipulado_original.png",
    texto: "A IA encontra sinais e pede confirmação por outro canal.",
  },
  {
    id: "gravado-inconclusivo",
    titulo: "Manipulado · WhatsApp",
    estado: "Inconclusivo",
    imagem: "/lab-planob/manipulado_whatsapp.png",
    texto: "A compressão apaga detalhes, o gate retém os quadros e a mesma amostra vira Inconclusivo.",
  },
  {
    id: "gravado-sem-indicios",
    titulo: "Sem edição · Original",
    estado: "Sem indícios suficientes",
    imagem: "/lab-planob/real_original.png",
    texto: "Sem sinais fortes, mas nunca prova autenticidade.",
  },
];

function BlocoPlanoB({ onTentarReconectar }) {
  return (
    <section className="lab-card" aria-label="Laboratório didático de IA indisponível">
      <div className="lab-header">
        <div className="lab-header-titulo">
          <span className="lab-header-icone" aria-hidden="true"><Icone nome="FlaskConical" tamanho={26} /></span>
          <div>
            <h3>Laboratório Didático de IA</h3>
            <p className="lab-subtitulo">
              Laboratório indisponível agora — o resto do app segue funcionando. Abaixo estão exemplos
              gravados em 21/11 (não são inferência ao vivo).
            </p>
          </div>
        </div>
        <button type="button" className="botao botao--secundario" onClick={onTentarReconectar}>
          Reconectar
        </button>
      </div>

      <div className="lab-planob-grid">
        {EXEMPLOS_PLANO_B.map((ex) => (
          <article key={ex.id} className="lab-planob-card">
            <span className="lab-selo-gravado">resultado gravado em 21/11</span>
            <img
              src={ex.imagem}
              alt={`Captura gravada em 21/11: ${ex.titulo} — ${ex.estado}`}
              onError={(e) => {
                e.currentTarget.style.display = "none";
              }}
              style={{
                width: "100%",
                borderRadius: 10,
                border: "1px solid #d5dcf0",
                objectFit: "cover",
                maxHeight: 150,
              }}
            />
            <h4 style={{ margin: 0, fontSize: "0.95rem" }}>{ex.titulo}</h4>
            <p style={{ margin: 0, fontSize: "0.84rem", color: "#4f5d7a" }}>
              <strong>{ex.estado}</strong> — {ex.texto}
            </p>
          </article>
        ))}
      </div>

      <div className="lab-rodape">
        <span><Icone nome="Info" tamanho={15} /> {AVISO_FIXO}</span>
      </div>
    </section>
  );
}

export default function LabDetector() {
  const [abaLab, setAbaLab] = useState("offline"); // offline | online
  const [statusConexao, setStatusConexao] = useState("carregando");
  const [saude, setSaude] = useState(null);
  const [amostras, setAmostras] = useState([]);
  const [amostraId, setAmostraId] = useState("");
  const [transformacao, setTransformacao] = useState("original");

  const [analisando, setAnalisando] = useState(false);
  const [progressoPct, setProgressoPct] = useState(0);
  const [progressoTexto, setProgressoTexto] = useState("");
  const [frameAoVivo, setFrameAoVivo] = useState(null);
  const [infoRostoAoVivo, setInfoRostoAoVivo] = useState("");
  const [erroExecucao, setErroExecucao] = useState("");

  const [resultadoOffline, setResultadoOffline] = useState(null);
  const [resultadoOnline, setResultadoOnline] = useState(null);
  const [progressoOnline, setProgressoOnline] = useState(null);

  const carregarInicial = useCallback(async (signal) => {
    setStatusConexao("carregando");
    setErroExecucao("");
    try {
      const healthData = await buscarSaude(signal);
      const lista = await listarAmostras(signal);
      setSaude(healthData);
      setAmostras(Array.isArray(lista) ? lista : []);
      setAmostraId((atual) => {
        if (atual && lista.some((a) => a.id === atual)) return atual;
        return lista[0]?.id ?? "";
      });
      setStatusConexao("online");
    } catch (err) {
      if (err?.name === "AbortError") return;
      setSaude(null);
      setStatusConexao("offline");
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    carregarInicial(controller.signal);
    return () => controller.abort();
  }, [carregarInicial]);

  const amostraAtual = amostras.find((a) => a.id === amostraId) ?? null;

  const executarAnaliseOffline = async () => {
    if (!amostraAtual || analisando) return;
    setAnalisando(true);
    setResultadoOffline(null);
    setErroExecucao("");
    setProgressoPct(8);
    setProgressoTexto("Iniciando scanner facial...");
    setInfoRostoAoVivo("Carregando vídeo...");

    try {
      const { quadros, ultimoCanvas, ultimosLandmarks } = await extrairQuadrosDaAmostra({
        urlVideo: urlMidiaAmostra(amostraAtual.arquivo),
        transformacao,
        onProgresso: (atual, total) => {
          setProgressoPct(Math.round((atual / total) * 82));
          setProgressoTexto(`Analisando quadro ${atual} de ${total}...`);
        },
        onQuadroVisual: ({ indice, total, frameVisual, rostoDetectado, ladoRostoPx }) => {
          setFrameAoVivo(frameVisual);
          setInfoRostoAoVivo(
            rostoDetectado
              ? `Quadro ${indice}/${total} · Rosto detectado (${ladoRostoPx} px)`
              : `Quadro ${indice}/${total} · Rosto não localizado`
          );
        },
      });

      setProgressoPct(92);
      setProgressoTexto("Executando rede neural (EfficientNet-B0)...");

      const resposta = await analisarAmostra({
        amostra_id: amostraAtual.id,
        transformacao,
        quadros,
      });

      // Repinta o último frame com a cor final do veredito (vermelho / verde / âmbar)
      if (ultimoCanvas) {
        const corFinal = CORES_MALHA[resposta.estado] || "#f59e0b";
        setFrameAoVivo(renderizarQuadroComMalha(ultimoCanvas, ultimosLandmarks, corFinal));
      }

      setProgressoPct(100);
      setResultadoOffline(resposta);
    } catch (err) {
      setErroExecucao(err?.message || "Falha ao analisar a amostra.");
    } finally {
      setAnalisando(false);
      setProgressoTexto("");
    }
  };

  if (statusConexao === "offline") {
    return <BlocoPlanoB onTentarReconectar={() => carregarInicial()} />;
  }

  const modeloDisponivel = Boolean(saude?.modelo?.disponivel);

  const resIA =
    abaLab === "offline"
      ? resultadoOffline
      : resultadoOnline?.tipo === "ia"
        ? resultadoOnline.dados
        : null;
  const resContexto =
    abaLab === "online" && resultadoOnline?.tipo === "contexto" ? resultadoOnline.dados : null;
  const estaProcessando =
    (abaLab === "offline" && analisando) ||
    (abaLab === "online" && Boolean(progressoOnline?.ativo));

  return (
    <section className="lab-card" aria-label="Laboratório didático de IA">
      <div className="lab-header">
        <div className="lab-header-titulo">
          <span className="lab-header-icone" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M9 3h6M10 3v5l-5 9a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5-9V3" />
            </svg>
          </span>
          <div>
            <h3>Laboratório Didático de IA</h3>
            <p className="lab-subtitulo">
              Teste na prática como uma IA analisa vídeos, áudios e contexto na internet.
            </p>
          </div>
        </div>

        {statusConexao === "carregando" ? (
          <span className="lab-badge-status lab-badge-off">Conectando...</span>
        ) : modeloDisponivel ? (
          <span className="lab-badge-status lab-badge-ok">● Modelo verificado</span>
        ) : (
          <span className="lab-badge-status lab-badge-aviso">● Modo inconclusivo</span>
        )}
      </div>

      {/* Grid 2 colunas full-width */}
      <div className="lab-grid">
        {/* Coluna Esquerda: abas + controles */}
        <div className="lab-esquerda">
          <div className="lab-abas-principais" role="tablist" aria-label="Modo do laboratório">
            <button
              type="button"
              role="tab"
              aria-selected={abaLab === "offline"}
              className={`lab-aba-principal${abaLab === "offline" ? " ativa" : ""}`}
              onClick={() => setAbaLab("offline")}
            >
              <Icone nome="ScanEye" tamanho={16} /> Detector de Deepfake (Offline)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={abaLab === "online"}
              className={`lab-aba-principal${abaLab === "online" ? " ativa" : ""}`}
              onClick={() => setAbaLab("online")}
            >
              <Icone nome="Zap" tamanho={16} /> IA + Áudio + Contexto (Online)
            </button>
          </div>

          <div className="lab-corpo-esquerda">
            {abaLab === "offline" ? (
              <>
                {amostras.length === 0 ? (
                  <div className="lab-alerta-inline">
                    Adicione os vídeos autorizados em <code>demo_assets_authorized/</code>.
                  </div>
                ) : (
                  <>
                    <div>
                      <p className="lab-passo-titulo">
                        <span className="lab-passo-num">1</span> Escolha uma amostra
                      </p>
                      <div className="lab-amostras-grid" role="radiogroup" aria-label="Amostras autorizadas">
                        {amostras.map((amostra) => {
                          const ativa = amostra.id === amostraId;
                          return (
                            <button
                              key={amostra.id}
                              type="button"
                              role="radio"
                              aria-checked={ativa}
                              className={`lab-amostra-card${ativa ? " ativa" : ""}`}
                              onClick={() => setAmostraId(amostra.id)}
                              disabled={analisando}
                            >
                              {ativa && <span className="lab-check-badge" aria-hidden="true"><Icone nome="Check" tamanho={13} traco={3} /></span>}
                              <video
                                className="lab-amostra-thumb"
                                src={`${urlMidiaAmostra(amostra.arquivo)}#t=0.5`}
                                muted
                                playsInline
                                preload="metadata"
                              />
                              <div className="lab-amostra-rodape">
                                {amostra.origem === "real"
                                  ? "Vídeo Real"
                                  : amostra.origem === "manipulado"
                                    ? "Manipulado"
                                    : amostra.titulo}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <p className="lab-passo-titulo">
                        <span className="lab-passo-num">2</span> Escolha uma transformação
                      </p>
                      <div className="lab-transf-grid" role="radiogroup" aria-label="Transformação">
                        {TRANSFORMACOES.map((item) => {
                          const ativa = item.id === transformacao;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              role="radio"
                              aria-checked={ativa}
                              className={`lab-transf-btn${ativa ? " ativa" : ""}`}
                              onClick={() => setTransformacao(item.id)}
                              disabled={analisando}
                            >
                              <Icone nome={ICONES_TRANSF[item.id] || "Circle"} tamanho={16} />
                              <span>{ROTULOS_TRANSF[item.id] || item.rotulo}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {erroExecucao && <div className="lab-alerta-inline" role="alert">{erroExecucao}</div>}

                    <button
                      type="button"
                      className="lab-btn-analisar"
                      onClick={executarAnaliseOffline}
                      disabled={analisando || !amostraAtual || statusConexao !== "online"}
                    >
                      {analisando ? "Analisando vídeo..." : <><Icone nome="Sparkles" tamanho={17} /> Analisar 8 quadros com a IA</>}
                    </button>
                  </>
                )}
              </>
            ) : (
              <LabOnlinePanel
                onResultadoOnline={setResultadoOnline}
                onProgressoOnline={setProgressoOnline}
              />
            )}
          </div>
        </div>

        {/* Coluna Direita: Scanner em Tempo Real + Carregamento + Resultado */}
        <div
          className={`lab-resultado-painel${!estaProcessando && resIA ? ` estado-${resIA.estado}` : ""}`}
          role="region"
          aria-live="polite"
          aria-label="Resultado da Análise"
        >
          <div className="lab-res-topo">
            <span
              className={`lab-res-circulo${estaProcessando ? " lab-res-circulo--girando" : ""}`}
              aria-hidden="true"
            >
              <Icone nome={estaProcessando ? "RotateCcw" : resIA ? ICONES_ESTADO[resIA.estado] || "CircleHelp" : resContexto ? "Search" : "CircleHelp"} tamanho={22} />
            </span>
            <h4>
              {estaProcessando
                ? abaLab === "offline"
                  ? "Analisando em tempo real..."
                  : progressoOnline?.titulo || "Processando análise..."
                : "Resultado da Análise"}
            </h4>
          </div>

          {/* Carregamento detalhado no modo Online (vídeo/foto IA, voz sintética e contexto) */}
          {abaLab === "online" && progressoOnline?.ativo && (
            <div className="lab-online-loading" role="status" aria-live="polite">
              <div className="lab-online-loading__cabecalho">
                <span className="lab-online-spinner" aria-hidden="true" />
                <div>
                  <strong>
                    <Icone nome={progressoOnline.icone} tamanho={16} /> {progressoOnline.etapa}
                  </strong>
                  {progressoOnline.detalhe && (
                    <p className="lab-online-loading__detalhe">{progressoOnline.detalhe}</p>
                  )}
                </div>
              </div>

              <div className="lab-loading-box">
                <div className="lab-loading-topo">
                  <span>Progresso da análise</span>
                  <span>{progressoOnline.pct}%</span>
                </div>
                <div className="lab-loading-trilho" aria-hidden="true">
                  <div
                    className="lab-loading-barra"
                    style={{ width: `${progressoOnline.pct}%` }}
                  />
                </div>
              </div>

              {progressoOnline.passos?.length > 0 && (
                <ol className="lab-online-etapas">
                  {progressoOnline.passos.map((textoPasso, idx) => {
                    const concluido = idx < progressoOnline.passo;
                    const atual = idx === progressoOnline.passo;
                    return (
                      <li
                        key={textoPasso}
                        className={
                          concluido ? "etapa-ok" : atual ? "etapa-atual" : "etapa-pendente"
                        }
                      >
                        <span className="lab-etapa-marca" aria-hidden="true">
                          <Icone nome={concluido ? "Check" : atual ? "CircleDot" : "Circle"} tamanho={14} traco={concluido ? 3 : 2} />
                        </span>
                        <span>{textoPasso}</span>
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
          )}

          {/* Palco de Scanner ao Vivo (durante a análise e mantido com a malha final no resultado offline!) */}
          {abaLab === "offline" && (analisando || frameAoVivo) && (
            <div className={`lab-stage${analisando ? " lab-stage--scanning" : ""}`}>
              <span className="lab-stage__corner tl" aria-hidden="true" />
              <span className="lab-stage__corner tr" aria-hidden="true" />
              <span className="lab-stage__corner bl" aria-hidden="true" />
              <span className="lab-stage__corner br" aria-hidden="true" />

              <span className="lab-stage__tag">
                <span className="lab-stage__dot" aria-hidden="true" />
                {analisando
                  ? infoRostoAoVivo || "Escaneando rosto..."
                  : resIA
                    ? resIA.titulo
                    : "Pronto"}
              </span>

              {frameAoVivo && (
                <img
                  className="lab-stage__img"
                  src={frameAoVivo}
                  alt="Quadro com malha facial do scanner em tempo real"
                />
              )}
            </div>
          )}

          {/* Barra de carregamento durante a análise */}
          {abaLab === "offline" && analisando && (
            <div className="lab-loading-box">
              <div className="lab-loading-topo">
                <span>{progressoTexto || "Coletando sinais faciais..."}</span>
                <span>{ROTULOS_TRANSF[transformacao] || "Original"}</span>
              </div>
              <div className="lab-loading-trilho" aria-hidden="true">
                <div className="lab-loading-barra" style={{ width: `${progressoPct}%` }} />
              </div>
            </div>
          )}

          {/* Resultado final após terminar o scanner ou processamento online */}
          {!estaProcessando && resIA ? (
            <>
              <div className="lab-res-banner">
                <span aria-hidden="true" className="lab-res-banner__ico">
                  <Icone nome={resIA.estado === "SEM_INDICIOS_SUFICIENTES" ? "CircleCheck" : "TriangleAlert"} tamanho={24} />
                </span>
                <div>
                  <strong>{resIA.titulo}</strong>
                  <span>
                    {resIA.motivo
                      ? resIA.tipo === "audio_ia" && resIA.motivo === "quadros_discordantes"
                        ? "Trechos de áudio tiveram notas muito diferentes."
                        : resIA.tipo === "audio_ia" && resIA.motivo === "baixa_qualidade"
                          ? "Trecho com fala muito curto ou silencioso para avaliar."
                          : ROTULOS_MOTIVO[resIA.motivo] || resIA.motivo
                      : resIA.mensagem_pedagogica}
                  </span>
                </div>
              </div>

              <div className="lab-res-fazer">
                <h5><Icone nome="Lightbulb" tamanho={17} /> O que fazer na vida real?</h5>
                <ul>
                  {(resIA.o_que_fazer || []).slice(0, 3).map((acao, idx) => (
                    <li key={idx}>{acao}</li>
                  ))}
                </ul>
              </div>

              <details className="lab-detalhes">
                <summary><Icone nome="ChartColumn" tamanho={16} /> Detalhes técnicos</summary>
                <div className="lab-detalhes-grid">
                  <div className="lab-detalhe-item">
                    <span>Modelo</span>
                    <strong>{resIA.detalhes_tecnicos?.modelo_id ?? "—"}</strong>
                  </div>
                  <div className="lab-detalhe-item">
                    <span>Gate</span>
                    <strong>
                      {(resIA.quadros?.aprovados_no_gate ?? resIA.unidades?.aprovadas_no_gate ?? 0)} /{" "}
                      {(resIA.quadros?.recebidos ?? resIA.unidades?.recebidas ?? 0)}
                    </strong>
                  </div>
                  <div className="lab-detalhe-item">
                    <span>Score médio</span>
                    <strong>
                      {resIA.detalhes_tecnicos?.score_medio !== null &&
                      resIA.detalhes_tecnicos?.score_medio !== undefined
                        ? resIA.detalhes_tecnicos.score_medio.toFixed(4)
                        : "—"}
                    </strong>
                  </div>
                  <div className="lab-detalhe-item">
                    <span>Latência</span>
                    <strong>{resIA.detalhes_tecnicos?.latencia_ms ?? 0} ms</strong>
                  </div>
                  {resIA.detalhes_tecnicos?.sha256_curto && (
                    <div className="lab-detalhe-item">
                      <span>SHA-256</span>
                      <strong>{resIA.detalhes_tecnicos.sha256_curto}</strong>
                    </div>
                  )}
                </div>
              </details>
            </>
          ) : !estaProcessando && resContexto ? (
            <>
              <div className="lab-res-banner">
                <div>
                  <strong>Busca de contexto concluída</strong>
                  <span>{resContexto.resumo}</span>
                </div>
              </div>

              {resContexto.keyframes_preview?.length > 0 && (
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {resContexto.keyframes_preview.slice(0, 3).map((src, i) => (
                    <img
                      key={i}
                      src={src}
                      alt={`Cena ${i + 1}`}
                      style={{ width: 92, borderRadius: 10, border: "1px solid #d5dcf0" }}
                    />
                  ))}
                </div>
              )}

              {resContexto.analise_gemini?.texto && (
                <details className="lab-detalhes" open>
                  <summary><Icone nome="Bot" tamanho={16} /> Contexto e origem (Gemini + Busca Google)</summary>
                  <div style={{ padding: "0 14px 12px", fontSize: "0.85rem", display: "flex", flexDirection: "column", gap: 8 }}>
                    <p style={{ margin: 0, lineHeight: 1.5, color: "#1d2647", whiteSpace: "pre-line" }}>
                      {resContexto.analise_gemini.texto}
                    </p>
                    {resContexto.analise_gemini.fontes?.length > 0 && (
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                        {resContexto.analise_gemini.fontes.map((f, idx) => (
                          <a
                            key={idx}
                            href={f.url}
                            target="_blank"
                            rel="noreferrer"
                            style={{
                              padding: "3px 10px",
                              borderRadius: 999,
                              background: "#eef2ff",
                              color: "#3b28cc",
                              fontSize: "0.76rem",
                              fontWeight: 700,
                              textDecoration: "none",
                            }}
                          >
                            <Icone nome="Link2" tamanho={14} /> {f.titulo} ↗
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                </details>
              )}

              {resContexto.videos_youtube?.length > 0 && (
                <details className="lab-detalhes" open>
                  <summary><Icone nome="Play" tamanho={16} /> Vídeos encontrados no YouTube ({resContexto.videos_youtube.length})</summary>
                  <div style={{ padding: "0 14px 12px", fontSize: "0.84rem" }}>
                    <ul style={{ margin: 0, paddingLeft: 18 }}>
                      {resContexto.videos_youtube.map((v, idx) => (
                        <li key={idx}>
                          <a href={v.url} target="_blank" rel="noreferrer">
                            {v.titulo} ↗
                          </a>{" "}
                          — {v.canal} {v.data ? `(${v.data})` : ""}
                        </li>
                      ))}
                    </ul>
                  </div>
                </details>
              )}

              {(resContexto.busca_reversa_visual?.length > 0 ||
                resContexto.entidades_visuais?.length > 0) && (
                <details className="lab-detalhes" open>
                  <summary>
                    <Icone nome="Eye" tamanho={16} /> Busca Reversa Visual · Cloud Vision (
                    {resContexto.busca_reversa_visual?.length || 0} páginas)
                  </summary>
                  <div style={{ padding: "0 14px 12px", fontSize: "0.84rem", display: "flex", flexDirection: "column", gap: 8 }}>
                    {resContexto.entidades_visuais?.length > 0 && (
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
                        <strong style={{ fontSize: "0.8rem", color: "#3d4866" }}>
                          Identificado na cena:
                        </strong>
                        {resContexto.entidades_visuais.map((ent, idx) => (
                          <span
                            key={idx}
                            style={{
                              padding: "2px 9px",
                              borderRadius: 999,
                              background: "#eeecff",
                              color: "#4632d6",
                              fontSize: "0.76rem",
                              fontWeight: 700,
                            }}
                          >
                            {ent}
                          </span>
                        ))}
                      </div>
                    )}
                    {resContexto.busca_reversa_visual?.length > 0 ? (
                      <ul style={{ margin: 0, paddingLeft: 18 }}>
                        {resContexto.busca_reversa_visual.map((p, idx) => (
                          <li key={idx}>
                            <a href={p.url} target="_blank" rel="noreferrer">
                              {p.titulo || p.url} ↗
                            </a>
                            {p.tipo_correspondencia ? ` (${p.tipo_correspondencia})` : ""}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <span style={{ color: "#586580", fontSize: "0.8rem" }}>
                        Nenhuma página pública idêntica encontrada para este quadro.
                      </span>
                    )}
                  </div>
                </details>
              )}

              {resContexto.fontes_externas_erro?.length > 0 && (
                <div className="lab-alerta-inline" role="status">
                  {resContexto.fontes_externas_erro.join(" · ")}
                </div>
              )}

              {resContexto.checagens_fatos?.length > 0 && (
                <details className="lab-detalhes" open>
                  <summary><Icone nome="ListChecks" tamanho={16} /> Checagens de fatos ({resContexto.checagens_fatos.length})</summary>
                  <div style={{ padding: "0 14px 12px", fontSize: "0.84rem" }}>
                    <ul style={{ margin: 0, paddingLeft: 18 }}>
                      {resContexto.checagens_fatos.map((c, idx) => (
                        <li key={idx}>
                          <strong>[{c.avaliacao}]</strong> {c.titulo} — {c.publicador} ({c.data}){" "}
                          {c.url && <a href={c.url} target="_blank" rel="noreferrer">Abrir ↗</a>}
                        </li>
                      ))}
                    </ul>
                  </div>
                </details>
              )}

              {resContexto.noticias_relacionadas?.length > 0 && (
                <details className="lab-detalhes" open={!resContexto.checagens_fatos?.length}>
                  <summary><Icone nome="Newspaper" tamanho={16} /> Notícias encontradas ({resContexto.noticias_relacionadas.length})</summary>
                  <div style={{ padding: "0 14px 12px", fontSize: "0.84rem" }}>
                    <ul style={{ margin: 0, paddingLeft: 18 }}>
                      {resContexto.noticias_relacionadas.map((n, idx) => (
                        <li key={idx}>
                          <a href={n.url} target="_blank" rel="noreferrer">{n.titulo}</a> — {n.fonte} ({n.data})
                        </li>
                      ))}
                    </ul>
                  </div>
                </details>
              )}

              {resContexto.transcricao_audio && (
                <details className="lab-detalhes">
                  <summary><Icone nome="Mic" tamanho={16} /> Transcrição extraída</summary>
                  <div style={{ padding: "0 14px 12px", fontSize: "0.84rem" }}>
                    &ldquo;{resContexto.transcricao_audio}&rdquo;
                  </div>
                </details>
              )}
            </>
          ) : !estaProcessando ? (
            <div className="lab-res-vazio">
              <strong style={{ color: "#192246", fontSize: "1rem" }}>
                Pronto para testar!
              </strong>
              <p style={{ margin: 0, maxWidth: "32ch", fontSize: "0.88rem" }}>
                Escolha uma amostra e uma transformação ao lado, depois clique em{" "}
                <strong>Analisar</strong> para acompanhar o scanner facial em tempo real aqui.
              </p>
            </div>
          ) : null}
        </div>
      </div>

      <div className="lab-rodape">
        <span><Icone nome="Info" tamanho={15} /> {resIA?.aviso || AVISO_FIXO}</span>
        {amostraAtual && abaLab === "offline" && (
          <span>Amostra autorizada ({amostraAtual.consentimento})</span>
        )}
      </div>
    </section>
  );
}
