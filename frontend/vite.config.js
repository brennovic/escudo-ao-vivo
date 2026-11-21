import { readdirSync } from "node:fs";
import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Versão do build: muda a URL do service worker (/sw.js?v=...) e o nome do cache a cada build.
const VERSAO_BUILD = Date.now().toString(36);

function listarArquivos(pasta, prefixo = "") {
  let arquivos = [];
  let entradas = [];
  try {
    entradas = readdirSync(pasta, { withFileTypes: true });
  } catch {
    return arquivos;
  }
  for (const e of entradas) {
    const relativo = prefixo ? `${prefixo}/${e.name}` : e.name;
    if (e.isDirectory()) arquivos = arquivos.concat(listarArquivos(path.join(pasta, e.name), relativo));
    else arquivos.push(relativo);
  }
  return arquivos;
}

/**
 * PWA (VJ-33): gera dist/precache.json com tudo o que o service worker deve guardar para
 * abrir sem rede — arquivos do build (com hash) + public/ (manifest, ícones, mediapipe/).
 */
function precachePwa() {
  let pastaPublica = "";
  return {
    name: "veraz-precache",
    apply: "build",
    configResolved(config) {
      pastaPublica = config.publicDir;
    },
    generateBundle(_opcoes, bundle) {
      const doBuild = Object.keys(bundle);
      const publicos = listarArquivos(pastaPublica).filter((f) => f !== "sw.js" && !f.endsWith(".md"));
      const arquivos = [...new Set(["./", "index.html", ...doBuild, ...publicos])].filter((f) => f !== "precache.json");
      this.emitFile({
        type: "asset",
        fileName: "precache.json",
        source: JSON.stringify({ versao: VERSAO_BUILD, arquivos }, null, 1),
      });
    },
  };
}

/**
 * Segurança (Q5): política de conteúdo só no build (no `npm run dev` o HMR do Vite precisa de mais).
 * O app só fala com ele mesmo e com o laboratório local (127.0.0.1:8000). 'wasm-unsafe-eval'
 * permite o WebAssembly do MediaPipe sem liberar eval de JavaScript.
 */
const LAB = "http://127.0.0.1:8000 http://localhost:8000";
export const POLITICA_CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${LAB}`,
  `media-src 'self' blob: ${LAB}`,
  `connect-src 'self' ${LAB}`,
  "worker-src 'self' blob:",
  "font-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");

function segurancaNoBuild() {
  return {
    name: "veraz-csp",
    apply: "build",
    transformIndexHtml(html) {
      const metas =
        `<meta http-equiv="Content-Security-Policy" content="${POLITICA_CSP}" />\n` +
        `    <meta name="referrer" content="no-referrer" />\n    `;
      return html.replace(/(<meta charset="UTF-8" \/>\s*)/, `$1${metas}`);
    },
  };
}

export default defineConfig({
  plugins: [react(), precachePwa(), segurancaNoBuild()],
  define: { __VERSAO_BUILD__: JSON.stringify(VERSAO_BUILD) },
  // Vitest: os motores (antigolpe, mentoria) e o progresso são JS puro, sem DOM.
  test: { environment: "node" },
});
