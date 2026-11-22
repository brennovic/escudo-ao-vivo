// Cliente do Detetive Veraz (POST /api/v1/detetive/conversar no servidor local).
// A conversa (histórico + contexto) vive só na memória da página: nada vai para o localStorage.
import { LAB_BASE_URL } from "../lab/labApi";

export const LIMITE_IMAGEM_BYTES = 8 * 1024 * 1024;
const TEMPO_MAXIMO_MS = 90_000;

async function lerErro(res) {
  try {
    const data = await res.json();
    if (typeof data?.detail === "string") return data.detail;
  } catch {
    // corpo não era JSON
  }
  return `O servidor respondeu HTTP ${res.status}.`;
}

/** Reduz prints muito grandes para ~1600 px (mais rápido e gasta menos cota). */
export async function prepararImagem(arquivo) {
  if (!arquivo) return null;
  if (arquivo.size <= 1.5 * 1024 * 1024 || typeof createImageBitmap !== "function") return arquivo;
  try {
    const bitmap = await createImageBitmap(arquivo);
    const escala = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * escala);
    canvas.height = Math.round(bitmap.height * escala);
    const ctx = canvas.getContext("2d");
    if (!ctx) return arquivo;
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((ok) => canvas.toBlob(ok, "image/jpeg", 0.86));
    return blob ? new File([blob], "print.jpg", { type: "image/jpeg" }) : arquivo;
  } catch {
    return arquivo;
  }
}

/**
 * @param {{ mensagem: string, imagem?: File|null, historico: {papel:string,texto:string}[], contexto?: object, signal?: AbortSignal }} p
 */
export async function conversarDetetive({ mensagem, imagem, historico = [], contexto = {}, signal }) {
  const form = new FormData();
  form.append("mensagem", mensagem || "");
  form.append("historico_json", JSON.stringify(historico.slice(-12)));
  form.append("contexto_json", JSON.stringify(contexto || {}));
  if (imagem) form.append("imagem", imagem, imagem.name || "print.png");

  const controle = new AbortController();
  const timer = setTimeout(() => controle.abort(), TEMPO_MAXIMO_MS);
  signal?.addEventListener("abort", () => controle.abort(), { once: true });
  try {
    const res = await fetch(`${LAB_BASE_URL}/api/v1/detetive/conversar`, {
      method: "POST",
      body: form,
      signal: controle.signal,
    });
    if (!res.ok) {
      const erro = new Error(await lerErro(res));
      erro.http = res.status;
      throw erro;
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

/** Texto curto de um turno do Detetive para mandar de volta como histórico. */
export function resumoDoTurno(r) {
  if (!r) return "";
  const partes = [r.resumo];
  if (r.veredito) partes.push(`Veredito parcial: ${r.veredito}.`);
  if (r.perguntas_usuario?.length) partes.push(`Perguntei: ${r.perguntas_usuario.join(" ")}`);
  return partes.filter(Boolean).join(" ").slice(0, 1800);
}
