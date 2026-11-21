import { createRoot } from "react-dom/client";
import App from "./App";
import "./app/tema.css";
import { aplicarPreferencias, carregarPreferencias } from "./app/preferencias";

// Letra e contraste antes do primeiro desenho, para a tela não "pular".
aplicarPreferencias(carregarPreferencias());

createRoot(document.getElementById("root")).render(<App />);

// PWA (VJ-33): só no build de produção (no `npm run dev` atrapalharia o recarregamento).
// A versão na URL faz o navegador trocar o service worker a cada build.
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register(`/sw.js?v=${__VERSAO_BUILD__}`)
      .catch((erro) => console.warn("[Veraz Jovem] modo sem internet indisponível:", erro));
  });
}
