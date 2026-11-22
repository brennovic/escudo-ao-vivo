// Gera os PNGs do ícone do app a partir dos SVGs (Chrome headless via CDP, sem dependências).
// Uso (em frontend/): node scripts/gerar-icones.mjs [--previa <arquivo.png>]
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const PASTA = fileURLToPath(new URL("../public/icons/", import.meta.url));
const ALVOS = [
  { svg: "icone.svg", png: "icone-192.png", px: 192, transparente: true },
  { svg: "icone.svg", png: "icone-512.png", px: 512, transparente: true },
  { svg: "icone-maskable.svg", png: "icone-maskable-512.png", px: 512, transparente: false },
  { svg: "icone-maskable.svg", png: "apple-touch-180.png", px: 180, transparente: false },
];
const iPrevia = process.argv.indexOf("--previa");
const PREVIA = iPrevia > 0 ? process.argv[iPrevia + 1] : null;

const CHROME = [process.env.CHROME_PATH, "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "/usr/bin/google-chrome", "/usr/bin/chromium"]
  .filter(Boolean).find((c) => existsSync(c));
const PORTA = 9343;
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${PORTA}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "veraz-icone-"))}`,
  "--no-first-run", "--disable-gpu", "--hide-scrollbars", "about:blank"], { stdio: "ignore" });
let ws; let id = 0; const pend = new Map();
const cdp = (method, params = {}) => new Promise((res) => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
const dataUrl = (svg) => `data:image/svg+xml;base64,${Buffer.from(readFileSync(join(PASTA, svg))).toString("base64")}`;

async function pintar(html, largura, altura, transparente) {
  await cdp("Emulation.setDeviceMetricsOverride", { width: largura, height: altura, deviceScaleFactor: 1, mobile: false });
  await cdp("Emulation.setDefaultBackgroundColorOverride", { color: transparente ? { r: 0, g: 0, b: 0, a: 0 } : { r: 255, g: 255, b: 255, a: 1 } });
  await cdp("Page.navigate", { url: `data:text/html;base64,${Buffer.from(html).toString("base64")}` });
  await espera(600);
  const r = await cdp("Page.captureScreenshot", { format: "png", clip: { x: 0, y: 0, width: largura, height: altura, scale: 1 } });
  return Buffer.from(r.result.data, "base64");
}

try {
  let alvo;
  for (let i = 0; i < 60 && !alvo; i++) { try { alvo = (await (await fetch(`http://127.0.0.1:${PORTA}/json/list`)).json()).find((t) => t.type === "page"); } catch { await espera(250); } }
  ws = new WebSocket(alvo.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  ws.addEventListener("message", (ev) => { const m = JSON.parse(ev.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } });
  await cdp("Page.enable");

  for (const a of ALVOS) {
    const html = `<html><body style="margin:0;background:transparent"><img src="${dataUrl(a.svg)}" width="${a.px}" height="${a.px}" style="display:block"></body></html>`;
    writeFileSync(join(PASTA, a.png), await pintar(html, a.px, a.px, a.transparente));
    console.log(`✓ ${a.png} (${a.px}px)`);
  }

  if (PREVIA) {
    // Folha de conferência: ícone em vários tamanhos, máscara circular e a marca no topo claro.
    const icone = dataUrl("icone.svg");
    const mask = dataUrl("icone-maskable.svg");
    const html = `<html><body style="margin:0;font-family:Segoe UI,sans-serif;background:#f3f5fc;padding:24px">
      <div style="display:flex;gap:28px;align-items:flex-end">
        ${[16, 24, 32, 48, 64, 128, 192].map((s) => `<div style="text-align:center;font-size:12px;color:#586580"><img src="${icone}" width="${s}" height="${s}"><br>${s}px</div>`).join("")}
        <div style="text-align:center;font-size:12px;color:#586580"><img src="${mask}" width="128" height="128" style="border-radius:50%"><br>maskable (círculo)</div>
      </div>
      <div style="margin-top:28px;display:flex;gap:24px">
        <div style="background:#fff;padding:14px 20px;border-radius:12px;display:flex;align-items:center;gap:10px;font-weight:800;font-size:22px;color:#141c38">
          <img src="${icone}" width="40" height="40"> Veraz <span style="color:#4632d6">Jovem</span></div>
        <div style="background:#141c38;padding:14px 20px;border-radius:12px;display:flex;align-items:center;gap:10px;font-weight:800;font-size:22px;color:#fff">
          <img src="${icone}" width="40" height="40"> Veraz <span style="color:#f7c948">Jovem</span></div>
      </div></body></html>`;
    writeFileSync(PREVIA, await pintar(html, 1000, 330, false));
    console.log(`✓ prévia: ${PREVIA}`);
  }
} finally {
  try { ws?.close(); } catch {}
  chrome.kill();
}
