// Cliente HTTP do modo experimental online (/api/v1/lab/online/*).
import { LAB_BASE_URL } from "./labApi";

function codificarWavMono16k(float32Samples, sampleRate) {
  const numSamples = float32Samples.length;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const escreverStr = (offset, str) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  escreverStr(0, "RIFF");
  view.setUint32(4, 36 + numSamples * 2, true);
  escreverStr(8, "WAVE");
  escreverStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  escreverStr(36, "data");
  view.setUint32(40, numSamples * 2, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const s = Math.max(-1, Math.min(1, float32Samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }
  return new Blob([buffer], { type: "audio/wav" });
}

/**
 * Extrai e converte áudio (de WAV, MP3, OGG ou faixa de MP4/WebM) para WAV mono 16 kHz
 * direto no navegador via Web Audio API — elimina a dependência de ffmpeg no Windows.
 */
export async function tentarConverterParaWav16k(arquivo) {
  if (!arquivo) return null;
  if (arquivo.name.toLowerCase().endsWith(".wav")) return arquivo;
  if (typeof AudioContext === "undefined" && typeof webkitAudioContext === "undefined") {
    return null;
  }
  try {
    const arrayBuffer = await arquivo.arrayBuffer();
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const ctx = new AudioCtx();
    const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
    await ctx.close();

    const duracao = Math.min(decoded.duration, 90);
    const length = Math.max(1, Math.floor(duracao * 16000));
    const offline = new OfflineAudioContext(1, length, 16000);
    const source = offline.createBufferSource();
    source.buffer = decoded;
    source.connect(offline.destination);
    source.start(0);
    const rendered = await offline.startRendering();
    const blob = codificarWavMono16k(rendered.getChannelData(0), 16000);
    return new File([blob], "audio_extraido.wav", { type: "audio/wav" });
  } catch {
    return null;
  }
}

async function lerErro(res) {
  try {
    const data = await res.json();
    if (data?.detail) {
      return typeof data.detail === "string" ? data.detail : JSON.stringify(data.detail);
    }
  } catch {
    // ignora erro de parse
  }
  return `HTTP ${res.status}`;
}

export async function buscarStatusOnline() {
  const res = await fetch(`${LAB_BASE_URL}/api/v1/lab/online/status`);
  if (!res.ok) throw new Error(await lerErro(res));
  return res.json();
}

export async function analisarVideoIAOnline(
  arquivo,
  { usarEnsemble = false, onEtapa } = {}
) {
  onEtapa?.({
    etapa: "Preparando vídeo/imagem para envio...",
    pct: 20,
    passo: 0,
  });
  const form = new FormData();
  form.append("arquivo", arquivo);
  form.append("usar_ensemble", usarEnsemble ? "true" : "false");
  onEtapa?.({
    etapa: usarEnsemble
      ? "Enviando para dupla verificação (2 modelos de IA)..."
      : "Enviando quadros para o detector visual de IA...",
    pct: 45,
    passo: 1,
  });
  const res = await fetch(`${LAB_BASE_URL}/api/v1/lab/online/analisar-video-ia`, {
    method: "POST",
    body: form,
  });
  if (!res.ok) throw new Error(await lerErro(res));
  return res.json();
}

export async function analisarAudioIAOnline(
  arquivo,
  { perfil = "preciso", onEtapa } = {}
) {
  onEtapa?.({
    etapa: "Extraindo e convertendo faixa de áudio para 16 kHz no navegador...",
    pct: 20,
    passo: 0,
  });
  const wavConvertido = await tentarConverterParaWav16k(arquivo);
  const form = new FormData();
  form.append("arquivo", wavConvertido || arquivo);
  form.append("perfil", perfil === "rapido" ? "rapido" : "preciso");
  onEtapa?.({
    etapa: "Enviando áudio para o servidor (removendo silêncios e normalizando fala)...",
    pct: 48,
    passo: 1,
  });
  const res = await fetch(`${LAB_BASE_URL}/api/v1/lab/online/analisar-audio-ia`, {
    method: "POST",
    body: form,
  });
  if (!res.ok) throw new Error(await lerErro(res));
  return res.json();
}

export async function verificarContextoOnline({
  descricao,
  arquivo,
  transcreverAudio,
  onEtapa,
}) {
  const form = new FormData();
  form.append("descricao", descricao || "");
  form.append("transcrever_audio", transcreverAudio ? "true" : "false");
  if (arquivo) {
    form.append("arquivo", arquivo);
    // Se transcrição estiver ativada, extrai o WAV 16 kHz no navegador para funcionar sem ffmpeg
    if (transcreverAudio) {
      onEtapa?.({
        etapa: "Extraindo áudio do vídeo no navegador para transcrição (Whisper)...",
        pct: 22,
        passo: 0,
      });
      const wavExtraido = await tentarConverterParaWav16k(arquivo);
      if (wavExtraido) {
        form.append("audio_wav", wavExtraido);
      }
    }
  }
  onEtapa?.({
    etapa: "Consultando Google Fact Check, Google Notícias e Wikipédia...",
    pct: 50,
    passo: 1,
  });
  const res = await fetch(`${LAB_BASE_URL}/api/v1/lab/online/verificar-contexto`, {
    method: "POST",
    body: form,
  });
  if (!res.ok) throw new Error(await lerErro(res));
  return res.json();
}
