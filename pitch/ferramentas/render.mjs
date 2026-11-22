// PDF do pitch + verificações de legibilidade (Chrome headless via CDP, sem dependências).
// Uso (na raiz do repo): node pitch/ferramentas/render.mjs [--previas <pasta>]
// Sai com código 1 se algum slide transbordar, tiver texto < 18 px (fora de fonte/página/etiqueta)
// ou mostrar captura em escala < 1,0 do tamanho do app (as PNGs são 2×).
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const HTML = resolve("pitch/slides.html");
const PDF = resolve("pitch/veraz-jovem.pdf");
const iPrev = process.argv.indexOf("--previas");
const PREVIAS = iPrev > 0 ? process.argv[iPrev + 1] : null;
const CHROME = [process.env.CHROME_PATH, "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "/usr/bin/google-chrome", "/usr/bin/chromium"]
  .filter(Boolean).find((c) => existsSync(c));
const PORTA = 9342;
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${PORTA}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "veraz-pdf-"))}`,
  "--no-first-run", "--disable-gpu", "--hide-scrollbars", "--allow-file-access-from-files", "about:blank"], { stdio: "ignore" });
let ws; let id = 0; const pend = new Map();
const cdp = (method, params = {}) => new Promise((res) => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });

const VERIFICA = `JSON.stringify([...document.querySelectorAll('.slide')].map((s) => {
  const b = s.getBoundingClientRect();
  const fora = (e) => e.closest('.pg, .src, .crit, .real');
  const transborda = [...s.querySelectorAll('*')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && !fora(e) && (r.bottom > b.bottom - 1 || r.right > b.right - 1); }).map((e) => e.className || e.tagName).slice(0, 4);
  const pequeno = [...s.querySelectorAll('*')].filter((e) => !fora(e) && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 18).map((e) => (e.className || e.tagName) + '=' + getComputedStyle(e).fontSize).slice(0, 4);
  const capturas = [...s.querySelectorAll('.shot img')].map((i) => ({ src: i.getAttribute('src'), escala: +(Math.min(i.getBoundingClientRect().width / (i.naturalWidth / 2), i.getBoundingClientRect().height / (i.naturalHeight / 2))).toFixed(2) })).filter((c) => c.escala < 1);
  return { y: b.top + scrollY, transborda, pequeno, capturas };
}))`;

let falhas = 0;
try {
  let alvo;
  for (let i = 0; i < 60 && !alvo; i++) { try { alvo = (await (await fetch(`http://127.0.0.1:${PORTA}/json/list`)).json()).find((t) => t.type === "page"); } catch { await espera(250); } }
  ws = new WebSocket(alvo.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  ws.addEventListener("message", (ev) => { const m = JSON.parse(ev.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } });
  await cdp("Page.enable"); await cdp("Runtime.enable");
  await cdp("Emulation.setDeviceMetricsOverride", { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false });
  await cdp("Page.navigate", { url: pathToFileURL(HTML).href });
  await espera(2500);
  const slides = JSON.parse((await cdp("Runtime.evaluate", { expression: VERIFICA, returnByValue: true })).result.result.value);
  for (const [i, s] of slides.entries()) {
    const problemas = [];
    if (s.transborda.length) problemas.push(`transborda: ${s.transborda.join(", ")}`);
    if (s.pequeno.length) problemas.push(`texto < 18px: ${s.pequeno.join(", ")}`);
    if (s.capturas.length) problemas.push(`captura ilegível: ${s.capturas.map((c) => `${c.src} ×${c.escala}`).join(", ")}`);
    falhas += problemas.length ? 1 : 0;
    console.log(`slide ${i + 1}: ${problemas.length ? "✗ " + problemas.join(" | ") : "✓"}`);
    if (PREVIAS) {
      const shot = await cdp("Page.captureScreenshot", { format: "png", captureBeyondViewport: true, clip: { x: 0, y: s.y, width: 1600, height: 900, scale: 0.6 } });
      writeFileSync(join(PREVIAS, `slide-${i + 1}.png`), Buffer.from(shot.result.data, "base64"));
    }
  }
  const p = await cdp("Page.printToPDF", { printBackground: true, preferCSSPageSize: true, marginTop: 0, marginBottom: 0, marginLeft: 0, marginRight: 0 });
  writeFileSync(PDF, Buffer.from(p.result.data, "base64"));
  console.log(`PDF: ${PDF}`);
} finally {
  try { ws?.close(); } catch {}
  chrome.kill();
}
process.exitCode = falhas ? 1 : 0;
