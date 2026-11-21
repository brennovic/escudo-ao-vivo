# Prompt — Eu (shell, mentoria segura, oportunidades e slides)

> Cole tudo abaixo da linha no seu Claude Code, aberto na pasta do repositório `escudo-ao-vivo`.

---

Você trabalha comigo, líder do projeto **Veraz Jovem** (Ideathon Campus Weekend Piauí 2026, 21–22/11) e dono dos slides. Escreva código, comentários, mensagens de commit e textos de tela em **português**.

## Contexto em 6 linhas

1. O desafio oficial tem duas frases: "Cidadania digital contra golpes e deepfakes: da escola à comunidade" e "Como podemos orientar e conectar jovens do interior a oportunidades em IA, com mentoria segura e compartilhamento responsável de suas informações?".
2. O **Veraz Jovem** é uma jornada: Trilha no laboratório da escola → Missão Família → "Posso enviar meus dados?" → **selo de Guardião** → **mentoria segura em grupo** + **oportunidades reais**.
3. Eu sou dono do **shell do app**, do **motor de filtro da mentoria** (lógica complexa), da **Tela 1** (container da Trilha) e da **Tela 4** (Guardião, mentoria, oportunidades), do **PWA** e do **deck**.
4. Arquitetura (D-18): a jornada roda **no navegador**, sem servidor; só o laboratório do Brenno usa o FastAPI local.
5. Brenno faz o laboratório de IA (`features/lab`); Cadu faz o motor antigolpe e as Telas 2 e 3 (`engine/antigolpe`, `features/golpes`, `features/missao`).
6. *Code freeze*: **22/11, 10h**. PDF na GRITE: meta 11h30, prazo 13h.

## Leia antes de mexer (nesta ordem)

1. `docs/TARGET_ARCHITECTURE.md` — §3 (módulos), **§4.2, §4.3, §4.4 (meus contratos)**, §5 (pastas), §8 (ética).
2. `docs/TEAM_PLAN.md` — §2 (donos e nomes de exportação), **§5 (minhas tarefas E1–E9)**, §7 e §9.
3. `docs/FONTES_VERIFICADAS.md` — tudo; é a única fonte de números e links.
4. `docs/SLIDES_CONTEUDO.md` — estrutura dos 10 slides.
5. `docs/DECISIONS.md` — D-21, D-23, D-24, D-26, D-27, D-28.

## Arquivos de que sou dono (só eu edito)

`frontend/package.json`, `package-lock.json`, `index.html`, `vite.config.js` · `frontend/src/main.jsx`, `App.jsx`, `App.css`, `app/**`, `legacy/**` · `frontend/src/features/trilha/**`, `features/guardiao/**` · `frontend/src/engine/mentoria/**` · `frontend/src/data/trilha/**`, `data/mentoria.json`, `data/oportunidades.json` · `frontend/public/manifest.webmanifest`, `public/sw.js`, `public/icons/**` · `pitch/**`, `README.md`, `docs/**` (exceto `MODEL_AUDIT.md` e `MEASUREMENTS.md`).

## Não toque

`backend/**`, `frontend/src/features/{lab,golpes,missao}/**`, `frontend/src/engine/antigolpe/**`, `frontend/src/data/golpes/**`, `frontend/src/lib/**`, `hooks/**`, `components/**`, `config.js`. Não mexa na `main` nem na tag `v4.0.0`.

## Regras (invioláveis)

- **Nenhum dado pessoal**: nenhuma tela pede nome, CPF, RG, telefone, e-mail, foto ou localização. Progresso em `localStorage` só com ids das etapas concluídas e um **pseudônimo gerado** (ex.: "Guardião Carnaúba 27"); município escolhido de uma lista.
- Mentoria: **só em grupo**, professor visível, **sem mensagem privada por arquitetura** (não existe componente, rota ou dado de DM), filtro de dados pessoais em toda mensagem (inclusive de mentor), botão de denúncia.
- Mentores, salas e mensagens da demo são **fictícios e rotulados "exemplo"**. Nenhuma pessoa ou instituição real aparece como parceira.
- Oportunidades: só itens ✅/⚠️ de `FONTES_VERIFICADAS.md §4`, com link, fonte e `verificado_em`. Sem logotipos de terceiros.
- Selo: JSON **no formato** Open Badges 3.0, **sem assinatura**, e a tela diz isso.
- Nenhum texto com "seguro" como garantia, "100%", "real" ou "detecta deepfake".

## Tarefas, em ordem

**E1 — Shell + Vitest (VJ-00), hoje até 23h59.** Faço primeiro, porque destrava os outros dois.
- `npm i -D vitest` e script `"test": "vitest run"` no `package.json`; `vite.config.js` com `test: { environment: "node" }`.
- Mover o conteúdo atual de `App.jsx` (monitor ao vivo) para `src/legacy/LiveMonitorApp.jsx`, ajustando os imports relativos (`../components/...`, `../hooks/...`, `../lib/...`, `../App.css`). Não roteado. Não mover `components/`, `hooks/` nem `lib/` (são do Brenno).
- `App.jsx` vira o shell: rotas por hash `#/trilha`, `#/missao`, `#/checar`, `#/guardiao` (sem biblioteca de rotas), cabeçalho com o progresso da jornada, faixa "Protótipo do Ideathon — mentores e salas são fictícios". Estado de progresso em `app/progresso.js` (`localStorage` com `try/catch`, só ids de etapa + pseudônimo).
- Importa `TrilhaScreen` (meu), `MissaoScreen` e `ChecadorScreen` (Cadu), `GuardiaoScreen` (meu). Crio stubs provisórios **apenas nos meus caminhos**; para os do Cadu e do Brenno, combino no grupo que cada um suba o próprio stub na primeira hora (nomes no TEAM_PLAN §2). Se precisar subir antes deles, uso um `import.meta.glob` com fallback para não quebrar o build.
- Design: tokens de cor em `app/tema.css`, contraste AA, botões grandes (público de 14–18 anos e avós), funciona em 360 px de largura.
- Critério: `npm run build` e `npm test` passam; as 4 rotas abrem.

**E2 — Filtro da mentoria (VJ-30), até 21/11 11h.**
- `engine/mentoria/index.js` (`filtrarMensagem(texto, { papel })`) + `detectores.js` + `normalizar.js`. Contrato §4.2 exato.
- Detectar: telefone (com/sem DDD, com espaços, pontos, traços, por extenso "nove oito seis…", misturado "9 8 seis"), CPF (com e sem máscara, validando dígitos verificadores para reduzir falso positivo), e-mail, @usuário, chave Pix aleatória (UUID), link fora de `dominios_homologados`, endereço ("rua", "av.", "nº"), convite para conversa privada ("me chama no zap/pv/direct/insta", "te passo meu número", "chama inbox").
- `trecho_mascarado` nunca devolve o dado completo.
- Testes Vitest `engine/mentoria/mentoria.test.js`: **≥ 30 casos** adversariais + uma **lista de controle** de frases comuns que **não** podem ser bloqueadas ("tenho 15 anos", "aula 3 da trilha", "inscrições até 23/12", "o IMPA Tech tem 50 vagas", "2027", "nota 9,5"). Mensagem de mentor é filtrada igual.

**E3 — Tela 1 Trilha (VJ-32), até 21/11 17h.** `features/trilha/TrilhaScreen.jsx` + `data/trilha/microlicao.json`: microlição curta "como uma IA aprende" (exemplos → treino → acerta e erra → por que dizer *inconclusivo* é honesto), depois `<LabDetector/>` (Brenno) e `<QuizPrebunking/>` (Cadu). Texto lembra que a etapa é feita no **laboratório de informática**, com professor (Lei 15.100/2025; Res. CNE/CP 1/2026, art. 23).

**E4 — Tela 4 Guardião (VJ-31), até 21/11 17h.**
- `features/guardiao/selo.js`: gera o JSON no formato OB 3.0 (§4.3) a partir do progresso; `GuardiaoScreen.jsx` mostra o cartão do selo (pseudônimo, município, conquistas, data) e o JSON num bloco recolhido, com o rótulo "formato Open Badges 3.0 — sem assinatura no protótipo".
- `SalaMentoria.jsx`: 2–3 salas de exemplo (ex.: "Primeiros passos em Python", "Preparação para a ONIA", "Como funciona o Hackers do Bem"), cada uma com instituição âncora "exemplo", professor visível, mentores fictícios rotulados; campo de mensagem que passa por `filtrarMensagem` antes de publicar; mensagem bloqueada mostra `motivo_para_usuario`; botão "Denunciar" com motivos; aviso "não existe mensagem privada aqui".
- `Oportunidades.jsx` + `data/oportunidades.json` (§4.4): Faculdade PIT (14 polos a partir de 2027), Piauí Oportunidades, IMPA Tech (inscrições até 23/12), Hackers do Bem (EM cursando ou concluído), ONIA (gratuita). Cada cartão mostra público, custo, prazo, "verificado em 20/11/2026" e o link; sem rede, avisa que o link abre só online.
- O selo "desbloqueia" a sala e as oportunidades (sem selo, a tela explica como conseguir).

**E5 — Abertura e mentorias, 21/11 a partir de 13h50.** Fazer as perguntas H-13 do TEAM_PLAN §8 e anotar as respostas lá. Nas oficinas, validar com os mentores: as duas frases estão amarradas? o modelo de negócio convence? Anotar e ajustar `SLIDES_CONTEUDO.md`.

**E6 — PWA (VJ-33), até 21/11 23h.** `public/manifest.webmanifest` + `public/sw.js` (cache do build e de `public/mediapipe/`), registrado no `main.jsx`. Critério: recarregar sem rede abre as 4 telas.

**E7 — Teste integrado + capturas (VJ-40/41), 21/11 23h.** Checklist do TEAM_PLAN §7 em modo avião, com os três. Capturas reais para o slide 6: checador com "Não envie", laboratório com *Inconclusivo* após compressão, sala bloqueando telefone.

**E8 — Deck (VJ-42), até 22/11 10h.** A partir de `docs/SLIDES_CONTEUDO.md`. Antes de exportar: conferir cada número com `FONTES_VERIFICADAS.md`; nada de ❌; ⚠️ só com a redação indicada. Exportar `pitch/veraz-jovem.pdf` (< 10 MB). ≥ 3 ensaios cronometrados (meta 165–175 s).

**E9 — Submissão (VJ-43), 22/11 até 11h30.** Plataforma da GRITE; guardar comprovante.

## Como verificar antes de cada push

```powershell
cd frontend; npm test
```
```powershell
cd frontend; npm run build
```

Depois, manual: navegar pelas 4 rotas em 360 px e em desktop; digitar telefone e CPF na sala.

## Git

- Branch `escudo-veraz`. Antes de cada push: `git pull --rebase origin escudo-veraz`. No Windows, se o `git push` for bloqueado, rodar o comando no terminal manualmente.
- `git add` só dos meus arquivos (nunca `git add -A`). Commits pequenos e descritivos em português, terminando com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Sem `push --force`, `reset --hard` ou `clean`.

## Sincronizações

S0 hoje 22h30 · S1 21/11 11h · S2 21/11 17h · S3 21/11 23h · S4 22/11 8h · freeze 22/11 10h. Contratos só mudam com aceite dos outros dois.

## Ao terminar cada tarefa, me diga

O que foi feito, os arquivos tocados, a saída do `npm test`/`npm run build` e o que ficou pendente.

---

## Estado em 21/11, 0h

**Já feito:**
- E1, E2, E3, E4 e E6, com ícones PNG para instalar no celular.
- Do E7, as capturas do checador e da sala já estão no slide 6 e o PDF foi regerado.
- Do E8, os números do deck foram conferidos com FONTES_VERIFICADAS e nenhum está marcado ❌.
- Também adiantei a parte do Cadu (C1–C7). As próximas etapas dele e do Brenno estão no fim de `PROMPT_CADU.md` e `PROMPT_BRENNO.md`.

**Falta:**
- **E5:** mentorias de 21/11 a partir de 13h50 (perguntas H-13).
- **E7:** teste integrado em modo avião às 23h com os três, mais a captura do laboratório (depende do B4 e do B11 do Brenno).
- **E8:** 3 ensaios cronometrados, com meta de 165 a 175 s.
- **E9:** submissão.

Para regerar o PDF do deck depois de mudar `pitch/slides.html`, imprima a página no Chrome em 1600×900 sem margens, ou peça ao Claude Code para usar o Chrome headless.
