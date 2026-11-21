import { useCallback, useEffect, useState } from "react";
import {
  analisarAmostra,
  buscarSaude,
  listarAmostras,
  urlMidiaAmostra,
} from "./labApi";
import { extrairQuadrosDaAmostra } from "./extrairQuadros";
import { TRANSFORMACOES } from "./transformacoes";
import LabOnlinePanel from "./LabOnlinePanel";
import "./LabDetector.css";

const AVISO_FIXO =
  "Laboratório didático. Nenhuma IA prova que um vídeo é real ou falso.";

const ICONES_ESTADO = {
  INDICIOS: "!",
  SEM_INDICIOS_SUFICIENTES: "—",
  INCONCLUSIVO: "?",
};

const ROTULOS_MOTIVO = {
  modelo_indisponivel: "Modelo indisponível ou hash não verificado",
  sem_rosto: "Rosto não localizado nos quadros",
  rosto_pequeno: "Rosto pequeno demais na imagem",
  baixa_qualidade: "Imagem sem nitidez ou com compressão forte",
  faixa_de_incerteza: "Pontuação na faixa de incerteza",
  quadros_discordantes: "Quadros com notas muito diferentes entre si",
  erro_inferencia: "Falha técnica na inferência",
};

const TRES_ESTADOS_GUIA = [
  {
    estado: "INDICIOS",
    titulo: "Indícios de manipulação",
    icone: "!",
    texto:
      "A IA notou padrões parecidos com os de vídeos manipulados que ela estudou. Serve como alerta para checar por outro canal — nunca como prova definitiva.",
  },
  {
    estado: "SEM_INDICIOS_SUFICIENTES",
    titulo: "Sem indícios suficientes",
    icone: "—",
    texto:
      "A IA não encontrou sinais fortes nos quadros avaliados. Isso nunca garante que o vídeo não foi alterado; golpes e técnicas novas podem passar sem alerta.",
  },
  {
    estado: "INCONCLUSIVO",
    titulo: "Inconclusivo",
    icone: "?",
    texto:
      "Faltou informação (compressão do WhatsApp, desfoque, rosto distante ou dúvida do modelo). Assumir a incerteza evita chutes enganosos.",
  },
];

const EXEMPLOS_PLANO_B = [
  {
    id: "gravado-indicios",
    estado: "INDICIOS",
    titulo: "Amostra manipulada — Original",
    rotuloEstado: "Indícios de manipulação",
    imagem: "/lab-planob/indicios.png",
    explicacao:
      "No vídeo sem compressão extra, o detector local encontra padrões visuais de manipulação e orienta confirmar por outro canal.",
  },
  {
    id: "gravado-inconclusivo",
    estado: "INCONCLUSIVO",
    titulo: "Mesma amostra manipulada — Compressão forte (WhatsApp)",
    rotuloEstado: "Inconclusivo (baixa qualidade)",
    imagem: "/lab-planob/inconclusivo.png",
    explicacao:
      "Depois da compressão forte, os detalhes finos desaparecem. A mesma amostra passa de indícios para inconclusivo, mostrando por que a IA sozinha não basta.",
  },
  {
    id: "gravado-sem-indicios",
    estado: "SEM_INDICIOS_SUFICIENTES",
    titulo: "Amostra autorizada sem edição — Original",
    rotuloEstado: "Sem indícios suficientes",
    imagem: "/lab-planob/sem-indicios.png",
    explicacao:
      "A IA não encontra sinais fortes de manipulação, mas reforça: se houver pedido de Pix ou dados, confirme pela Palavra-Segredo da família.",
  },
];

function CapturaGravada({ src, alt }) {
  const [erro, setErro] = useState(false);
  if (erro) return null;
  return (
    <img
      className="lab-captura-img"
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setErro(true)}
    />
  );
}

function BlocoPlanoB({ motivoTexto, onTentarReconectar, carregando }) {
  return (
    <section className="lab-card" aria-label="Laboratório didático de IA indisponível">
      <div className="lab-header">
        <div>
          <h3>Laboratório didático de IA</h3>
          <p className="lab-subtitulo">
            Veja como uma IA tenta detectar manipulação visual e por que, muitas
            vezes, a resposta mais honesta é <strong>inconclusivo</strong>.
          </p>
        </div>
        <span className="lab-badge-status lab-badge-off">
          Laboratório indisponível agora
        </span>
      </div>

      <div className="lab-alerta-inline" role="status">
        <strong>Laboratório indisponível agora.</strong> {motivoTexto} O restante
        do Veraz Jovem continua funcionando normalmente sem servidor.
      </div>

      <div className="lab-acoes">
        <button
          type="button"
          className="lab-btn-secundario"
          onClick={onTentarReconectar}
          disabled={carregando}
        >
          {carregando ? "Verificando..." : "Tentar reconectar"}
        </button>
      </div>

      <div>
        <p className="lab-bloco-titulo" style={{ marginBottom: 8 }}>
          Os 3 estados possíveis do laboratório
        </p>
        <div className="lab-planob-estados">
          {TRES_ESTADOS_GUIA.map((item) => (
            <div key={item.estado} className="lab-planob-card">
              <h5>
                [{item.icone}] {item.titulo}
              </h5>
              <p>{item.texto}</p>
            </div>
          ))}
        </div>
      </div>

      <div>
        <p className="lab-bloco-titulo" style={{ marginBottom: 8 }}>
          Exemplos gravados para estudo (não são análise ao vivo)
        </p>
        <div className="lab-planob-estados">
          {EXEMPLOS_PLANO_B.map((ex) => (
            <article key={ex.id} className="lab-planob-card">
              <span className="lab-selo-gravado">resultado gravado em 21/11</span>
              <h5>{ex.titulo}</h5>
              <p>
                <strong>Estado:</strong> {ex.rotuloEstado}
              </p>
              <p>{ex.explicacao}</p>
              <CapturaGravada
                src={ex.imagem}
                alt={`${ex.titulo} — resultado gravado em 21/11`}
              />
            </article>
          ))}
        </div>
      </div>

      <p className="lab-aviso-fixo">{AVISO_FIXO}</p>
    </section>
  );
}

export default function LabDetector() {
  const [abaAtiva, setAbaAtiva] = useState("offline"); // offline (P0) | online (experimental)
  const [statusConexao, setStatusConexao] = useState("carregando"); // carregando | online | offline
  const [saude, setSaude] = useState(null);
  const [amostras, setAmostras] = useState([]);
  const [amostraId, setAmostraId] = useState("");
  const [transformacao, setTransformacao] = useState("original");

  const [analisando, setAnalisando] = useState(false);
  const [progressoTexto, setProgressoTexto] = useState("");
  const [erroExecucao, setErroExecucao] = useState("");
  const [avisoMediapipe, setAvisoMediapipe] = useState(false);

  const [resultado, setResultado] = useState(null);
  const [previaUrl, setPreviaUrl] = useState(null);
  const [ultimaExecucao, setUltimaExecucao] = useState(null);
  const [historicoPorAmostra, setHistoricoPorAmostra] = useState({});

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

  const executarAnalise = async () => {
    if (!amostraAtual || analisando) return;
    setAnalisando(true);
    setErroExecucao("");
    setAvisoMediapipe(false);
    setProgressoTexto("Preparando vídeo autorizado no navegador...");

    try {
      const { quadros, previaDataUrl, mediapipeIndisponivel } =
        await extrairQuadrosDaAmostra({
          urlVideo: urlMidiaAmostra(amostraAtual.arquivo),
          transformacao,
          onProgresso: (atual, total) => {
            setProgressoTexto(
              `Extraindo e recortando quadro ${atual} de ${total} no navegador...`
            );
          },
        });

      setAvisoMediapipe(mediapipeIndisponivel);
      setPreviaUrl(previaDataUrl);
      setProgressoTexto("Enviando recortes para o laboratório local (127.0.0.1)...");

      const resposta = await analisarAmostra({
        amostra_id: amostraAtual.id,
        transformacao,
        quadros,
      });

      setResultado(resposta);
      setUltimaExecucao({
        amostraId: amostraAtual.id,
        amostraTitulo: amostraAtual.titulo,
        transformacao,
      });
      setHistoricoPorAmostra((prev) => ({
        ...prev,
        [amostraAtual.id]: {
          ...(prev[amostraAtual.id] || {}),
          [transformacao]: resposta.estado,
        },
      }));
    } catch (err) {
      if (err?.name === "AbortError") {
        setErroExecucao("A análise demorou demais ou foi cancelada.");
      } else {
        setErroExecucao(
          `Não foi possível concluir a análise agora (${err?.message || "erro de conexão"}).`
        );
      }
    } finally {
      setAnalisando(false);
      setProgressoTexto("");
    }
  };

  if (statusConexao === "offline") {
    return (
      <BlocoPlanoB
        motivoTexto="O serviço local de IA (127.0.0.1:8000) não respondeu."
        onTentarReconectar={() => carregarInicial()}
        carregando={false}
      />
    );
  }

  const modeloDisponivel = Boolean(saude?.modelo?.disponivel);
  const historicoAmostra = ultimaExecucao
    ? historicoPorAmostra[ultimaExecucao.amostraId] || {}
    : {};
  const mudouComCompressao =
    ultimaExecucao?.transformacao === "compressao_forte" &&
    resultado?.estado === "INCONCLUSIVO" &&
    historicoAmostra.original &&
    historicoAmostra.original !== "INCONCLUSIVO";

  return (
    <section className="lab-card" aria-label="Laboratório didático de IA">
      <div className="lab-header">
        <div>
          <h3>Laboratório didático de IA</h3>
          <p className="lab-subtitulo">
            Teste uma amostra autorizada, aplique uma transformação no navegador e
            veja por que a IA muda de opinião quando a imagem perde qualidade.
          </p>
        </div>

        {statusConexao === "carregando" ? (
          <span className="lab-badge-status lab-badge-off">
            Conectando ao laboratório local...
          </span>
        ) : modeloDisponivel ? (
          <span className="lab-badge-status lab-badge-ok">
            Modelo verificado (offline)
          </span>
        ) : (
          <span className="lab-badge-status lab-badge-aviso">
            Modelo indisponível — modo inconclusivo
          </span>
        )}
      </div>

      {statusConexao === "online" && (
        <div className="lab-abas" role="tablist" aria-label="Modo do laboratório">
          <button
            type="button"
            role="tab"
            aria-selected={abaAtiva === "offline"}
            className={`lab-aba ${abaAtiva === "offline" ? "ativa" : ""}`}
            onClick={() => setAbaAtiva("offline")}
          >
            Laboratório Offline (Trilha)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={abaAtiva === "online"}
            className={`lab-aba ${abaAtiva === "online" ? "ativa" : ""}`}
            onClick={() => setAbaAtiva("online")}
          >
            Experimental Online (IA + Áudio + Contexto)
          </button>
        </div>
      )}

      {abaAtiva === "online" && statusConexao === "online" ? (
        <LabOnlinePanel />
      ) : (
      <>
      {statusConexao === "online" && !modeloDisponivel && (
        <div className="lab-alerta-inline" role="status">
          O modelo ONNX verificado não está carregado no backend agora. Você ainda
          pode rodar o experimento para ver o laboratório responder{" "}
          <strong>Inconclusivo</strong> de forma honesta, sem chutar.
        </div>
      )}

      {statusConexao === "online" && amostras.length === 0 ? (
        <>
          <div className="lab-alerta-inline" role="status">
            Nenhuma amostra autorizada encontrada na pasta{" "}
            <code>demo_assets_authorized/</code>. Este laboratório não usa câmera
            nem aceita upload de arquivos externos; adicione os vídeos consentidos
            descritos em <code>demo_assets_authorized/README_CONSENT.md</code>.
          </div>
          <div>
            <p className="lab-bloco-titulo" style={{ marginBottom: 8 }}>
              Referência gravada (enquanto as amostras locais não estão na pasta)
            </p>
            <div className="lab-planob-estados">
              {EXEMPLOS_PLANO_B.map((ex) => (
                <article key={ex.id} className="lab-planob-card">
                  <span className="lab-selo-gravado">resultado gravado em 21/11</span>
                  <h5>{ex.titulo}</h5>
                  <p>{ex.explicacao}</p>
                </article>
              ))}
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="lab-controles">
            <div className="lab-bloco">
              <p className="lab-bloco-titulo">
                1. Escolha uma amostra autorizada (sem câmera e sem upload)
              </p>
              <div className="lab-lista-opcoes" role="radiogroup" aria-label="Amostras autorizadas">
                {amostras.map((amostra) => {
                  const ativa = amostra.id === amostraId;
                  return (
                    <button
                      key={amostra.id}
                      type="button"
                      role="radio"
                      aria-checked={ativa}
                      className={`lab-opcao ${ativa ? "ativa" : ""}`}
                      onClick={() => setAmostraId(amostra.id)}
                      disabled={analisando}
                    >
                      <span className="lab-opcao-titulo">{amostra.titulo}</span>
                      <span className="lab-opcao-desc">
                        Consentimento registrado: {amostra.consentimento}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="lab-bloco">
              <p className="lab-bloco-titulo">
                2. Escolha a transformação (aplicada no navegador)
              </p>
              <div className="lab-lista-opcoes" role="radiogroup" aria-label="Transformação didática">
                {TRANSFORMACOES.map((item) => {
                  const ativa = item.id === transformacao;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="radio"
                      aria-checked={ativa}
                      className={`lab-opcao ${ativa ? "ativa" : ""}`}
                      onClick={() => setTransformacao(item.id)}
                      disabled={analisando}
                    >
                      <span className="lab-opcao-titulo">{item.rotulo}</span>
                      <span className="lab-opcao-desc">{item.resumo}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="lab-acoes">
            <button
              type="button"
              className="lab-btn-primario"
              onClick={executarAnalise}
              disabled={analisando || !amostraAtual || statusConexao !== "online"}
            >
              {analisando ? "Analisando..." : "Analisar 8 quadros com a IA"}
            </button>
            {progressoTexto && <span className="lab-progresso">{progressoTexto}</span>}
          </div>
        </>
      )}

      {avisoMediapipe && (
        <div className="lab-alerta-inline" role="status">
          O detector facial local (MediaPipe) não pôde ser iniciado neste navegador.
          Os quadros foram enviados sem marcação facial, por isso a IA responde{" "}
          <strong>Inconclusivo</strong>.
        </div>
      )}

      {erroExecucao && (
        <div className="lab-alerta-inline" role="alert">
          {erroExecucao}
        </div>
      )}

      {resultado && (
        <div
          className={`lab-resultado estado-${resultado.estado}`}
          role="region"
          aria-live="polite"
          aria-label="Resultado do laboratório"
        >
          <div className="lab-estado-cabecalho">
            <span className="lab-estado-icone" aria-hidden="true">
              {ICONES_ESTADO[resultado.estado] || "?"}
            </span>
            <div>
              <h4 className="lab-estado-titulo">{resultado.titulo}</h4>
              {resultado.motivo && (
                <span className="lab-motivo-pill">
                  Motivo: {ROTULOS_MOTIVO[resultado.motivo] || resultado.motivo}
                </span>
              )}
            </div>
          </div>

          <div className="lab-resultado-corpo">
            <div>
              <p className="lab-mensagem">{resultado.mensagem_pedagogica}</p>
              {mudouComCompressao && (
                <div className="lab-comparacao">
                  <strong>Olha o que aconteceu:</strong> na versão original desta
                  mesma amostra a IA deu outro estado, mas depois da compressão
                  forte (parecida com a do WhatsApp) ela perdeu os detalhes e
                  passou para <strong>Inconclusivo</strong>. Por isso nenhum
                  detector substitui confirmar com a pessoa.
                </div>
              )}
            </div>

            {previaUrl && (
              <figure className="lab-previa" style={{ margin: 0 }}>
                <img
                  src={previaUrl}
                  alt="Quadro de exemplo após a transformação selecionada"
                />
                <figcaption>
                  Como a IA enxergou ({TRANSFORMACOES.find((t) => t.id === ultimaExecucao?.transformacao)?.rotulo || "Original"})
                </figcaption>
              </figure>
            )}
          </div>

          <div className="lab-o-que-fazer">
            <h5>O que fazer na vida real</h5>
            <ul>
              {(resultado.o_que_fazer || []).map((acao, idx) => (
                <li key={idx}>{acao}</li>
              ))}
            </ul>
          </div>

          <details className="lab-detalhes">
            <summary>Detalhes técnicos (para curiosos e professores)</summary>
            <div className="lab-detalhes-grid">
              <div className="lab-detalhe-item">
                <span>Modelo</span>
                <strong>{resultado.detalhes_tecnicos?.modelo_id ?? "—"}</strong>
              </div>
              <div className="lab-detalhe-item">
                <span>Hash SHA-256 (curto)</span>
                <strong>{resultado.detalhes_tecnicos?.sha256_curto ?? "indisponível"}</strong>
              </div>
              <div className="lab-detalhe-item">
                <span>Quadros no gate</span>
                <strong>
                  {resultado.quadros?.aprovados_no_gate ?? 0} /{" "}
                  {resultado.quadros?.recebidos ?? 0}
                </strong>
              </div>
              <div className="lab-detalhe-item">
                <span>Score médio p(fake)</span>
                <strong>
                  {resultado.detalhes_tecnicos?.score_medio !== null &&
                  resultado.detalhes_tecnicos?.score_medio !== undefined
                    ? resultado.detalhes_tecnicos.score_medio.toFixed(4)
                    : "não calculado"}
                </strong>
              </div>
              <div className="lab-detalhe-item">
                <span>Dispersão (desvio-padrão)</span>
                <strong>
                  {resultado.detalhes_tecnicos?.dispersao !== null &&
                  resultado.detalhes_tecnicos?.dispersao !== undefined
                    ? resultado.detalhes_tecnicos.dispersao.toFixed(4)
                    : "não calculado"}
                </strong>
              </div>
              <div className="lab-detalhe-item">
                <span>Limiares (baixo / alto)</span>
                <strong>
                  {resultado.detalhes_tecnicos?.limiares
                    ? `${resultado.detalhes_tecnicos.limiares.baixo.toFixed(2)} / ${resultado.detalhes_tecnicos.limiares.alto.toFixed(2)}`
                    : "—"}
                </strong>
              </div>
              <div className="lab-detalhe-item">
                <span>Calibração</span>
                <strong>
                  {resultado.detalhes_tecnicos?.calibrado
                    ? "calibrado"
                    : "provisório (calibrado: false)"}
                </strong>
              </div>
              <div className="lab-detalhe-item">
                <span>Latência total</span>
                <strong>{resultado.detalhes_tecnicos?.latencia_ms ?? 0} ms</strong>
              </div>
            </div>
          </details>
        </div>
      )}

      </>
      )}

      <p className="lab-aviso-fixo">{resultado?.aviso || AVISO_FIXO}</p>
    </section>
  );
}
