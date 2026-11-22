# App no celular: conteúdo antes da moldura e Detetive escaneável — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** No celular (360–375 px), o aluno vê o conteúdo e a ação principal sem rolar a moldura, lê o veredito do Detetive em uma tela, e todo texto passa no contraste AA.

**Architecture:** Mudanças de apresentação em React + CSS do shell (`App.jsx`, `tema.css`), da Trilha (`TrilhaScreen.jsx`, `trilha-mapa.css`) e do Detetive (`DetetiveChat.jsx`, `detetive.css`). Um utilitário `combina(query)` envolve `matchMedia` com fallback para jsdom. Regras de layout ficam verificadas no e2e a 360 px; comportamento, no Vitest.

**Tech Stack:** React 19, Vite 8, Vitest 5 + Testing Library (jsdom), e2e próprio em Chrome headless (`npm run e2e`).

**Spec:** `docs/superpowers/specs/2026-11-21-critica-design.md` (seção B).

## Global Constraints

- Cor de sucesso `--cor-ok: #137a45` (5,39:1 em branco; 4,89:1 em `#e7f8ef`).
- Textos de tela não podem usar: "100%", "seguro/segura(s)" como garantia, "real" como veredito, "autêntico", "é golpe" (teste `features/trilha/textos.test.js` e `engine/antigolpe/antigolpe.test.js`).
- Nada novo no `localStorage` (só `etapas` e `pseudonimo`; contrato D-23).
- Breakpoints: celular ≤ 560 px (moldura), ≤ 640 px (mapa da trilha e tabela do Detetive).
- Alvo de toque ≥ 44 px no celular.
- Comandos: `cd frontend; npx vitest run` e `cd frontend; npm run e2e` (67 verificações hoje; devem continuar passando).

---

### Task B1: Verde acessível

**Files:**
- Create: `frontend/src/app/contraste.test.js`
- Modify: `frontend/src/app/tema.css:23` (e o `:hover` de `.botao--verde`, linha ~402)

**Interfaces:**
- Produces: `--cor-ok: #137a45` usado por toda a UI.

- [ ] **Step 1: Teste que falha**

```js
// frontend/src/app/contraste.test.js — contraste WCAG dos tokens de cor do tema.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("./tema.css", import.meta.url), "utf8");
const token = (nome) => css.match(new RegExp(`--${nome}:\\s*(#[0-9a-fA-F]{6})`))[1];
const lum = (h) => {
  const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const razao = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);

describe("contraste dos tokens (WCAG AA)", () => {
  it("verde de sucesso passa em branco, no fundo verde-claro e no fundo da página", () => {
    const ok = token("cor-ok");
    for (const fundo of ["#ffffff", token("cor-ok-fundo"), token("cor-fundo")]) {
      expect(razao(ok, fundo), `${ok} em ${fundo}`).toBeGreaterThanOrEqual(4.5);
    }
  });
  it("texto suave e primária passam no fundo da página", () => {
    expect(razao(token("cor-texto-suave"), token("cor-fundo"))).toBeGreaterThanOrEqual(4.5);
    expect(razao(token("cor-primaria"), "#ffffff")).toBeGreaterThanOrEqual(4.5);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `cd frontend; npx vitest run src/app/contraste.test.js`
Expected: FAIL — `#199455 em #ffffff: expected 3.88 to be greater than or equal to 4.5`.

- [ ] **Step 3: Implementar**

Em `tema.css`, linha 23: `--cor-ok: #137a45;`. No `.botao--verde:hover:not(:disabled)`, troque `#137643` por `#0f6438`. Em `.botao--verde`, troque a sombra por `rgba(19, 122, 69, 0.22)`.

- [ ] **Step 4: Rodar e ver passar**

Run: `cd frontend; npx vitest run`
Expected: todos passam (267).

- [ ] **Step 5: Commit**

```bash
git add frontend/src/app/contraste.test.js frontend/src/app/tema.css
git commit -m "fix(a11y): verde de sucesso com contraste AA (#137a45)"
```

---

### Task B2: Moldura compacta no celular

**Files:**
- Modify: `frontend/src/App.jsx` (faixa do protótipo, pseudônimo, botão Início)
- Modify: `frontend/src/app/tema.css` (bloco `@media (max-width: 560px)` no fim)
- Modify: `frontend/e2e/jornada.mjs` (`checagensDaTela`)

**Interfaces:**
- Produces: classes `faixa-prototipo__extra`, `pseudonimo__nome`, `so-largo` (ocultas no celular, mantidas para leitor de tela quando têm significado).

- [ ] **Step 1: Verificação no e2e (falha hoje)**

Em `checagensDaTela`, dentro do objeto retornado pelo `js(...)`, acrescente:

```js
      topoConteudo: Math.round(document.querySelector("#conteudo").getBoundingClientRect().top + scrollY),
```

e depois dos `confere` existentes:

```js
  if (rota !== "seus-dados") {
    confere(`${rota}: conteúdo começa até 300 px no celular`, r.topoConteudo <= 300, `top=${r.topoConteudo}`);
  }
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `cd frontend; npm run e2e`
Expected: `✗ trilha: conteúdo começa até 300 px no celular — top=4xx` (e o mesmo em checar/missao/guardiao).

- [ ] **Step 3: JSX**

Em `App.jsx`, troque a faixa:

```jsx
<p className="faixa-prototipo" role="note">
  <span aria-hidden="true">💡</span> Protótipo do Ideathon
  <span className="faixa-prototipo__extra"> — mentores e salas são fictícios</span>
</p>
```

o pseudônimo:

```jsx
<span className="pseudonimo" title="Pseudônimo gerado pelo app. Não usamos seu nome.">
  <span className="pseudonimo__avatar" aria-hidden="true">🛡️</span>
  <span className="pseudonimo__nome">{progresso.pseudonimo}</span>
</span>
```

e o botão Início:

```jsx
<a className="botao botao--texto" href={hrefDaRota("inicio")} aria-label="Início">
  <span aria-hidden="true">🏠</span><span className="so-largo"> Início</span>
</a>
```

- [ ] **Step 4: CSS no fim de `tema.css`**

```css
/* ---------- Celular: moldura compacta (conteúdo começa até 300 px) ---------- */
@media (max-width: 560px) {
  .faixa-prototipo { padding: 4px 10px; font-size: 0.74rem; }
  .faixa-prototipo__extra, .so-largo { display: none; }
  .topbar { flex-wrap: nowrap; padding: 6px 12px; gap: 8px; }
  .topbar__esquerda { flex-wrap: nowrap; gap: 8px; min-width: 0; }
  .topbar__divisor { display: none; }
  .marca { font-size: 1.08rem; gap: 6px; }
  .marca svg { width: 26px; height: 26px; }
  .pseudonimo__nome { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  .leitura__texto-contraste { display: none; }
  .leitura__botao, .topbar .botao--texto { min-height: 44px; min-width: 44px; padding: 0 10px; }
  .stepper-barra { padding: 6px 12px 2px; }
  .jornada__nome { display: none; }
  .jornada__passo--atual .jornada__nome { display: block; }
  .trofeu-pill { display: none; }
}
```

- [ ] **Step 5: Rodar**

Run: `cd frontend; npx vitest run` e `cd frontend; npm run e2e`
Expected: Vitest todo verde; e2e com as novas linhas `conteúdo começa até 300 px` ✓ (a da Trilha pode precisar da Task B3 se o `#conteudo` só começar depois do mapa — não precisa, o mapa está dentro do conteúdo).

- [ ] **Step 6: Conferir na tela**

Abra o app a 375×812 (viewport "Mobile" do navegador): na Trilha, o título "Aprender: Trilha Guiada" aparece na primeira tela, com o topo em 1 linha.

- [ ] **Step 7: Commit**

```bash
git add frontend/src/App.jsx frontend/src/app/tema.css frontend/e2e/jornada.mjs
git commit -m "feat(mobile): moldura compacta, conteúdo começa até 300 px no celular"
```

---

### Task B3: Mapa da Trilha compacto no celular

**Files:**
- Modify: `frontend/src/features/trilha/TrilhaScreen.jsx` (abaixo do `<nav aria-label="Mapa da trilha">`)
- Modify: `frontend/src/features/trilha/trilha-mapa.css`
- Modify: `frontend/e2e/jornada.mjs` (bloco "1. Aprender")
- Test: `frontend/src/features/trilha/trilha.test.jsx`

**Interfaces:**
- Produces: `<p className="trilha-mapa__atual">` com "Passo N · Nome · ⏱ tempo" (visível só ≤ 640 px).

- [ ] **Step 1: Teste do texto do passo atual (falha)**

Em `trilha.test.jsx`, no `describe("TrilhaScreen")`:

```jsx
  it("mostra o passo atual em uma linha (usada no celular)", () => {
    render(<TrilhaScreen onConcluir={() => {}} concluida={false} />);
    expect(screen.getByText("Passo 1 · Como a IA funciona · ⏱ 2 min")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Mito ou Verdade\?/ }));
    expect(screen.getByText("Passo 2 · Mito ou Verdade? · ⏱ 1 min")).toBeTruthy();
  });
```

Run: `cd frontend; npx vitest run src/features/trilha/trilha.test.jsx` → FAIL (texto não encontrado).

- [ ] **Step 2: JSX**

Logo depois do `</nav>` do mapa:

```jsx
{(() => {
  const p = licao.mapa.find((m) => m.id === atual);
  return <p className="trilha-mapa__atual" aria-hidden="true">{`Passo ${p.numero} · ${p.nome} · ⏱ ${p.tempo}`}</p>;
})()}
```

(`aria-hidden` porque o leitor de tela já ouve o nome no botão com `aria-current="step"`.)

- [ ] **Step 3: CSS**

Em `trilha-mapa.css`, remova a regra `@media (max-width: 420px) { .trilha-mapa { grid-template-columns: 1fr; } }` e acrescente:

```css
.trilha-mapa__atual { display: none; }
@media (max-width: 640px) {
  .trilha-mapa { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; }
  .trilha-mapa__passo { grid-template-columns: 1fr; grid-template-areas: "num" "icone"; justify-items: center; padding: 8px 4px; min-height: 44px; }
  .trilha-mapa__icone { justify-self: center; font-size: 1.3rem; }
  .trilha-mapa__nome, .trilha-mapa__meta { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  .trilha-mapa__atual { display: block; margin: 0; font-weight: 800; color: var(--cor-primaria); }
}
```

- [ ] **Step 4: Verificação no e2e**

No começo do bloco "1. Aprender", antes de clicar nos cartões:

```js
  const dobra = await js(`return Math.round(document.querySelector(".passo-card").getBoundingClientRect().top + scrollY);`);
  confere("Trilha: a lição aparece na primeira tela do celular", dobra <= 700, `top=${dobra}`);
```

- [ ] **Step 5: Rodar**

Run: `cd frontend; npx vitest run` e `cd frontend; npm run e2e`
Expected: tudo verde.

- [ ] **Step 6: Commit**

```bash
git add frontend/src/features/trilha frontend/e2e/jornada.mjs
git commit -m "feat(mobile): mapa da trilha compacto, lição na primeira tela"
```

---

### Task B4: Detetive escaneável (ação primeiro, investigação recolhível, tabela em cartões)

**Files:**
- Create: `frontend/src/app/midia.js`
- Modify: `frontend/src/features/golpes/DetetiveChat.jsx` (`RespostaDetetive`)
- Modify: `frontend/src/features/golpes/detetive.css`
- Test: `frontend/src/features/golpes/detetive.test.jsx`

**Interfaces:**
- Produces: `combina(query: string): boolean` em `src/app/midia.js` (retorna `false` sem `matchMedia`); usado também pela Task B5.
- Produces: `<details className="detetive__investigacao">` com `<summary>` "Ver a investigação: tabela, N checagens e M fontes", aberto quando `combina("(min-width: 900px)")`.

- [ ] **Step 1: Testes (falham)**

Em `detetive.test.jsx`, novo `describe`:

```jsx
describe("Detetive: leitura em uma tela", () => {
  it("no celular mostra veredito e ações antes da investigação, que vem recolhida", async () => {
    vi.stubGlobal("matchMedia", (q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} }));
    vi.stubGlobal("fetch", vi.fn(() => respostaJson(RESPOSTA_VEREDITO)));
    render(<DetetiveChat />);
    fireEvent.click(screen.getByRole("button", { name: "E-mail de vaga com taxa" }));
    await screen.findByText("Alto risco de golpe");
    const investigacao = screen.getByText(/Ver a investigação/).closest("details");
    expect(investigacao.open).toBe(false);
    const acoes = screen.getByText("Não responda");
    const tabela = screen.getByRole("table", { hidden: true });
    expect(acoes.compareDocumentPosition(tabela) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText(/1 checagens e 1 fontes/)).toBeTruthy();
  });

  it("na tela grande a investigação já vem aberta", async () => {
    vi.stubGlobal("matchMedia", (q) => ({ matches: q.includes("min-width"), media: q, addEventListener() {}, removeEventListener() {} }));
    vi.stubGlobal("fetch", vi.fn(() => respostaJson(RESPOSTA_VEREDITO)));
    render(<DetetiveChat />);
    fireEvent.click(screen.getByRole("button", { name: "E-mail de vaga com taxa" }));
    await screen.findByText("Alto risco de golpe");
    expect(screen.getByText(/Ver a investigação/).closest("details").open).toBe(true);
  });
});
```

Run: `cd frontend; npx vitest run src/features/golpes/detetive.test.jsx` → FAIL (`Ver a investigação` não existe).

- [ ] **Step 2: Utilitário**

```js
// frontend/src/app/midia.js — matchMedia com fallback (jsdom e navegadores antigos).
export function combina(query) {
  try {
    return typeof globalThis.matchMedia === "function" && globalThis.matchMedia(query).matches;
  } catch {
    return false;
  }
}
```

- [ ] **Step 3: Reordenar `RespostaDetetive`**

Em `DetetiveChat.jsx`, importe `import { combina } from "../../app/midia";` e reorganize o retorno de `RespostaDetetive` nesta ordem: banner → "Resumo do que vi" → "Me ajuda com isso" (se houver) → "O que fazer agora" + `CopiarAlerta` (se `!precisa`) → bloco recolhível com o resto:

```jsx
const nChecagens = r.evidencias_tecnicas?.length ?? 0;
const nFontes = r.fontes?.length ?? 0;
const temInvestigacao = r.comparacao?.length || nChecagens || r.raio_x_ia || nFontes;
// ...
{temInvestigacao && (
  <details className="detetive__investigacao" open={combina("(min-width: 900px)")}>
    <summary>🔎 Ver a investigação: tabela, {nChecagens} checagens e {nFontes} fontes</summary>
    {/* aqui entram, sem mudança interna, os blocos já existentes:
        tabela (r.comparacao), "Checagens técnicas reais", "Raio-X da IA" e "Fontes consultadas" */}
  </details>
)}
```

Mova os quatro blocos existentes (`r.comparacao?.length > 0 && …`, `r.evidencias_tecnicas?.length > 0 && …`, `r.raio_x_ia && …`, `r.fontes?.length > 0 && …`) para dentro do `<details>`, sem alterar o conteúdo deles. Nas células da tabela, acrescente rótulos para o modo cartão:

```jsx
<td data-rotulo="Na mensagem">{l.encontrado}</td>
<td data-rotulo="Oficial">{l.oficial}</td>
<td className="detetive__status" data-rotulo="Status">…</td>
```

- [ ] **Step 4: CSS**

Em `detetive.css`:

```css
.detetive__investigacao { border: 1px solid var(--cor-borda); border-radius: 14px; padding: 4px 12px 10px; background: #fafbff; }
.detetive__investigacao > summary { cursor: pointer; font-weight: 800; padding: 10px 0; min-height: 44px; display: flex; align-items: center; }
.detetive__investigacao[open] > summary { border-bottom: 1px solid var(--cor-borda); margin-bottom: 10px; }
.detetive__investigacao > .detetive__bloco + .detetive__bloco { margin-top: 12px; }

@media (max-width: 640px) {
  .detetive__tabela { min-width: 0; }
  .detetive__tabela thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
  .detetive__tabela tr { display: grid; gap: 4px; padding: 10px 12px; border-top: 1px solid var(--cor-borda); }
  .detetive__tabela th, .detetive__tabela td { display: block; border: 0; padding: 0; }
  .detetive__tabela td::before { content: attr(data-rotulo) ": "; font-weight: 700; color: var(--cor-texto-suave); }
}
```

- [ ] **Step 5: Ajustar o teste antigo e rodar tudo**

No teste "envia o texto já mascarado e mostra veredito, tabela, fontes e alerta", troque `screen.getByRole("table", …)` por `screen.getByRole("table", { name: /Na sua mensagem vs\. oficial/, hidden: true })`.

Run: `cd frontend; npx vitest run`
Expected: todos passam.

- [ ] **Step 6: Conferir na tela (com backend)**

Suba `veraz-backend-8001` e `veraz-dev-detetive`, abra `#/checar` a 375 px, toque "E-mail de vaga com taxa": veredito, resumo e "O que fazer agora" cabem em ~1,5 tela; "Ver a investigação" abre a tabela em cartões, sem rolagem lateral.

- [ ] **Step 7: Commit**

```bash
git add frontend/src/app/midia.js frontend/src/features/golpes
git commit -m "feat(detetive): ação primeiro, investigação recolhível e tabela em cartões no celular"
```

---

### Task B5: Microtextos — toque no celular e "etapas para o Selo"

**Files:**
- Modify: `frontend/src/features/golpes/DetetiveChat.jsx` (placeholder e estado vazio)
- Modify: `frontend/src/app/InicioScreen.jsx` (pílula de progresso)
- Modify: `frontend/src/App.jsx` (`trofeu-pill`)
- Test: `frontend/src/features/golpes/detetive.test.jsx`, `frontend/src/app/shell.test.jsx`

**Interfaces:**
- Consumes: `combina(query)` da Task B4.

- [ ] **Step 1: Testes (falham)**

Em `detetive.test.jsx`:

```jsx
  it("em tela de toque, orienta a tocar no clipe em vez de Ctrl+V", () => {
    vi.stubGlobal("matchMedia", (q) => ({ matches: q.includes("pointer: coarse"), media: q, addEventListener() {}, removeEventListener() {} }));
    render(<DetetiveChat />);
    expect(screen.getByText(/Toque no 📎 para mandar a print/)).toBeTruthy();
    expect(screen.queryByText(/Ctrl\+V/)).toBeNull();
  });
```

Em `shell.test.jsx`, no teste "a tela inicial mostra 'Continuar de onde parei'…":

```jsx
    expect(screen.getByText(/1 de 3 etapas para o Selo/)).toBeTruthy();
```

Run: `cd frontend; npx vitest run` → 2 FAIL.

- [ ] **Step 2: Detetive**

Em `DetetiveChat.jsx`, dentro do componente: `const toque = combina("(pointer: coarse)");`. No estado vazio:

```jsx
<p>{toque ? "Toque no 📎 para mandar a print, ou teste um exemplo:" : "Comece mandando uma print com 📎, colando com Ctrl+V, ou teste um exemplo:"}</p>
```

E no `placeholder` do `textarea`, quando `turnos.length === 0`: `toque ? "Escreva ou cole o texto da mensagem…" : "Cole o texto ou a print (Ctrl+V) aqui…"`.

- [ ] **Step 3: Progresso**

Em `InicioScreen.jsx`: `🏆 {feitas} de {totalEtapas} etapas para o Selo`. Em `App.jsx`, no `trofeu-pill`, acrescente o `title` existente e troque o texto para `{feitas} de {ETAPAS.length} para o Selo` (a pílula some no celular pela Task B2).

- [ ] **Step 4: Rodar**

Run: `cd frontend; npx vitest run` e `cd frontend; npm run e2e`
Expected: tudo verde.

- [ ] **Step 5: Commit**

```bash
git add frontend/src
git commit -m "fix(copy): orientação de toque no Detetive e progresso 'para o Selo'"
```

---

### Task B6: Verificação final e capturas atualizadas para o pitch

**Files:**
- Modify (gerados): `pitch/capturas/*.png` (se o plano do pitch já tiver sido executado, rode o modo `recortes`)

- [ ] **Step 1: Suítes completas**

Run: `cd frontend; npx vitest run` → todos passam. `cd frontend; npm run e2e` → todas as verificações passam (67 + as novas das Tasks B2 e B3). `cd backend; python -m pytest -q -p no:cacheprovider tests --ignore=tests/test_metrics.py --ignore=tests/test_tabular_pipeline.py` → 51 passam.

- [ ] **Step 2: Olhar no celular**

Viewport 375×812 em `#/inicio`, `#/trilha`, `#/checar` (com uma resposta do Detetive) e `#/missao`. Conferir: topo em 1 linha, conteúdo na primeira tela, veredito + ações sem rolar a tabela.

- [ ] **Step 3: Recapturar para o pitch (se aplicável)**

Run: `node pitch/ferramentas/capturas.mjs pitch/capturas recortes` e `node pitch/ferramentas/render.mjs`.

- [ ] **Step 4: Commit**

```bash
git add pitch/capturas pitch/veraz-jovem.pdf
git commit -m "pitch: capturas atualizadas com o app no novo layout"
```
