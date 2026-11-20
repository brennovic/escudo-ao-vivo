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

export default defineConfig({
  plugins: [react(), precachePwa()],
  define: { __VERSAO_BUILD__: JSON.stringify(VERSAO_BUILD) },
  // Vitest: os motores (antigolpe, mentoria) e o progresso são JS puro, sem DOM.
  test: { environment: "node" },
});
