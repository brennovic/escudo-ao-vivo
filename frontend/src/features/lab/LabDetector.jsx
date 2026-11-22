import { useCallback, useEffect, useState } from "react";
import {
  analisarAmostra,
  buscarSaude,
  listarAmostras,
  urlMidiaAmostra,
} from "./labApi";
import { extrairQuadrosDaAmostra, renderizarQuadroComMalha } from "./extrairQuadros";
import { TRANSFORMACOES } from "./transformacoes";
import {
  IconeAlerta,
  IconeChat,
  IconeCheck,
  IconeFrasco,
  IconeGlobo,
  IconeGota,
  IconeGrafico,
  IconeInfo,
  IconeJornal,
  IconeLampada,
  IconeLink,
  IconeLupa,
  IconeMicrofone,
  IconeOlho,
  IconePin,
  IconePlay,
  IconeRaio,
  IconeRelogio,
  IconeRobo,
  IconeSparkles,
  IconeUsuario,
  IconeVideo,
} from "../../app/Icones";
import LabOnlinePanel from "./LabOnlinePanel";
import "./LabDetector.css";

const AVISO_FIXO =
  "Laboratório didático. Nenhuma IA prova que um vídeo é real ou falso.";

const ICONES_ESTADO = {
  INDICIOS: "!",
  SEM_INDICIOS_SUFICIENTES: "✓",
  INCONCLUSIVO: "?",
};

const CORES_MALHA = {
  INDICIOS: "#ff4d4f",
  SEM_INDICIOS_SUFICIENTES: "#22c55e",
  INCONCLUSIVO: "#f59e0b",
};

const ICONES_TRANSF = {
  original: <IconePlay size={14} />,
  compressao_forte: <IconeChat size={14} />,
  desfoque: <IconeGota size={14} />,
  rosto_pequeno: <IconeUsuario size={14} />,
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
          <span className="lab-header-icone" aria-hidden="true">
            <IconeFrasco size={22} />
          </span>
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
        <span>ℹ {AVISO_FIXO}</span>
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
              <span aria-hidden="true">▶</span> Detector de Deepfake (Offline)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={abaLab === "online"}
              className={`lab-aba-principal${abaLab === "online" ? " ativa" : ""}`}
              onClick={() => setAbaLab("online")}
            >
              <IconeRaio size={15} /> IA + Áudio + Contexto (Online)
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
                              {ativa && <span className="lab-check-badge" aria-hidden="true">✓</span>}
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
                              <span aria-hidden="true">{ICONES_TRANSF[item.id] || "•"}</span>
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
                      {analisando ? "Analisando vídeo..." : <><IconeSparkles size={16} /> Analisar 8 quadros com a IA</>}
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
              {estaProcessando ? "⟳" : resIA ? ICONES_ESTADO[resIA.estado] || "?" : resContexto ? <IconeLupa size={18} /> : "?"}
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
                    {progressoOnline.icone === "video" ? (
                      <IconeVideo size={16} />
                    ) : progressoOnline.icone === "audio" ? (
                      <IconeMicrofone size={16} />
                    ) : (
                      <IconeGlobo size={16} />
                    )}{" "}
                    {progressoOnline.etapa}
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
                          {concluido ? "✓" : atual ? "●" : "○"}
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
                <span aria-hidden="true">
                  {resIA.estado === "INDICIOS" || resIA.estado === "INCONCLUSIVO" ? (
                    <IconeAlerta size={24} />
                  ) : (
                    <IconeCheck size={24} />
                  )}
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
                <h5><IconeLampada size={15} /> O que fazer na vida real?</h5>
                <ul>
                  {(resIA.o_que_fazer || []).slice(0, 3).map((acao, idx) => (
                    <li key={idx}>{acao}</li>
                  ))}
                </ul>
              </div>

              <details className="lab-detalhes">
                <summary><IconeGrafico size={15} /> Detalhes técnicos</summary>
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
            (() => {
              const afs = resContexto.afirmacoes_fontes || [];
              const temContestado = afs.some((a) => a.status === "CONTESTADO");
              const temForaCtx = afs.some((a) => a.status === "FORA_DE_CONTEXTO");
              const temConfirmado = afs.some((a) => a.status === "CONFIRMADO");
              const temaCtx = temContestado
                ? { bg: "#fdecec", borda: "#f5b5b5", cor: "#8f1919", selo: "Atenção: há alegações contestadas", ico: <IconeAlerta size={20} /> }
                : temForaCtx
                  ? { bg: "#fff5e0", borda: "#f5d38e", cor: "#7a4900", selo: "Atenção: indícios de fora de contexto", ico: <IconeRelogio size={20} /> }
                  : temConfirmado
                    ? { bg: "#e8f8ee", borda: "#9be0b8", cor: "#0f5b31", selo: "Fontes confiáveis encontradas", ico: <IconeCheck size={20} /> }
                    : { bg: "#eef2ff", borda: "#c9d4fa", cor: "#29237d", selo: "Pesquisa de contexto concluída", ico: <IconeLupa size={20} /> };
              const segs = resContexto.latencia_ms ? (resContexto.latencia_ms / 1000).toFixed(1) : null;

              return (
                <>
                  {/* Card principal de Veredito + Resumo do Gemini em destaque */}
                  <div
                    style={{
                      borderRadius: 16,
                      padding: "14px 16px",
                      background: temaCtx.bg,
                      border: `1.5px solid ${temaCtx.borda}`,
                      color: temaCtx.cor,
                      display: "flex",
                      flexDirection: "column",
                      gap: 10,
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                      <div style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                        {temaCtx.ico}
                        <strong style={{ fontSize: "1rem" }}>{temaCtx.selo}</strong>
                      </div>
                      {segs && (
                        <span style={{ fontSize: "0.75rem", fontWeight: 700, opacity: 0.8 }}>
                          {segs}s
                        </span>
                      )}
                    </div>

                    {resContexto.analise_gemini?.texto ? (
                      <p style={{ margin: 0, fontSize: "0.9rem", lineHeight: 1.52, color: "#192246", whiteSpace: "pre-line" }}>
                        {resContexto.analise_gemini.texto}
                      </p>
                    ) : (
                      <p style={{ margin: 0, fontSize: "0.88rem", lineHeight: 1.48, color: "#192246" }}>
                        {resContexto.resumo}
                      </p>
                    )}

                    {resContexto.analise_gemini?.fontes?.length > 0 && (
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                        {resContexto.analise_gemini.fontes.slice(0, 6).map((f, idx) => (
                          <a
                            key={idx}
                            href={f.url}
                            target="_blank"
                            rel="noreferrer"
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 4,
                              padding: "4px 10px",
                              borderRadius: 999,
                              background: "#ffffff",
                              border: "1px solid rgba(25, 34, 70, 0.14)",
                              color: "#3b28cc",
                              fontSize: "0.76rem",
                              fontWeight: 700,
                              textDecoration: "none",
                            }}
                          >
                            <IconeLink size={12} /> {f.titulo} ↗
                          </a>
                        ))}
                      </div>
                    )}
                  </div>

                  {resContexto.keyframes_preview?.length > 0 && (
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      {resContexto.keyframes_preview.slice(0, 3).map((src, i) => (
                        <img
                          key={i}
                          src={src}
                          alt={`Cena ${i + 1}`}
                          style={{ width: 84, height: 84, objectFit: "cover", borderRadius: 12, border: "1px solid #d5dcf0" }}
                        />
                      ))}
                    </div>
                  )}

                  {afs.length > 0 && (
                    <details className="lab-detalhes" open>
                      <summary>
                        <IconePin size={15} /> Checagem afirmação por afirmação ({afs.length})
                      </summary>
                      <div style={{ padding: "0 14px 12px", fontSize: "0.85rem", display: "flex", flexDirection: "column", gap: 10 }}>
                        {afs.map((af, idx) => {
                          const badgeMap = {
                            CONFIRMADO: { icone: <IconeCheck size={13} />, rotulo: "Confirmado em fontes", bg: "#e8f8ee", cor: "#136f3a", borda: "#22c55e" },
                            CONTESTADO: { icone: <IconeAlerta size={13} />, rotulo: "Contestado / impreciso", bg: "#fdecec", cor: "#a61c1c", borda: "#ef4444" },
                            FORA_DE_CONTEXTO: { icone: <IconeRelogio size={13} />, rotulo: "Fora de contexto", bg: "#fff5e0", cor: "#8a5300", borda: "#f59e0b" },
                            SEM_FONTE: { icone: <IconeInfo size={13} />, rotulo: "Sem fonte direta", bg: "#eef2f8", cor: "#3d4866", borda: "#94a3b8" },
                          };
                          const badge = badgeMap[af.status] || badgeMap.SEM_FONTE;
                          return (
                            <div
                              key={idx}
                              style={{
                                padding: "11px 13px",
                                borderRadius: 12,
                                background: "#ffffff",
                                border: "1px solid #dfe5f5",
                                borderLeft: `4px solid ${badge.borda}`,
                                display: "flex",
                                flexDirection: "column",
                                gap: 6,
                              }}
                            >
                              <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 6, alignItems: "center" }}>
                                <strong style={{ color: "#192246", fontSize: "0.88rem" }}>
                                  &ldquo;{af.fala}&rdquo;
                                </strong>
                                <span
                                  style={{
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: 4,
                                    padding: "3px 10px",
                                    borderRadius: 999,
                                    background: badge.bg,
                                    color: badge.cor,
                                    fontSize: "0.74rem",
                                    fontWeight: 700,
                                  }}
                                >
                                  {badge.icone} {badge.rotulo}
                                </span>
                              </div>
                              {af.explicacao && (
                                <p style={{ margin: 0, lineHeight: 1.48, color: "#2d3756" }}>
                                  {af.explicacao}
                                </p>
                              )}
                              {af.fontes?.length > 0 && (
                                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                                  {af.fontes.map((f, fIdx) => (
                                    <a
                                      key={fIdx}
                                      href={f.url}
                                      target="_blank"
                                      rel="noreferrer"
                                      style={{
                                        display: "inline-flex",
                                        alignItems: "center",
                                        gap: 4,
                                        padding: "3px 10px",
                                        borderRadius: 999,
                                        background: "#eef2ff",
                                        color: "#3b28cc",
                                        fontSize: "0.76rem",
                                        fontWeight: 700,
                                        textDecoration: "none",
                                      }}
                                    >
                                      <IconeLink size={12} /> {f.titulo} ↗
                                    </a>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </details>
                  )}

                  {resContexto.videos_youtube?.length > 0 && (
                    <details className="lab-detalhes" open>
                      <summary><IconePlay size={14} /> Vídeos encontrados no YouTube ({resContexto.videos_youtube.length})</summary>
                      <div style={{ padding: "0 14px 12px", fontSize: "0.84rem" }}>
                        <ul style={{ margin: 0, paddingLeft: 18, display: "flex", flexDirection: "column", gap: 5 }}>
                          {resContexto.videos_youtube.map((v, idx) => (
                            <li key={idx}>
                              <a href={v.url} target="_blank" rel="noreferrer" style={{ fontWeight: 700 }}>
                                {v.titulo} ↗
                              </a>{" "}
                              — {v.canal} {v.data ? `(${v.data})` : ""}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </details>
                  )}

                  {resContexto.checagens_fatos?.length > 0 && (
                    <details className="lab-detalhes" open>
                      <summary><IconeCheck size={15} /> Checagens de fatos ({resContexto.checagens_fatos.length})</summary>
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
                    <details className="lab-detalhes" open={!afs.length && !resContexto.checagens_fatos?.length}>
                      <summary><IconeJornal size={15} /> Notícias relacionadas ({resContexto.noticias_relacionadas.length})</summary>
                      <div style={{ padding: "0 14px 12px", fontSize: "0.84rem" }}>
                        <ul style={{ margin: 0, paddingLeft: 18, display: "flex", flexDirection: "column", gap: 5 }}>
                          {resContexto.noticias_relacionadas.map((n, idx) => (
                            <li key={idx}>
                              <a href={n.url} target="_blank" rel="noreferrer">{n.titulo}</a> — {n.fonte} ({n.data})
                            </li>
                          ))}
                        </ul>
                      </div>
                    </details>
                  )}

                  {resContexto.busca_reversa_visual?.length > 0 && (
                    <details className="lab-detalhes">
                      <summary>
                        <IconeOlho size={15} /> Busca Reversa Visual · Cloud Vision ({resContexto.busca_reversa_visual.length} páginas)
                      </summary>
                      <div style={{ padding: "0 14px 12px", fontSize: "0.84rem", display: "flex", flexDirection: "column", gap: 8 }}>
                        {resContexto.entidades_visuais?.length > 0 && (
                          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
                            <strong style={{ fontSize: "0.8rem", color: "#3d4866" }}>Identificado na cena:</strong>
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
                        <ul style={{ margin: 0, paddingLeft: 18 }}>
                          {resContexto.busca_reversa_visual.map((p, idx) => (
                            <li key={idx}>
                              <a href={p.url} target="_blank" rel="noreferrer">
                                {p.titulo || p.url} ↗
                              </a>
                              {(p.correspondencia || p.tipo_correspondencia)
                                ? ` (${p.correspondencia || p.tipo_correspondencia})`
                                : ""}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </details>
                  )}

                  {resContexto.fontes_externas_erro?.length > 0 && (
                    <div className="lab-alerta-inline" role="status">
                      {resContexto.fontes_externas_erro.join(" · ")}
                    </div>
                  )}

                  {resContexto.transcricao_audio && (
                    <details className="lab-detalhes">
                      <summary><IconeMicrofone size={15} /> Transcrição do áudio</summary>
                      <div style={{ padding: "0 14px 12px", fontSize: "0.84rem", lineHeight: 1.5 }}>
                        &ldquo;{resContexto.transcricao_audio}&rdquo;
                      </div>
                    </details>
                  )}
                </>
              );
            })()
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
        <span>ℹ {resIA?.aviso || AVISO_FIXO}</span>
        {amostraAtual && abaLab === "offline" && (
          <span>Amostra autorizada ({amostraAtual.consentimento})</span>
        )}
      </div>
    </section>
  );
}
