// Cliente HTTP do laboratório didático de IA (apenas 127.0.0.1 local).

export const LAB_BASE_URL = (
  import.meta.env.VITE_LAB_URL ?? "http://127.0.0.1:8000"
).replace(/\/+$/, "");

async function fetchComTimeout(url, options = {}, timeoutMs = 4000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const sinalExterno = options.signal;

  const abortar = () => controller.abort();
  if (sinalExterno) {
    if (sinalExterno.aborted) {
      clearTimeout(timer);
      throw new DOMException("Requisição cancelada.", "AbortError");
    }
    sinalExterno.addEventListener("abort", abortar, { once: true });
  }

  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
    if (sinalExterno) {
      sinalExterno.removeEventListener("abort", abortar);
    }
  }
}

export async function buscarSaude(signal) {
  const res = await fetchComTimeout(`${LAB_BASE_URL}/api/v1/health`, { signal }, 3500);
  if (!res.ok) {
    throw new Error(`Servidor respondeu HTTP ${res.status}`);
  }
  return res.json();
}

export async function listarAmostras(signal) {
  const res = await fetchComTimeout(`${LAB_BASE_URL}/api/v1/lab/amostras`, { signal }, 4000);
  if (!res.ok) {
    throw new Error(`Erro ao carregar amostras (HTTP ${res.status})`);
  }
  return res.json();
}

export async function analisarAmostra({ amostra_id, transformacao, quadros }, signal) {
  const res = await fetchComTimeout(
    `${LAB_BASE_URL}/api/v1/lab/analisar`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ amostra_id, transformacao, quadros }),
      signal,
    },
    20000
  );
  if (!res.ok) {
    let detalhe = `HTTP ${res.status}`;
    try {
      const errJson = await res.json();
      if (errJson?.detail) {
        detalhe = typeof errJson.detail === "string" ? errJson.detail : JSON.stringify(errJson.detail);
      }
    } catch {
      // ignora erro de parse
    }
    throw new Error(detalhe);
  }
  return res.json();
}

export function urlMidiaAmostra(arquivo) {
  if (!arquivo) return "";
  if (arquivo.startsWith("http://") || arquivo.startsWith("https://")) {
    return arquivo;
  }
  const caminho = arquivo.startsWith("/") ? arquivo : `/${arquivo}`;
  return `${LAB_BASE_URL}${caminho}`;
}
