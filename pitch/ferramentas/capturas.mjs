// Recortes das telas reais do protótipo para o pitch (Chrome headless via CDP, sem dependências).
// Pré-requisito: site em http://localhost:4173 (VITE_LAB_URL=http://127.0.0.1:8001) e backend
// com GEMINI_API_KEY em :8001 — configs "veraz-dev-detetive" e "veraz-backend-8001" do .claude/launch.json.
// Uso (na raiz do repo): node pitch/ferramentas/capturas.mjs [pastaSaida]
//
// Larguras pensadas para o slide mostrar a captura em escala >= 1,0 (texto no tamanho do app):
// 420 px para as 3 colunas do slide 3; 700–760 px para as 2 colunas dos slides 4 e 5.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const SAIDA = process.argv[2] ?? "pitch/capturas";
const BASE = process.env.VERAZ_URL ?? "http://localhost:4173/";
const PORTA = 9341;
const CHROME = [process.env.CHROME_PATH, "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "/usr/bin/google-chrome", "/usr/bin/chromium"]
  .filter(Boolean).find((c) => existsSync(c));
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${PORTA}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "veraz-cap-"))}`,
  "--no-first-run", "--disable-gpu", "--hide-scrollbars", "about:blank"], { stdio: "ignore" });

let ws; let id = 0; const pend = new Map();
const cdp = (method, params = {}) => new Promise((res) => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
async function js(expr) {
  const r = await cdp("Runtime.evaluate", { expression: `(async () => { ${expr} })()`, awaitPromise: true, returnByValue: true });
  if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 300));
  return r.result?.result?.value;
}
const AJUDA = `
  const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
  const botao = (t) => [...document.querySelectorAll("button, a")].find((b) => b.textContent.replace(/\\s+/g, " ").includes(t));
  const clicar = async (t) => { const b = botao(t); if (!b) throw new Error("sem botão: " + t); b.click(); await esperar(350); };
  const soltar = () => { const c = document.querySelector(".detetive__conversa"); if (c) { c.style.maxHeight = "none"; c.style.overflow = "visible"; } };
  const aguardarResposta = async () => { for (let i = 0; i < 160 && !document.querySelector(".detetive__resposta, .detetive__falha"); i++) await esperar(500); await esperar(500);
    if (document.querySelector(".detetive__falha")) throw new Error("Detetive sem servidor: suba o backend em :8001"); };
`;
const tamanho = (w, h) => cdp("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 2, mobile: w < 600 });
async function ir(hash) { await cdp("Page.navigate", { url: `${BASE}#/${hash}` }); await espera(1800); }
async function foto(nome, seletor, pad = 0) {
  const r = await js(`const e = document.querySelector(${JSON.stringify(seletor)}); if (!e) return null; e.scrollIntoView({ block: "start" });
    await new Promise((r) => setTimeout(r, 300)); const b = e.getBoundingClientRect(); return { x: b.left + scrollX, y: b.top + scrollY, w: b.width, h: b.height };`);
  if (!r) throw new Error(`sem elemento ${seletor}`);
  const shot = await cdp("Page.captureScreenshot", { format: "png", captureBeyondViewport: true,
    clip: { x: Math.max(0, r.x - pad), y: Math.max(0, r.y - pad), width: r.w + pad * 2, height: r.h + pad * 2, scale: 1 } });
  writeFileSync(join(SAIDA, nome), Buffer.from(shot.result.data, "base64"));
  console.log(`✓ ${nome} ${Math.round(r.w + pad * 2)}×${Math.round(r.h + pad * 2)} (CSS px)`);
}

try {
  let alvo;
  for (let i = 0; i < 60 && !alvo; i++) { try { alvo = (await (await fetch(`http://127.0.0.1:${PORTA}/json/list`)).json()).find((t) => t.type === "page"); } catch { await espera(250); } }
  ws = new WebSocket(alvo.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  ws.addEventListener("message", (ev) => { const m = JSON.parse(ev.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } });
  await cdp("Page.enable"); await cdp("Runtime.enable");

  // ---- Slide 3 (colunas estreitas, 420 px) ----
  await tamanho(420, 900);
  await ir("trilha");
  await foto("recorte-trilha-cartao.png", ".cartao-ia", 10);

  await ir("missao");
  await js(`${AJUDA} await clicar("Mãe ou pai"); await clicar("Professor(a)");
    for (const s of [".missao__circulo details", ".missao__circulo .missao__nota"]) document.querySelector(s).style.display = "none"; return 1;`);
  await foto("recorte-circulo.png", ".missao__circulo", 4);

  await ir("checar");
  await js(`${AJUDA} soltar(); await clicar("E-mail de vaga com taxa"); await aguardarResposta();
    [...document.querySelector(".detetive__resposta").children].forEach((c, i) => { if (i > 1) c.style.display = "none"; }); return 1;`);
  await foto("recorte-veredito-resumo.png", ".detetive__resposta", 8);

  // ---- Slide 5 (colunas médias, 700 px) ----
  await tamanho(700, 1000);
  await ir("checar");
  await js(`${AJUDA} const limpar = botao("Limpar conversa"); if (limpar) { limpar.click(); await esperar(400); }
    soltar(); await clicar("Print sem o e-mail"); await aguardarResposta(); return 1;`);
  await foto("recorte-pergunta.png", ".detetive__bloco--pergunta", 6);
  await js(`${AJUDA} await clicar("Limpar conversa"); soltar(); await clicar("E-mail de vaga com taxa"); await aguardarResposta();
    document.querySelector(".detetive__investigacao").open = true; await esperar(200);
    [...document.querySelectorAll(".detetive__tabela tbody tr")].slice(3).forEach((tr) => (tr.style.display = "none")); return 1;`);
  await foto("recorte-banner.png", ".detetive__banner", 4);
  await foto("recorte-tabela.png", ".detetive__tabela-wrap", 2);

  // ---- Slide 4 (coluna larga, 760 px) ----
  await tamanho(760, 1000);
  await ir("trilha");
  await js(`${AJUDA} document.querySelectorAll(".trilha-mapa__passo")[2].click();
    for (let i = 0; i < 40 && !document.querySelector(".quiz__opcao"); i++) await esperar(150);
    [...document.querySelectorAll(".quiz__opcao")].find((b) => /número antigo/.test(b.textContent)).click(); await esperar(300);
    await clicar("Próxima conversa");
    [...document.querySelectorAll(".quiz__opcao")].find((b) => /E-mail de Gmail/.test(b.textContent)).click(); await esperar(400); return 1;`);
  await foto("recorte-simulador.png", ".simulador", 6);
} catch (e) {
  console.error("ERRO", e.message);
  process.exitCode = 1;
} finally {
  try { ws?.close(); } catch {}
  chrome.kill();
}
