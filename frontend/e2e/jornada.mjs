// Teste ponta a ponta da jornada (Q1 / checklist do E7), sem dependências: Chrome headless via CDP.
// Uso: npm run e2e  (faz o build, sobe `vite preview` na porta 4180 e roda o roteiro).
// Variáveis: CHROME_PATH (caminho do Chrome/Edge), E2E_MANTER_ABERTO=1 (não fecha o preview no fim).
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const PORTA_APP = 4180;
const PORTA_CDP = 9334;
const BASE = `http://localhost:${PORTA_APP}/`;
const LARGURA = 360;
const ROTAS = {
  inicio: "Início",
  trilha: "Aprender: Trilha Guiada",
  checar: "Checar Agora: Detetive IA",
  missao: "Proteger: Missão Família",
  guardiao: "Selo Guardião",
  "seus-dados": "Seus dados",
};

const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const resultados = [];
function confere(nome, ok, detalhe = "") {
  resultados.push({ nome, ok: Boolean(ok), detalhe });
  console.log(`${ok ? "✓" : "✗"} ${nome}${!ok && detalhe ? ` — ${detalhe}` : ""}`);
}

function acharChrome() {
  const candidatos = [
    process.env.CHROME_PATH,
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ].filter(Boolean);
  const achado = candidatos.find((c) => existsSync(c));
  if (!achado) throw new Error("Chrome/Edge não encontrado. Defina CHROME_PATH.");
  return achado;
}

async function esperarUrl(url, tentativas = 80) {
  for (let i = 0; i < tentativas; i++) {
    try {
      const r = await fetch(url);
      if (r.ok) return r;
    } catch {
      // ainda subindo
    }
    await espera(250);
  }
  throw new Error(`não respondeu: ${url}`);
}

// ---------- sobe o preview e o Chrome ----------
const preview = spawn(process.execPath, [join(RAIZ, "node_modules/vite/bin/vite.js"), "preview", "--port", String(PORTA_APP), "--strictPort"], {
  cwd: RAIZ,
  stdio: "ignore",
});
const perfil = mkdtempSync(join(tmpdir(), "veraz-e2e-"));
const chrome = spawn(acharChrome(), ["--headless=new", `--remote-debugging-port=${PORTA_CDP}`, `--user-data-dir=${perfil}`, "--no-first-run", "--disable-gpu", "about:blank"], { stdio: "ignore" });

async function encerrar(codigo) {
  try { chrome.kill(); } catch { /* já fechou */ }
  if (!process.env.E2E_MANTER_ABERTO) { try { preview.kill(); } catch { /* já fechou */ } }
  await espera(300);
  try { rmSync(perfil, { recursive: true, force: true }); } catch { /* o Windows às vezes segura a pasta */ }
  process.exit(codigo);
}

let ws;
let seq = 0;
const pendentes = new Map();
const errosConsole = [];
const violacoesCsp = [];

function cdp(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++seq;
    pendentes.set(id, (m) => (m.error ? reject(new Error(`${method}: ${m.error.message}`)) : resolve(m.result)));
    ws.send(JSON.stringify({ id, method, params }));
  });
}
async function js(expr) {
  const r = await cdp("Runtime.evaluate", { expression: `(async () => { ${expr} })()`, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value;
}
async function ir(rota) {
  await js(`location.hash = "#/${rota}"; return true;`);
  await espera(700);
}
async function recarregar() {
  await cdp("Page.reload", { ignoreCache: false });
  await espera(1800);
}

// Ajudantes injetados na página.
const AJUDA = `
  const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
  const botao = (texto) => [...document.querySelectorAll("button")].find((b) => b.textContent.trim().startsWith(texto));
  const clicar = async (texto) => { const b = botao(texto); if (!b) throw new Error("botão não achado: " + texto); b.click(); await esperar(250); };
  const escrever = async (sel, v) => {
    const el = document.querySelector(sel); if (!el) throw new Error("campo não achado: " + sel);
    const proto = el.tagName === "SELECT" ? HTMLSelectElement.prototype : HTMLTextAreaElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value").set.call(el, v);
    el.dispatchEvent(new Event(el.tagName === "SELECT" ? "change" : "input", { bubbles: true }));
    await esperar(250);
  };
`;

async function checagensDaTela(rota) {
  const r = await js(`
    const rotulado = (el) => el.labels?.length || el.getAttribute("aria-label") || el.getAttribute("aria-labelledby") || el.closest("label");
    const campos = [...document.querySelectorAll("input:not([type=hidden]), textarea, select")];
    return {
      h1: [...document.querySelectorAll("h1")].map((h) => h.textContent.trim()),
      largura: document.documentElement.scrollWidth,
      semAlt: [...document.querySelectorAll("img")].filter((i) => !i.hasAttribute("alt")).length,
      semRotulo: campos.filter((c) => !rotulado(c)).map((c) => c.outerHTML.slice(0, 60)),
      botoesSemNome: [...document.querySelectorAll("button")].filter((b) => !(b.textContent.trim() || b.getAttribute("aria-label"))).length,
      lang: document.documentElement.lang,
      topoConteudo: Math.round(document.querySelector("#conteudo").getBoundingClientRect().top + scrollY),
    };
  `);
  confere(`${rota}: conteúdo começa até 220 px no celular`, r.topoConteudo <= 220, `top=${r.topoConteudo}`);
  confere(`${rota}: um único <h1> "${ROTAS[rota]}"`, r.h1.length === 1 && r.h1[0] === ROTAS[rota], JSON.stringify(r.h1));
  confere(`${rota}: sem rolagem lateral a ${LARGURA} px`, r.largura <= LARGURA, `scrollWidth=${r.largura}`);
  confere(`${rota}: imagens com alt`, r.semAlt === 0, `${r.semAlt} sem alt`);
  confere(`${rota}: campos com rótulo`, r.semRotulo.length === 0, r.semRotulo.join(" | "));
  confere(`${rota}: botões com nome acessível`, r.botoesSemNome === 0, `${r.botoesSemNome} sem nome`);
  confere(`${rota}: lang="pt-BR"`, r.lang === "pt-BR", r.lang);
}

try {
  await esperarUrl(BASE);
  const versao = await (await esperarUrl(`http://127.0.0.1:${PORTA_CDP}/json/version`)).json();
  const alvo = await (await fetch(`http://127.0.0.1:${PORTA_CDP}/json/new?about:blank`, { method: "PUT" })).json();
  ws = new WebSocket(alvo.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.addEventListener("open", r, { once: true }); ws.addEventListener("error", j, { once: true }); });
  ws.addEventListener("message", (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pendentes.has(m.id)) { pendentes.get(m.id)(m); pendentes.delete(m.id); return; }
    if (m.method === "Runtime.exceptionThrown") errosConsole.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errosConsole.push(m.params.args.map((a) => a.value ?? a.description).join(" "));
    if (m.method === "Log.entryAdded" && m.params.entry.level === "error") {
      const { text, url = "" } = m.params.entry;
      // Laboratório desligado é cenário previsto (Plano B): não conta como erro.
      if (!/127\.0\.0\.1:8000|localhost:8000/.test(url + text)) errosConsole.push(`${text} ${url}`);
      if (/Content Security Policy/i.test(text)) violacoesCsp.push(text);
    }
  });
  console.log(`Chrome ${versao.Browser} · ${BASE} · ${LARGURA}px\n`);

  await cdp("Page.enable");
  await cdp("Runtime.enable");
  await cdp("Log.enable");
  await cdp("Network.enable");
  await cdp("Emulation.setDeviceMetricsOverride", { width: LARGURA, height: 800, deviceScaleFactor: 2, mobile: true });
  // O roteiro não depende do servidor do laboratório nem de chave do Gemini: o Detetive
  // é testado no Plano B (servidor fora do ar → checagem offline).
  await cdp("Network.setBlockedURLs", { urls: ["*127.0.0.1:8000*", "*localhost:8000*"] });
  await cdp("Page.navigate", { url: `${BASE}#/inicio` });
  await espera(2000);

  // ---------- 0. Início ----------
  await checagensDaTela("inicio");
  const inicio = await js(`
    const continuar = [...document.querySelectorAll("a")].find((a) => /Começar agora|Continuar de onde parei/.test(a.textContent));
    return { href: continuar?.getAttribute("href"), cards: document.querySelectorAll(".inicio-card").length };
  `);
  confere("Início: 3 verbos e botão para a primeira etapa pendente", inicio.cards === 3 && inicio.href === "#/trilha", JSON.stringify(inicio));

  // ---------- 1. Aprender (Trilha Guiada) ----------
  await ir("trilha");
  await checagensDaTela("trilha");
  const dobra = await js(`return Math.round(document.querySelector(".passo-card").getBoundingClientRect().top + scrollY);`);
  confere("Trilha: a lição começa na primeira tela do celular", dobra <= 520, `top=${dobra}`);
  const trilha = await js(`${AJUDA}
    const mapa = document.querySelectorAll(".trilha-mapa li").length;
    for (let i = 0; i < 4; i++) await clicar("Próximo cartão");
    await clicar("Testar o que aprendi");
    [...document.querySelectorAll(".micro-verificacao input[type=radio]")].find((r) => r.value === "b").click(); await esperar(200);
    await clicar("Verificar resposta");
    await clicar("Ir para Mito ou Verdade");
    for (const c of document.querySelectorAll(".mito")) { c.click(); await esperar(120); }
    await clicar("Ir para o Simulador");
    for (let i = 0; i < 40 && !document.querySelector(".quiz__opcao"); i++) await esperar(150);
    for (let i = 0; i < 4; i++) {
      const alvo = [...document.querySelectorAll(".quiz__opcao")].find((b) => /número antigo|E-mail de Gmail|isca/.test(b.textContent));
      alvo.click(); await esperar(200);
      await clicar(i < 3 ? "Próxima conversa" : "Ver resultado");
    }
    const simulador = document.querySelector(".quiz")?.textContent ?? "";
    await clicar("Concluir a Trilha");
    return { mapa, simulador, concluida: document.querySelector(".jornada__passo--feito") !== null };
  `);
  confere("Trilha: mapa com 4 passos", trilha.mapa === 4, String(trilha.mapa));
  confere("Trilha: simulador chega ao fim com 4 de 4", /acertou 4 de 4/.test(trilha.simulador), trilha.simulador.slice(0, 80));
  confere("Trilha: etapa marcada como concluída", trilha.concluida);

  // ---------- 2. Checar Agora (Detetive IA + Checagem Rápida Offline) ----------
  await ir("checar");
  await checagensDaTela("checar");
  const detetive = await js(`${AJUDA}
    await escrever(".detetive__linha-envio textarea", "Mãe, troquei de número, meu zap novo é (86) 99876-5412. Preciso de um Pix de R$ 400 urgente, não conta pro pai.");
    await clicar("Enviar");
    for (let i = 0; i < 40 && !document.querySelector(".detetive__falha"); i++) await esperar(150);
    const enviado = document.querySelector(".detetive__balao--usuario")?.textContent ?? "";
    const falha = document.querySelector(".detetive__falha")?.textContent ?? "";
    await clicar("⚡ Abrir a Checagem Rápida Offline");
    return { enviado, falha, rapida: Boolean(document.querySelector("#checador-texto")) };
  `);
  confere("Detetive: telefone vira [OCULTADO] antes de sair do aparelho", /\[OCULTADO\]/.test(detetive.enviado) && !/99876-5412/.test(detetive.enviado), detetive.enviado.slice(0, 120));
  confere("Detetive: sem servidor, mostra Plano B com a checagem offline", /checagem offline do aparelho achou/.test(detetive.falha), detetive.falha.slice(0, 120));
  confere("Detetive: botão leva à Checagem Rápida Offline", detetive.rapida);

  const checar = await js(`${AJUDA}
    const saida = {};
    for (const ex of ["Familiar em Apuros", "Emprego dos Sonhos", "Golpe da Tarefa"]) {
      await clicar(ex); await esperar(200);
      saida[ex] = {
        titulo: document.querySelector(".checador__nivel")?.textContent.trim(),
        padrao: document.querySelector(".checador__acordeao-corpo strong")?.textContent.trim(),
        marcas: document.querySelectorAll(".checador__mensagem mark").length,
      };
    }
    await escrever("#checador-texto", "Filho, compra pão na volta da escola, por favor");
    await clicar("Analisar"); await esperar(200);
    saida.legitima = document.querySelector(".checador__nivel")?.textContent.trim();
    return saida;
  `);
  for (const ex of ["Familiar em Apuros", "Emprego dos Sonhos", "Golpe da Tarefa"]) {
    const r = checar[ex];
    confere(`Checador: ${ex} → "não envie", padrão certo e trechos destacados`, /não envie/i.test(r.titulo ?? "") && (r.padrao ?? "").includes(ex) && r.marcas > 0, JSON.stringify(r));
  }
  confere("Checador: mensagem legítima não dá alerta forte", checar.legitima === "Não há pedido direto de dados", checar.legitima);

  // ---------- 3. Proteger (Missão Família) ----------
  await ir("missao");
  await checagensDaTela("missao");
  const missao = await js(`${AJUDA}
    const palavra = document.querySelector(".missao__sugestao")?.textContent.trim();
    const antes = botao("Missão cumprida").disabled;
    await clicar("👩 Mãe ou pai");
    const pacto = document.querySelector(".missao__pacto")?.textContent ?? "";
    const caixas = [...document.querySelectorAll(".missao input[type=checkbox]")];
    const circuloMarcado = caixas[1].checked;
    for (const i of [0, 2]) { caixas[i].click(); await esperar(100); }
    const depois = botao("Missão cumprida").disabled;
    await clicar("Missão cumprida");
    return { palavra, antes, pacto, circuloMarcado, depois, ok: /Missão cumprida!/.test(document.querySelector(".missao")?.textContent ?? "") };
  `);
  confere("Missão: Palavra-Segredo sorteada", /^\S+.*\S+$/.test(missao.palavra ?? ""), missao.palavra);
  confere("Missão: Círculo de Confiança monta o combinado e marca o item", /mãe ou pai/.test(missao.pacto) && missao.circuloMarcado, missao.pacto.slice(0, 100));
  confere("Missão: botão só libera com a Palavra-Segredo + 2 itens", missao.antes === true && missao.depois === false);
  confere("Missão: missão cumprida", missao.ok);

  // ---------- 4. Guardião ----------
  await ir("guardiao");
  await checagensDaTela("guardiao");
  const guardiao = await js(`${AJUDA}
    await escrever(".selo select", "Picos");
    const selo = document.querySelector(".selo")?.textContent ?? "";
    await escrever(".sala__escrever textarea", "me chama no zap (86) 99876-5412");
    const tel = { aviso: document.querySelector(".sala__escrever .aviso-bloco--erro")?.textContent ?? "", publicar: botao("Publicar no grupo").disabled };
    await escrever(".sala__escrever textarea", "meu cpf é 529.982.247-25");
    const cpf = document.querySelector(".sala__escrever .aviso-bloco--erro")?.textContent ?? "";
    await escrever(".sala__escrever textarea", "Como eu começo a estudar para a ONIA?");
    await clicar("Publicar no grupo");
    const publicada = [...document.querySelectorAll(".sala__mensagens .msg__texto")].some((p) => p.textContent === "Como eu começo a estudar para a ONIA?");
    return { selo, tel, cpf, publicada, oportunidades: document.querySelectorAll(".oportunidade").length };
  `);
  confere("Guardião: selo liberado com rótulo de sem assinatura", /sem assinatura/.test(guardiao.selo) && /Picos/.test(guardiao.selo));
  confere("Guardião: telefone barrado ao vivo e mascarado", /telefone/.test(guardiao.tel.aviso) && !/99876-5412/.test(guardiao.tel.aviso) && guardiao.tel.publicar === true, guardiao.tel.aviso.slice(0, 90));
  confere("Guardião: CPF barrado ao vivo", /CPF/.test(guardiao.cpf) && !/529\.982\.247-25/.test(guardiao.cpf));
  confere("Guardião: mensagem permitida é publicada", guardiao.publicada);
  confere("Guardião: oportunidades na tela", guardiao.oportunidades >= 5, String(guardiao.oportunidades));

  // ---------- 5. Seus dados + o que ficou guardado ----------
  await ir("seus-dados");
  await checagensDaTela("seus-dados");
  const guardado = await js(`return Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)]));`);
  const progresso = JSON.parse(guardado["veraz-jovem:progresso:v1"] ?? "{}");
  confere("Aparelho guarda só etapas e pseudônimo", JSON.stringify(Object.keys(progresso).sort()) === '["etapas","pseudonimo"]' && progresso.etapas.length === 3, JSON.stringify(guardado));
  confere("Nada de município, texto colado ou mensagem no aparelho", !/Picos|pão|ONIA|99876/.test(JSON.stringify(guardado)));

  // ---------- 6. Sem internet (PWA) ----------
  const sw = await js(`
    const reg = await navigator.serviceWorker.ready;
    for (let i = 0; i < 40 && !navigator.serviceWorker.controller; i++) await new Promise((r) => setTimeout(r, 250));
    const nomes = await caches.keys();
    const qtd = nomes.length ? (await (await caches.open(nomes[0])).keys()).length : 0;
    return { ativo: Boolean(reg.active), controla: Boolean(navigator.serviceWorker.controller), qtd };
  `);
  confere("PWA: service worker ativo e com arquivos guardados", sw.ativo && sw.qtd > 5, JSON.stringify(sw));
  await recarregar(); // garante que a página está sob o service worker
  await cdp("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  for (const rota of Object.keys(ROTAS)) {
    await js(`location.hash = "#/${rota}"; return true;`);
    await recarregar();
    const h1 = await js(`return document.querySelector("h1")?.textContent.trim() ?? null;`);
    confere(`Sem rede: ${rota} abre ao recarregar`, h1 === ROTAS[rota], String(h1));
  }
  await cdp("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });

  // ---------- 7. Console e CSP ----------
  const errosReais = errosConsole.filter((e) => !/ERR_INTERNET_DISCONNECTED|Failed to fetch|NetworkError|net::ERR_FAILED|laboratório|Laboratório/i.test(e));
  confere("Console sem erros de JavaScript", errosReais.length === 0, errosReais.slice(0, 3).join(" | "));
  confere("Nenhuma violação da CSP", violacoesCsp.length === 0, violacoesCsp.slice(0, 2).join(" | "));
} catch (erro) {
  confere("roteiro executou até o fim", false, erro.message);
}

const falhas = resultados.filter((r) => !r.ok);
console.log(`\n${resultados.length - falhas.length} de ${resultados.length} verificações passaram.`);
await encerrar(falhas.length ? 1 : 0);
