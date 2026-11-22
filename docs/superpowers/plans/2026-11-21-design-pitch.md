# Pitch legível no telão — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deixar os 8 slides de `pitch/slides.html` legíveis no telão e com a mesma marca do app, sem mudar a narrativa nem o roteiro de 2:46.

**Architecture:** O deck é um HTML 1600×900 renderizado em PDF pelo Chrome headless (CDP). Os scripts de captura e de render passam a morar no repositório (`pitch/ferramentas/`), e o render ganha duas verificações automáticas: transbordo e escala mínima das capturas. As capturas viram recortes do trecho que importa.

**Tech Stack:** HTML/CSS puro, Node 24 (WebSocket nativo), Chrome headless via CDP. Sem dependências novas.

**Spec:** `docs/superpowers/specs/2026-11-21-critica-design.md` (seção A).

## Global Constraints

- Slide 1600×900; `@page { size: 1600px 900px; margin: 0; }`.
- Números só de `docs/FONTES_VERIFICADAS.md`; não usar "42,5%" nem "830%".
- Texto de tela ≥ 18 px (exceto fontes `.src`, número `.pg` e etiqueta `.crit`).
- Captura exibida em escala ≥ 1,0 do tamanho CSS do app (as PNGs são 2× → largura exibida ≥ `naturalWidth / 2`).
- Tokens de marca iguais aos do app: violeta `#4b35d6`, violeta-claro `#ece9ff`, tinta `#141c38`, amarelo `#f7c948`.
- Roteiro `pitch/ROTEIRO_FALA.md` não muda (os slides seguem a mesma ordem e mensagem).
- Servidores para as capturas: site em `http://localhost:4173` com `VITE_LAB_URL=http://127.0.0.1:8001` e backend em `:8001` com `GEMINI_API_KEY` no `backend/.env` (config `veraz-dev-detetive` e `veraz-backend-8001` do `.claude/launch.json`).

---

### Task A1: Ferramentas do pitch no repositório + verificação de legibilidade

**Files:**
- Create: `pitch/ferramentas/render.mjs`
- Create: `pitch/ferramentas/capturas.mjs` (cópia do script usado em 21/11, com os recortes da Task A3)
- Modify: `pitch/ROTEIRO_FALA.md` (seção "Arquivo local": como regenerar)

**Interfaces:**
- Produces: `node pitch/ferramentas/render.mjs` → escreve `pitch/veraz-jovem.pdf`, imprime uma linha por slide e sai com código 1 se houver transbordo, texto < 18 px fora de `.src/.pg/.crit`, ou captura com escala < 1,0.

- [ ] **Step 1: Criar o render com as verificações (falha primeiro no deck atual)**

```js
// pitch/ferramentas/render.mjs — PDF + verificações de legibilidade do pitch.
// Uso (na raiz do repo): node pitch/ferramentas/render.mjs [--previas <pasta>]
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const HTML = resolve("pitch/slides.html");
const PDF = resolve("pitch/veraz-jovem.pdf");
const iPrev = process.argv.indexOf("--previas");
const PREVIAS = iPrev > 0 ? process.argv[iPrev + 1] : null;
const CHROME = [process.env.CHROME_PATH, "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].filter(Boolean).find((c) => existsSync(c));
const PORTA = 9342;
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${PORTA}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "veraz-pdf-"))}`,
  "--no-first-run", "--disable-gpu", "--hide-scrollbars", "--allow-file-access-from-files", "about:blank"], { stdio: "ignore" });
let ws; let id = 0; const pend = new Map();
const cdp = (method, params = {}) => new Promise((res) => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });

const VERIFICA = `JSON.stringify([...document.querySelectorAll('.slide')].map((s) => {
  const b = s.getBoundingClientRect();
  const fora = (e) => e.closest('.pg, .src, .crit');
  const transborda = [...s.querySelectorAll('*')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && !fora(e) && (r.bottom > b.bottom - 1 || r.right > b.right - 1); }).map((e) => e.className || e.tagName).slice(0, 4);
  const pequeno = [...s.querySelectorAll('h1,h2,h3,h4,p,li,dd,dt,span,b,strong,div')].filter((e) => !fora(e) && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 18).map((e) => e.className || e.tagName).slice(0, 4);
  const capturas = [...s.querySelectorAll('img')].map((i) => ({ src: i.getAttribute('src'), escala: +(i.getBoundingClientRect().width / (i.naturalWidth / 2)).toFixed(2) })).filter((c) => c.escala < 1);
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
```

- [ ] **Step 2: Rodar no deck atual e confirmar que acusa os problemas da crítica**

Run: `node pitch/ferramentas/render.mjs`
Expected: código 1, com `captura ilegível` nos slides 3, 5 e 7 e `texto < 18px` em vários slides (legendas de 17 px, `.passos4 .t`, `small`).

- [ ] **Step 3: Copiar o script de capturas para o repo**

Copie o script de capturas usado em 21/11 para `pitch/ferramentas/capturas.mjs`, trocando o primeiro argumento por um padrão: `const SAIDA = process.argv[2] ?? "pitch/capturas";`. Os recortes novos entram na Task A3.

- [ ] **Step 4: Documentar no roteiro**

Em `pitch/ROTEIRO_FALA.md`, seção "Deixas e cuidados", acrescente:

```markdown
- **Regenerar o PDF:** `node pitch/ferramentas/render.mjs` (sai com erro se algum slide transbordar, tiver texto < 18 px ou captura pequena demais). Capturas: suba `veraz-backend-8001` e `veraz-dev-detetive` e rode `node pitch/ferramentas/capturas.mjs`.
```

- [ ] **Step 5: Commit**

```bash
git add pitch/ferramentas pitch/ROTEIRO_FALA.md
git commit -m "pitch: ferramentas de captura e render com checagem de legibilidade"
```

---

### Task A2: Marca do app no deck

**Files:**
- Modify: `pitch/slides.html` (bloco `:root` e o SVG do logo na capa)

**Interfaces:**
- Consumes: render da Task A1.
- Produces: variáveis CSS `--brand`, `--brand-l`, `--ink`, `--sun` usadas pelas Tasks A4 e A5.

- [ ] **Step 1: Trocar os tokens**

Substitua o `:root` atual por:

```css
:root {
  --ink: #141c38; --ink2: #24305a; --muted: #586580; --line: #e2e6f5;
  --paper: #f3f5fc; --card: #ffffff;
  --brand: #4b35d6; --brand-l: #ece9ff; --sun: #f7c948; --sun-l: #fff6d6;
  --coral: #c92a2a; --coral-l: #fdeeee; --ok: #137a45; --grey-l: #e9ecf6;
  /* aliases para não reescrever o CSS inteiro */
  --teal: var(--brand); --teal-l: var(--brand-l); --violet: var(--brand); --violet-l: var(--brand-l);
}
```

E no CSS da capa: `.cover h1 em, .cover .pergunta b, .cover .logo .name span { color: var(--sun); }` (já usa `--sun`; confirme). Troque `.real { background: #1d6b3a; }` por `background: var(--ok);`.

- [ ] **Step 2: Logo igual ao do app**

Troque o `<svg>` da capa por:

```html
<svg viewBox="0 0 24 24" width="56" height="56" aria-hidden="true">
  <defs><linearGradient id="vj" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#1e88ff"/><stop offset="100%" stop-color="#5237e6"/></linearGradient></defs>
  <path d="M12 2 4 5v6c0 5 3.4 9.3 8 11 4.6-1.7 8-6 8-11V5l-8-3Z" fill="url(#vj)"/>
  <path d="m8.5 11.5 2.5 2.5 4.5-5" fill="none" stroke="#fff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>
</svg>
```

- [ ] **Step 3: Conferir contraste dos pares novos**

Run:
```bash
python -c "
def L(h):
  c=[int(h[i:i+2],16)/255 for i in (1,3,5)];c=[x/12.92 if x<=.03928 else ((x+.055)/1.055)**2.4 for x in c];return .2126*c[0]+.7152*c[1]+.0722*c[2]
r=lambda a,b:(max(L(a),L(b))+.05)/(min(L(a),L(b))+.05)
for a,b in [('#4b35d6','#f3f5fc'),('#586580','#f3f5fc'),('#f7c948','#141c38'),('#ffffff','#137a45')]: print(a,b,round(r(a,b),2))"
```
Expected: todos ≥ 4,5.

- [ ] **Step 4: Render e prévia**

Run: `node pitch/ferramentas/render.mjs --previas <pasta-temporária>` e olhe `slide-1.png` e `slide-2.png`: capa com escudo azul-violeta, kicker violeta.

- [ ] **Step 5: Commit**

```bash
git add pitch/slides.html
git commit -m "pitch: deck com as cores e o logo do app"
```

---

### Task A3: Recortes legíveis das telas

**Files:**
- Modify: `pitch/ferramentas/capturas.mjs`
- Create (gerados): `pitch/capturas/recorte-pergunta.png`, `recorte-veredito.png`, `recorte-tabela.png`, `recorte-acoes.png`, `recorte-trilha-cartao.png`, `recorte-simulador.png`, `recorte-circulo.png`

**Interfaces:**
- Produces: PNGs 2× com largura CSS ≤ 760 px (para caber em escala ≥ 1,0 numa coluna do slide).

- [ ] **Step 1: Adicionar o modo `recortes` ao script**

No começo do `try` de `capturas.mjs`, depois de abrir o WebSocket, acrescente:

```js
if (process.argv[3] === "recortes") {
  await tamanho(760, 1000);
  const solta = `const c = document.querySelector(".detetive__conversa"); c.style.maxHeight = "none"; c.style.overflow = "visible";`;
  await ir("checar");
  await js(`${AJUDA} ${solta} await clicar("Print sem o e-mail");
    for (let i = 0; i < 150 && !document.querySelector(".detetive__resposta"); i++) await esperar(500); return 1;`);
  await foto("recorte-pergunta.png", ".detetive__bloco--pergunta", 8);
  await js(`${AJUDA} await clicar("Limpar conversa"); await clicar("E-mail de vaga com taxa"); ${solta}
    for (let i = 0; i < 160 && !document.querySelector(".detetive__resposta"); i++) await esperar(500); await esperar(500);
    const b = [...document.querySelectorAll(".detetive__bloco")];
    b.find((x) => x.querySelector(".detetive__acoes"))?.setAttribute("id", "acoes");
    [...document.querySelectorAll(".detetive__tabela tbody tr")].slice(3).forEach((tr) => (tr.style.display = "none"));
    return 1;`);
  await foto("recorte-veredito.png", ".detetive__banner", 4);
  await foto("recorte-tabela.png", ".detetive__tabela-wrap", 2);
  await foto("recorte-acoes.png", "#acoes", 6);
  await ir("trilha");
  await foto("recorte-trilha-cartao.png", ".cartao-ia", 10);
  await js(`${AJUDA} document.querySelectorAll(".trilha-mapa__passo")[2].click(); await esperar(900);
    [...document.querySelectorAll(".quiz__opcao")].find((b) => /número antigo/.test(b.textContent)).click(); await esperar(300);
    await clicar("Próxima conversa"); return 1;`);
  await foto("recorte-simulador.png", ".sim-email", 6);
  await ir("missao");
  await js(`${AJUDA} await clicar("Mãe ou pai"); await clicar("Professor(a)"); return 1;`);
  await foto("recorte-circulo.png", ".missao__circulo", 4);
  throw new Error("fim-recortes");
}
```

- [ ] **Step 2: Gerar**

Run (com os dois servidores de pé): `node pitch/ferramentas/capturas.mjs pitch/capturas recortes`
Expected: 7 linhas `✓ recorte-…png` com larguras ≤ 760 e depois `ERRO fim-recortes` (fim esperado).

- [ ] **Step 3: Conferir as imagens**

Abra cada PNG: a tabela deve ter só 3 linhas (e-mail, link, processo seletivo); a pergunta deve mostrar as perguntas e os botões rápidos.

- [ ] **Step 4: Commit**

```bash
git add pitch/ferramentas/capturas.mjs pitch/capturas/recorte-*.png
git commit -m "pitch: recortes legíveis das telas do Detetive, Trilha, Simulador e Círculo"
```

---

### Task A4: Slides 3, 5 e 7 com recortes e menos texto

**Files:**
- Modify: `pitch/slides.html` (seções `<!-- 3 · -->`, `<!-- 5 · -->`, `<!-- 7 · -->` e CSS `.verbos`, `.detetive`, `.tres`)

**Interfaces:**
- Consumes: recortes da Task A3; tokens da Task A2.

- [ ] **Step 1: Slide 3 — um recorte por verbo, maior**

Troque as três `<div class="shot">…</div>` por, respectivamente:

```html
<div class="shot"><span class="real">TELA REAL</span><img src="capturas/recorte-trilha-cartao.png" alt="Cartão curto da Trilha"></div>
<div class="shot"><span class="real">TELA REAL</span><img src="capturas/recorte-veredito.png" alt="Veredito do Detetive"></div>
<div class="shot"><span class="real">TELA REAL</span><img src="capturas/recorte-circulo.png" alt="Círculo de Confiança"></div>
```

e no CSS: `.verbo .shot { flex: 1; min-height: 0; display: flex; align-items: flex-start; }` e `.verbo p { font-size: 22px; }`.

- [ ] **Step 2: Slide 5 — pergunta à esquerda, veredito + tabela de 3 linhas à direita**

```html
<div class="detetive">
  <div class="col">
    <p class="legenda">Faltou o e-mail na print? <em>Ele pergunta, não chuta.</em></p>
    <div class="shot"><span class="real">TESTE AO VIVO</span><img src="capturas/recorte-pergunta.png" alt="Detetive pedindo o e-mail do remetente"></div>
  </div>
  <div class="col">
    <p class="legenda">Com a pista: veredito em ~20 s, comparado com o oficial.</p>
    <div class="shot"><img src="capturas/recorte-veredito.png" alt="Alto risco de golpe"></div>
    <div class="shot"><span class="real">TESTE AO VIVO</span><img src="capturas/recorte-tabela.png" alt="Tabela na mensagem versus oficial"></div>
  </div>
</div>
```

CSS: `.detetive { grid-template-columns: 1fr 1fr; }`, `.detetive .legenda { font-size: 20px; }`, e retire os `style="flex:…"` inline.

- [ ] **Step 3: Slide 7 — no máximo 3 itens por coluna, até 8 palavras**

Substitua as listas por:

```html
<!-- Proteção -->
<li>CPF e telefone viram <b>[OCULTADO]</b></li>
<li>Nada salvo no servidor, sem cadastro</li>
<li>Mentoria só em grupo, com professor</li>
<!-- Viabilidade -->
<li>APIs públicas gratuitas (CNPJ, domínio, DNS)</li>
<li>Gemini na cota gratuita, com reserva</li>
<li>Checagem rápida funciona sem internet</li>
<!-- Modelo de negócio -->
<li><b>Gratuito</b> para alunos e famílias</li>
<li>Poder público contrata (Marco das Startups)</li>
<li>Cooperativas patrocinam, <b>sem dados de aluno</b></li>
```

Remova o `<div class="shot">` da coluna Proteção (a ação já aparece no slide 5) e suba `.tres li` para `font-size: 23px`.

- [ ] **Step 4: Render**

Run: `node pitch/ferramentas/render.mjs --previas <pasta-temporária>`
Expected: slides 3, 5 e 7 sem `captura ilegível` nem `transborda`. (Os títulos ainda podem acusar; Task A5.)

- [ ] **Step 5: Commit**

```bash
git add pitch/slides.html
git commit -m "pitch: slides 3, 5 e 7 com recortes legíveis e menos texto"
```

---

### Task A5: Títulos em 1 linha, texto ≥ 18 px e PDF final

**Files:**
- Modify: `pitch/slides.html`
- Modify (gerado): `pitch/veraz-jovem.pdf`

- [ ] **Step 1: CSS de título e mínimos**

```css
h1 { font-size: 44px; max-width: 1180px; }
.detetive .legenda, .passos4 .t, .stat .big small { font-size: 18px; }
.regras, .verbo p, .opp p.sub { font-size: 20px; }
```

- [ ] **Step 2: Títulos curtos (≤ 52 caracteres)**

| Slide | Título novo |
|---|---|
| 3 | `Três verbos: <em>Aprender, Checar e Proteger</em>.` |
| 4 | `Letramento em IA <em>sem textão</em>.` |
| 5 | `Uma IA que <em>investiga</em> e pergunta.` |
| 7 | `Protege por padrão e <em>custa pouco</em>.` |
| 8 | `Buscamos <em>uma escola parceira</em>.` |

- [ ] **Step 3: Render final**

Run: `node pitch/ferramentas/render.mjs --previas <pasta-temporária>`
Expected: 8 linhas `slide N: ✓` e código 0. Abra as 8 prévias e confira a 1 m da tela (ou a 25% de zoom) que todo texto se lê.

- [ ] **Step 4: Ensaio de tempo**

Leia o roteiro em voz alta com o PDF: deve fechar entre 2:40 e 2:55 (o roteiro não mudou).

- [ ] **Step 5: Commit**

```bash
git add pitch/slides.html pitch/veraz-jovem.pdf
git commit -m "pitch: títulos de 1 linha, texto mínimo 18 px e PDF regenerado"
```
