import { useEffect, useState } from "react";
import {
  analisarAudioIAOnline,
  analisarVideoIAOnline,
  buscarStatusOnline,
  verificarContextoOnline,
} from "./labOnlineApi";

const ICONES_ESTADO = {
  INDICIOS: "!",
  SEM_INDICIOS_SUFICIENTES: "—",
  INCONCLUSIVO: "?",
};

function CartaoResultadoIA({ resultado }) {
  if (!resultado) return null;
  const det = resultado.detalhes_tecnicos || {};
  return (
    <div className={`lab-resultado estado-${resultado.estado}`} role="region" aria-live="polite">
      <div className="lab-estado-cabecalho">
        <span className="lab-estado-icone" aria-hidden="true">
          {ICONES_ESTADO[resultado.estado] || "?"}
        </span>
        <div>
          <h4 className="lab-estado-titulo">{resultado.titulo}</h4>
          {resultado.motivo && (
            <span className="lab-motivo-pill">Motivo: {resultado.motivo}</span>
          )}
        </div>
      </div>

      <p className="lab-mensagem">{resultado.mensagem_pedagogica}</p>

      <div className="lab-o-que-fazer">
        <h5>O que fazer na vida real</h5>
        <ul>
          {(resultado.o_que_fazer || []).map((acao, idx) => (
            <li key={idx}>{acao}</li>
          ))}
        </ul>
      </div>

      <details className="lab-detalhes">
        <summary>Detalhes técnicos (modelo Hugging Face)</summary>
        <div className="lab-detalhes-grid">
          <div className="lab-detalhe-item">
            <span>Modelo(s)</span>
            <strong>{det.modelo_id || "—"}</strong>
          </div>
          <div className="lab-detalhe-item">
            <span>Unidades no gate</span>
            <strong>
              {resultado.unidades?.aprovadas_no_gate ?? 0} / {resultado.unidades?.recebidas ?? 0}
            </strong>
          </div>
          <div className="lab-detalhe-item">
            <span>Score médio</span>
            <strong>
              {det.score_medio !== null && det.score_medio !== undefined
                ? det.score_medio.toFixed(4)
                : "não calculado"}
            </strong>
          </div>
          <div className="lab-detalhe-item">
            <span>Dispersão</span>
            <strong>
              {det.dispersao !== null && det.dispersao !== undefined
                ? det.dispersao.toFixed(4)
                : "não calculado"}
            </strong>
          </div>
          <div className="lab-detalhe-item">
            <span>Latência</span>
            <strong>{det.latencia_ms ?? 0} ms</strong>
          </div>
        </div>
      </details>
    </div>
  );
}

export default function LabOnlinePanel() {
  const [submodo, setSubmodo] = useState("video"); // video | audio | contexto
  const [status, setStatus] = useState(null);
  const [arquivo, setArquivo] = useState(null);
  const [usarEnsemble, setUsarEnsemble] = useState(false);
  const [perfilAudio, setPerfilAudio] = useState("preciso"); // preciso (XLS-R pt-BR) | rapido
  const [descricao, setDescricao] = useState("");
  const [transcrever, setTranscrever] = useState(false);

  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState("");
  const [resultadoIA, setResultadoIA] = useState(null);
  const [resultadoContexto, setResultadoContexto] = useState(null);

  useEffect(() => {
    buscarStatusOnline()
      .then(setStatus)
      .catch(() => setStatus(null));
  }, []);

  const trocarSubmodo = (novo) => {
    setSubmodo(novo);
    setArquivo(null);
    setErro("");
    setResultadoIA(null);
    setResultadoContexto(null);
  };

  const executar = async () => {
    setErro("");
    setResultadoIA(null);
    setResultadoContexto(null);
    setCarregando(true);
    try {
      if (submodo === "video") {
        if (!arquivo) throw new Error("Selecione um vídeo ou imagem primeiro.");
        const res = await analisarVideoIAOnline(arquivo, { usarEnsemble });
        setResultadoIA(res);
      } else if (submodo === "audio") {
        if (!arquivo) throw new Error("Selecione um arquivo de áudio ou vídeo primeiro.");
        const res = await analisarAudioIAOnline(arquivo, { perfil: perfilAudio });
        setResultadoIA(res);
      } else {
        if (!descricao.trim() && !arquivo) {
          throw new Error("Digite o que o vídeo alega ou envie um arquivo.");
        }
        const res = await verificarContextoOnline({
          descricao,
          arquivo,
          transcreverAudio: transcrever,
        });
        setResultadoContexto(res);
      }
    } catch (err) {
      setErro(err?.message || "Falha ao executar a análise online.");
    } finally {
      setCarregando(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div className="lab-alerta-inline" role="note">
        <strong>Modo Experimental Online:</strong> combina modelos modernos do Hugging Face,
        busca reversa visual (Cloud Vision) e checagem de fatos (Google Fact Check + notícias).
        Na primeira execução de cada modelo há download para o cache local; nenhum arquivo
        enviado fica salvo em disco.
      </div>

      <div className="lab-abas" role="tablist" aria-label="Ferramentas experimentais online">
        <button
          type="button"
          role="tab"
          aria-selected={submodo === "video"}
          className={`lab-aba ${submodo === "video" ? "ativa" : ""}`}
          onClick={() => trocarSubmodo("video")}
        >
          Vídeo / Imagem por IA
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={submodo === "audio"}
          className={`lab-aba ${submodo === "audio" ? "ativa" : ""}`}
          onClick={() => trocarSubmodo("audio")}
        >
          Áudio por IA (voz sintética)
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={submodo === "contexto"}
          className={`lab-aba ${submodo === "contexto" ? "ativa" : ""}`}
          onClick={() => trocarSubmodo("contexto")}
        >
          Contexto na Internet
        </button>
      </div>

      <div className="lab-bloco">
        {submodo === "video" && (
          <>
            <p className="lab-bloco-titulo">
              Detectar indícios de vídeo ou imagem gerada por IA (
              {status?.video_ia_modelo || "Ateeqq/ai-vs-human-image-detector"})
            </p>
            <input
              type="file"
              accept="video/mp4,video/webm,image/jpeg,image/png,image/webp"
              onChange={(e) => setArquivo(e.target.files?.[0] || null)}
              disabled={carregando}
            />
            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "0.86rem" }}>
              <input
                type="checkbox"
                checked={usarEnsemble}
                onChange={(e) => setUsarEnsemble(e.target.checked)}
                disabled={carregando}
              />
              Dupla verificação (combina 2 modelos HF; se discordarem muito, marca Inconclusivo)
            </label>
          </>
        )}

        {submodo === "audio" && (
          <>
            <p className="lab-bloco-titulo">
              Detectar indícios de voz sintética / clonagem (com filtro automático de silêncio)
            </p>
            <p className="lab-opcao-desc" style={{ margin: 0 }}>
              Aceita WAV, MP3, OGG ou MP4 (o navegador extrai o áudio em WAV 16 kHz automaticamente).
            </p>
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap", fontSize: "0.86rem" }}>
              <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <input
                  type="radio"
                  name="perfilAudio"
                  value="preciso"
                  checked={perfilAudio === "preciso"}
                  onChange={() => setPerfilAudio("preciso")}
                  disabled={carregando}
                />
                Multilíngue pt-BR (XLS-R 300M — mais preciso)
              </label>
              <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <input
                  type="radio"
                  name="perfilAudio"
                  value="rapido"
                  checked={perfilAudio === "rapido"}
                  onChange={() => setPerfilAudio("rapido")}
                  disabled={carregando}
                />
                Leve e rápido (MelodyMachine)
              </label>
            </div>
            <input
              type="file"
              accept="audio/*,video/mp4,video/webm"
              onChange={(e) => setArquivo(e.target.files?.[0] || null)}
              disabled={carregando}
            />
          </>
        )}

        {submodo === "contexto" && (
          <>
            <p className="lab-bloco-titulo">
              Verificar se o vídeo foi tirado de contexto (busca reversa + Fact Check + notícias)
            </p>
            <label className="lab-opcao-desc" htmlFor="lab-contexto-desc">
              Descreva o que aparece ou a alegação do vídeo (opcional se enviar o arquivo):
            </label>
            <textarea
              id="lab-contexto-desc"
              rows={3}
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              placeholder="Ex.: Vídeo diz que ponte caiu hoje em Teresina..."
              disabled={carregando}
              style={{
                width: "100%",
                padding: "10px",
                borderRadius: "8px",
                border: "1px solid #cbd7e2",
                fontFamily: "inherit",
              }}
            />
            <input
              type="file"
              accept="video/mp4,video/webm,image/jpeg,image/png"
              onChange={(e) => setArquivo(e.target.files?.[0] || null)}
              disabled={carregando}
            />
            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "0.86rem" }}>
              <input
                type="checkbox"
                checked={transcrever}
                onChange={(e) => setTranscrever(e.target.checked)}
                disabled={carregando}
              />
              Transcrever fala do vídeo automaticamente ({status?.whisper_modelo || "whisper-base"})
            </label>
          </>
        )}

        <div className="lab-acoes" style={{ marginTop: 6 }}>
          <button
            type="button"
            className="lab-btn-primario"
            onClick={executar}
            disabled={carregando}
          >
            {carregando ? "Processando..." : "Executar análise online"}
          </button>
        </div>
      </div>

      {erro && (
        <div className="lab-alerta-inline" role="alert">
          {erro}
        </div>
      )}

      <CartaoResultadoIA resultado={resultadoIA} />

      {resultadoContexto && (
        <div className="lab-resultado" role="region" aria-live="polite">
          <h4 className="lab-estado-titulo">Resultado da busca de contexto</h4>
          <p className="lab-mensagem">{resultadoContexto.resumo}</p>

          {resultadoContexto.termo_pesquisado && (
            <p className="lab-opcao-desc" style={{ margin: 0 }}>
              <strong>Palavras-chave pesquisadas:</strong> {resultadoContexto.termo_pesquisado}
            </p>
          )}

          {resultadoContexto.entidades_visuais?.length > 0 && (
            <p className="lab-opcao-desc" style={{ margin: 0 }}>
              <strong>Entidades visuais identificadas na cena:</strong>{" "}
              {resultadoContexto.entidades_visuais.join(" · ")}
            </p>
          )}

          {resultadoContexto.transcricao_audio && (
            <div className="lab-o-que-fazer">
              <h5>Transcrição extraída do áudio</h5>
              <p style={{ margin: 0, fontSize: "0.9rem" }}>
                &ldquo;{resultadoContexto.transcricao_audio}&rdquo;
              </p>
            </div>
          )}

          {resultadoContexto.keyframes_preview?.length > 0 && (
            <div>
              <p className="lab-bloco-titulo" style={{ marginBottom: 6 }}>
                Cenas extraídas do vídeo
              </p>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {resultadoContexto.keyframes_preview.map((src, i) => (
                  <img
                    key={i}
                    src={src}
                    alt={`Cena extraída ${i + 1}`}
                    style={{ width: 120, borderRadius: 8, border: "1px solid #cbd7e2" }}
                  />
                ))}
              </div>
            </div>
          )}

          {resultadoContexto.busca_reversa_visual?.length > 0 && (
            <div className="lab-o-que-fazer">
              <h5>Onde essa cena já apareceu na internet (busca reversa visual)</h5>
              <ul>
                {resultadoContexto.busca_reversa_visual.map((p, idx) => (
                  <li key={idx}>
                    <a href={p.url} target="_blank" rel="noreferrer">
                      {p.titulo}
                    </a>{" "}
                    ({p.correspondencia})
                  </li>
                ))}
              </ul>
            </div>
          )}

          {resultadoContexto.checagens_fatos?.length > 0 && (
            <div className="lab-o-que-fazer">
              <h5>Checagens de fatos encontradas</h5>
              <ul>
                {resultadoContexto.checagens_fatos.map((c, idx) => (
                  <li key={idx}>
                    <strong>[{c.avaliacao}]</strong> {c.titulo} — {c.publicador} ({c.data}){" "}
                    {c.url && (
                      <a href={c.url} target="_blank" rel="noreferrer">
                        Abrir fonte
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {resultadoContexto.noticias_relacionadas?.length > 0 && (
            <div className="lab-o-que-fazer">
              <h5>Notícias e referências encontradas (verifique as datas)</h5>
              <ul>
                {resultadoContexto.noticias_relacionadas.map((n, idx) => (
                  <li key={idx}>
                    <a href={n.url} target="_blank" rel="noreferrer">
                      {n.titulo}
                    </a>{" "}
                    — {n.fonte} ({n.data})
                  </li>
                ))}
              </ul>
            </div>
          )}

          {resultadoContexto.fontes_externas_erro?.length > 0 && (
            <div className="lab-alerta-inline">
              {resultadoContexto.fontes_externas_erro.join(" | ")}
            </div>
          )}

          <div className="lab-o-que-fazer">
            <h5>O que fazer na vida real</h5>
            <ul>
              {(resultadoContexto.o_que_fazer || []).map((acao, idx) => (
                <li key={idx}>{acao}</li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
