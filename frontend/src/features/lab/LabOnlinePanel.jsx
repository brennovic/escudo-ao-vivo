import { useEffect, useRef, useState } from "react";
import { IconeGlobo, IconeMicrofone, IconeSparkles, IconeVideo } from "../../app/Icones";
import {
  analisarAudioIAOnline,
  analisarVideoIAOnline,
  buscarStatusOnline,
  verificarContextoOnline,
} from "./labOnlineApi";

const FLUXOS_ETAPAS = {
  video: {
    titulo: "Analisando vídeo / foto com IA",
    icone: "video",
    passos: [
      "Lendo arquivo e extraindo quadros",
      "Verificando nitidez e iluminação (gate)",
      "Executando modelo visual de IA no servidor",
      "Consolidando resultado final",
    ],
  },
  audio: {
    titulo: "Analisando voz sintética",
    icone: "audio",
    passos: [
      "Convertendo faixa de áudio para 16 kHz no navegador",
      "Removendo silêncios (VAD) e normalizando trechos de fala",
      "Rodando detector de voz sintética (1ª vez baixa o modelo)",
      "Calculando consenso entre os trechos",
    ],
  },
  contexto: {
    titulo: "Verificando fontes do que foi falado",
    icone: "contexto",
    passos: [
      "Preparando mídia e transcrevendo tudo que foi falado",
      "Pesquisando a fonte de cada afirmação no Gemini + Busca Google",
      "Cruzando Fact Check, YouTube, Notícias e Cloud Vision",
      "Organizando cada fala com seus links oficiais",
    ],
  },
};

export default function LabOnlinePanel({ onResultadoOnline, onProgressoOnline }) {
  const [submodo, setSubmodo] = useState("video"); // video | audio | contexto
  const [status, setStatus] = useState(null);
  const [arquivo, setArquivo] = useState(null);
  const [usarEnsemble, setUsarEnsemble] = useState(false);
  const [perfilAudio, setPerfilAudio] = useState("preciso");
  const [descricao, setDescricao] = useState("");
  const [transcrever, setTranscrever] = useState(true);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState("");
  const timersRef = useRef([]);

  const limparTimers = () => {
    timersRef.current.forEach((id) => clearTimeout(id));
    timersRef.current = [];
  };

  useEffect(() => {
    buscarStatusOnline().then(setStatus).catch(() => setStatus(null));
    return () => limparTimers();
  }, []);

  const trocarSubmodo = (novo) => {
    setSubmodo(novo);
    setArquivo(null);
    setErro("");
  };

  const executar = async () => {
    setErro("");
    limparTimers();

    if (submodo === "video" && !arquivo) {
      setErro("Escolha um vídeo ou imagem primeiro.");
      return;
    }
    if (submodo === "audio" && !arquivo) {
      setErro("Escolha um áudio ou vídeo primeiro.");
      return;
    }
    if (submodo === "contexto" && !descricao.trim() && !arquivo) {
      setErro("Descreva o vídeo ou anexe um arquivo.");
      return;
    }

    const fluxo = FLUXOS_ETAPAS[submodo];
    const atualizarProgresso = (etapa, pct, passo, detalhe = "") => {
      onProgressoOnline?.({
        ativo: true,
        submodo,
        icone: fluxo.icone,
        titulo: fluxo.titulo,
        etapa,
        detalhe,
        pct,
        passo,
        passos: fluxo.passos,
      });
    };

    setCarregando(true);
    atualizarProgresso(fluxo.passos[0], 15, 0, "Iniciando processamento...");

    // Etapas intermediárias enquanto aguarda a inferência no servidor
    timersRef.current.push(
      setTimeout(() => {
        atualizarProgresso(
          fluxo.passos[2],
          70,
          2,
          submodo === "audio"
            ? "Na primeira execução de um modelo novo, o download pode levar alguns segundos."
            : "Avaliando sinais no servidor local..."
        );
      }, 1800),
      setTimeout(() => {
        atualizarProgresso(
          fluxo.passos[3],
          88,
          3,
          "Quase pronto — finalizando a avaliação..."
        );
      }, 5200)
    );

    const onEtapa = ({ etapa, pct, passo }) => {
      atualizarProgresso(etapa, pct, passo);
    };

    try {
      if (submodo === "video") {
        const res = await analisarVideoIAOnline(arquivo, { usarEnsemble, onEtapa });
        onResultadoOnline?.({ tipo: "ia", dados: res });
      } else if (submodo === "audio") {
        const res = await analisarAudioIAOnline(arquivo, { perfil: perfilAudio, onEtapa });
        onResultadoOnline?.({ tipo: "ia", dados: res });
      } else {
        const res = await verificarContextoOnline({
          descricao,
          arquivo,
          transcreverAudio: transcrever,
          onEtapa,
        });
        onResultadoOnline?.({ tipo: "contexto", dados: res });
      }
    } catch (err) {
      setErro(err?.message || "Falha ao executar a análise online.");
    } finally {
      limparTimers();
      setCarregando(false);
      onProgressoOnline?.(null);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div className="lab-subpilulas" role="tablist" aria-label="Tipo de análise online">
        <button
          type="button"
          role="tab"
          aria-selected={submodo === "video"}
          className={`lab-subpilula${submodo === "video" ? " ativa" : ""}`}
          onClick={() => trocarSubmodo("video")}
        >
          <IconeVideo size={15} /> Vídeo / Foto IA
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={submodo === "audio"}
          className={`lab-subpilula${submodo === "audio" ? " ativa" : ""}`}
          onClick={() => trocarSubmodo("audio")}
        >
          <IconeMicrofone size={15} /> Voz Sintética
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={submodo === "contexto"}
          className={`lab-subpilula${submodo === "contexto" ? " ativa" : ""}`}
          onClick={() => trocarSubmodo("contexto")}
        >
          <IconeGlobo size={15} /> Contexto na Internet
        </button>
      </div>

      {submodo === "video" && (
        <>
          <label className="lab-upload">
            <input
              type="file"
              accept="video/mp4,video/webm,image/jpeg,image/png,image/webp"
              onChange={(e) => setArquivo(e.target.files?.[0] || null)}
              disabled={carregando}
            />
            <span className="lab-upload-titulo">
              {arquivo ? arquivo.name : "Clique para enviar um vídeo ou imagem"}
            </span>
            <span className="lab-upload-sub">MP4, WebM, JPG ou PNG · Nenhum arquivo salvo</span>
          </label>

          <label className="lab-check">
            <input
              type="checkbox"
              checked={usarEnsemble}
              onChange={(e) => setUsarEnsemble(e.target.checked)}
              disabled={carregando}
            />
            Dupla verificação (2 modelos HF — mais rigoroso)
          </label>
        </>
      )}

      {submodo === "audio" && (
        <>
          <label className="lab-upload">
            <input
              type="file"
              accept="audio/*,video/mp4,video/webm"
              onChange={(e) => setArquivo(e.target.files?.[0] || null)}
              disabled={carregando}
            />
            <span className="lab-upload-titulo">
              {arquivo ? arquivo.name : "Clique para enviar um áudio ou vídeo"}
            </span>
            <span className="lab-upload-sub">WAV, MP3, OGG ou MP4 · Remove silêncio automaticamente</span>
          </label>

          <div className="lab-subpilulas">
            <button
              type="button"
              className={`lab-subpilula${perfilAudio === "preciso" ? " ativa" : ""}`}
              onClick={() => setPerfilAudio("preciso")}
              disabled={carregando}
            >
              WavLM Moderno (ASVspoof5)
            </button>
            <button
              type="button"
              className={`lab-subpilula${perfilAudio === "rapido" ? " ativa" : ""}`}
              onClick={() => setPerfilAudio("rapido")}
              disabled={carregando}
            >
              Clássico rápido (MelodyMachine)
            </button>
          </div>
        </>
      )}

      {submodo === "contexto" && (
        <>
          <textarea
            className="lab-textarea"
            rows={2}
            value={descricao}
            onChange={(e) => setDescricao(e.target.value)}
            placeholder="O que o vídeo ou a legenda afirma? Ex.: Ponte caiu em Teresina..."
            disabled={carregando}
          />
          <label className="lab-upload">
            <input
              type="file"
              accept="video/mp4,video/webm,audio/*,image/jpeg,image/png,image/webp"
              onChange={(e) => setArquivo(e.target.files?.[0] || null)}
              disabled={carregando}
            />
            <span className="lab-upload-titulo">
              {arquivo ? arquivo.name : "Anexar vídeo, áudio ou imagem (opcional)"}
            </span>
            <span className="lab-upload-sub">
              {[
                status?.gemini_configurado ? "Gemini + Busca Google" : null,
                status?.youtube_configurado ? "YouTube" : null,
                status?.google_vision_configurado ? "Cloud Vision" : null,
                "Fact Check",
                "Notícias",
                "Whisper",
              ]
                .filter(Boolean)
                .join(" + ")}
            </span>
          </label>
          {arquivo && (
            <label className="lab-check">
              <input
                type="checkbox"
                checked={transcrever}
                onChange={(e) => setTranscrever(e.target.checked)}
                disabled={carregando}
              />
              Transcrever fala do vídeo automaticamente
            </label>
          )}
        </>
      )}

      {erro && <div className="lab-alerta-inline" role="alert">{erro}</div>}

      <button
        type="button"
        className="lab-btn-analisar"
        onClick={executar}
        disabled={carregando}
      >
        {carregando ? "Processando..." : <><IconeSparkles size={16} /> Analisar agora</>}
      </button>
    </div>
  );
}
