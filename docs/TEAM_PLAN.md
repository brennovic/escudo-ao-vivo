# Plano da Equipe — Veraz Jovem

> **Reescrito em 20/11/2026 (noite).** O plano anterior (3 frentes do Escudo Veraz) está no [Anexo](#anexo--plano-anterior-escudo-veraz-obsoleto).
> Tarefas `VJ-xx`: [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md). Contratos: [TARGET_ARCHITECTURE.md §4](TARGET_ARCHITECTURE.md). Números: [FONTES_VERIFICADAS.md](FONTES_VERIFICADAS.md). Prompts prontos: [`docs/prompts/`](prompts/).

## 1. Calendário

| Quando | O quê |
|---|---|
| **20/11, 22h30** | **S0** — chamada de 15 min: cada um leu o próprio prompt e aceitou os contratos |
| 20/11, até 23h59 | Eu: VJ-00 (shell + Vitest) no ar; cada dono sobe o stub do próprio componente |
| **21/11, 11h** | **S1** — motores com testes verdes; lab respondendo INCONCLUSIVO sem modelo |
| 21/11, 13h50 | Abertura do Ideathon (perguntas à organização: §8) |
| 21/11, tarde | Oficinas e mentorias: validar a narrativa com os mentores |
| **21/11, 17h** | **S2** — telas P0 com conteúdo real, integradas no shell |
| **21/11, 23h** | **S3** — teste integrado em **modo avião** (VJ-40) + capturas para os slides (VJ-41). P1 só depois daqui |
| **22/11, 8h** | **S4** — correções, revisão de textos e números, 1º ensaio cronometrado |
| **22/11, 10h** | **Code freeze**: depois disso, só correção de bug bloqueante, com aviso no grupo |
| 22/11, 11h30 | Eu submete o PDF na GRITE (prazo final: 13h) |
| 22/11, após 13h | Pitch de até 3 min |

## 2. Quem é dono de quê (sem sobreposição)

Regra: **só o dono edita os arquivos da sua área.** Precisa de mudança na área de outro? Peça no grupo. Leitura é livre.

| Caminho | Dono |
|---|---|
| `backend/**` (inclui `routers/lab.py`, `lab/**`, `analyzers/**`, `models/MODEL_CARD.md`, `tests/**`, `requirements*.txt`) | **Brenno** |
| `frontend/src/features/lab/**` | **Brenno** |
| `frontend/src/lib/**`, `frontend/src/hooks/**`, `frontend/src/components/**` (legado), `frontend/src/config.js`, `frontend/scripts/setup-mediapipe.mjs` | **Brenno** |
| `demo_assets_authorized/**` (fora do Git, exceto `README_CONSENT.md`), `scripts/**`, `.gitignore` | **Brenno** |
| `docs/MODEL_AUDIT.md`, `docs/MEASUREMENTS.md` | **Brenno** |
| `frontend/src/engine/antigolpe/**` | **Cadu** |
| `frontend/src/data/golpes/**` (`regras.json`, `casos_teste.json`, `canais.json`, `quiz.json`) | **Cadu** |
| `frontend/src/features/golpes/**` (Tela 3 + `QuizPrebunking`) | **Cadu** |
| `frontend/src/features/missao/**` (Tela 2) | **Cadu** |
| `frontend/package.json`, `package-lock.json`, `index.html`, `vite.config.js` | **Eu** |
| `frontend/src/main.jsx`, `App.jsx`, `App.css`, `app/**`, `legacy/**` | **Eu** |
| `frontend/src/features/trilha/**`, `features/guardiao/**` | **Eu** |
| `frontend/src/engine/mentoria/**`, `data/trilha/**`, `data/mentoria.json`, `data/oportunidades.json` | **Eu** |
| `frontend/public/manifest.webmanifest`, `public/sw.js`, `public/icons/**` | **Eu** |
| `pitch/**`, `README.md`, `docs/**` (exceto os dois do Brenno) | **Eu** |

Dependências entre áreas (só leitura):
- Tela 1 (Eu) importa `LabDetector` (Brenno) e `QuizPrebunking` (Cadu).
- Tela 4 (Eu) e Tela 2 (Cadu) leem `data/golpes/canais.json` (Cadu).
- Quem precisar de uma dependência npm nova pede ao Eu (dono do `package.json`).

Nomes de exportação combinados (não mudar):

| Arquivo | Export |
|---|---|
| `features/lab/LabDetector.jsx` | `export default function LabDetector()` |
| `features/golpes/QuizPrebunking.jsx` | `export default function QuizPrebunking({ onConcluir })` |
| `features/golpes/ChecadorScreen.jsx` | `export default function ChecadorScreen({ onConcluir })` |
| `features/missao/MissaoScreen.jsx` | `export default function MissaoScreen({ onConcluir })` |
| `engine/antigolpe/index.js` | `analisarMensagem`, `VERSAO_REGRAS` |
| `engine/mentoria/index.js` | `filtrarMensagem` |

`onConcluir()` avisa o shell que a etapa foi feita (para o selo). Sem argumentos com dados pessoais.

## 3. Brenno — laboratório didático de IA

**Objetivo:** "veja uma IA tentando detectar deepfake, e por que às vezes ela diz *inconclusivo*". Ensina IA e senso crítico; não promete detecção; não vigia ninguém.

| # | Tarefa | Entregável verificável | Critério de aceitação | Depende de | Até |
|---|---|---|---|---|---|
| B1 | **R-25**: `npm ci` e cópia de `frontend/public/mediapipe/` para pendrive | Pasta presente; app abre sem rede | Lab detecta rosto em modo avião | — | S0 |
| B2 | **VJ-20** Modelo por caminho explícito (`VERAZ_MODEL_PATH`) + SHA-256 esperado; sem int8 e sem `deepfake_detector_custom.onnx` no fallback; `GET /api/v1/health` | `test_lab_health.py` | Hash errado ou arquivo ausente ⇒ `disponivel:false` | — | S1 |
| B3 | **VJ-21** `POST /api/v1/lab/analisar`: valida payload, gate de rosto/qualidade (reaproveita `imaging.py`), sessão por requisição, agregação (média + dispersão), 3 estados | `test_lab_decisao.py` | Sem modelo ⇒ INCONCLUSIVO/`modelo_indisponivel`; quadro borrado ⇒ INCONCLUSIVO/`baixa_qualidade`; sem rosto ⇒ `sem_rosto`; 17 quadros ⇒ 422; id desconhecido ⇒ 404; duas requisições seguidas não se influenciam | B2 | S1 (sem modelo) · S2 (completo) |
| B4 | **VJ-23** Amostras autorizadas: ≥ 1 vídeo real e ≥ 1 manipulado **de integrante adulto que consente**; `README_CONSENT.md` assinado; `GET /api/v1/lab/amostras` | Arquivos em `demo_assets_authorized/` (fora do Git) | Nenhuma celebridade, nenhum menor, nenhum terceiro | H-07 | S1 |
| B5 | **VJ-22** Textos pedagógicos por estado e motivo (`lab/textos.py`) | Textos revisados pelo Eu | Sem "real", "falso com certeza", "100%", "seguro"; cada texto diz o que fazer na vida real | B3 | S2 |
| B6 | **VJ-24** `<LabDetector/>`: escolher amostra → escolher transformação (original, compressão forte, desfoque, rosto pequeno) → extrair 8 quadros com MediaPipe + `cropFace` → enviar → mostrar estado, motivo, "o que fazer" e "detalhes técnicos" recolhidos | Componente no shell | A mesma amostra muda de estado com compressão forte; nenhum % na área principal | B3, B4, VJ-00 | S2 |
| B7 | **VJ-25** Plano B: backend fora ⇒ "Laboratório indisponível agora" + explicação + capturas rotuladas "resultado gravado em 21/11" | Testado com o backend desligado | Nenhum resultado gravado é apresentado como ao vivo | B6 | S3 |
| B8 | **VJ-26** `backend/models/MODEL_CARD.md` + `docs/MEASUREMENTS.md` | Arquivos | Hash, shapes, latência p50/p95 medida no notebook da demo, bases declaradas, limites, uso só didático; nenhum número sem comando | B2 | S3 |
| B9 | **VJ-27** `scripts/start_demo.ps1` (backend em `127.0.0.1` + frontend) | Script | Sobe em < 15 s em modo avião | B3 | S3 |
| P1 | **VJ-52** Calibração simples dos limiares com as amostras (`calibration.json`, N declarado) | Arquivo | `calibrado:true` só com o arquivo presente | S3 | depois de S3 |

**Não toca:** `engine/**`, `features/{golpes,missao,trilha,guardiao}/**`, `App.jsx`, `package.json`. Não cria rota de upload nem usa câmera. Não versiona `.onnx` nem mídia.

## 4. Cadu — motor antigolpe e "Posso enviar meus dados?"

**Por que este bloco:** é a lógica mais densa e mais testável do produto (regras explicáveis, muitos casos), e reúne tudo o que é "golpe" num só dono: motor, quiz, checador e Missão Família.

| # | Tarefa | Entregável verificável | Critério de aceitação | Depende de | Até |
|---|---|---|---|---|---|
| C1 | **VJ-01** Stubs de `QuizPrebunking`, `ChecadorScreen`, `MissaoScreen` | Build passa | Exports conforme §2 | VJ-00 | S0 |
| C2 | **VJ-10** `regras.json`: sinais (com regex e peso) e os 6 golpes P0 (Familiar em Apuros, Falsa Central, Falso Advogado, Falso Vendedor, Emprego dos Sonhos, Golpe da Tarefa) + `canais.json` (B.O. Fácil, Procon/MPPI, BC Protege+, MED 2.0, SaferNet) com fonte e `verificado_em` | Arquivos + teste de esquema | Textos e números só de FONTES_VERIFICADAS | — | S1 (≥ 3 golpes) · S2 (6) |
| C3 | **VJ-11** `casos_teste.json` | Arquivo | ≥ 5 positivos e ≥ 5 negativos por golpe; negativos realistas (mãe pedindo pão, banco avisando sem pedir senha, vaga real) | C2 | S1 (3 golpes) · S2 (6) |
| C4 | **VJ-12** `engine/antigolpe`: normalização (minúsculas, acentos, números escritos, "pix"/"p1x"), sinais, golpes, pedidos de dados, `posso_enviar`, ações, canais | `*.test.js` verdes | Contrato §4.1 exato; todos os casos passam; nunca "seguro"/"é golpe"; função pura, sem rede | C2, C3, VJ-00 | S1 (3 golpes) · S2 |
| C5 | **VJ-13** Tela 3 "Posso enviar meus dados?": colar texto, 3 exemplos em 1 clique, resultado com sinais destacados, resposta "Posso enviar?", ações e canais | Tela no shell | Resultado < 300 ms; texto colado não é guardado; aviso fixo de triagem educativa | C4 | S2 |
| C6 | **VJ-14** Tela 2 Missão Família: gerador de Palavra-Segredo (`crypto.getRandomValues`, lista de palavras local), checklist (2FA no WhatsApp, BC Protege+, salvar B.O. Fácil, MED 2.0), "missão cumprida" chama `onConcluir` | Tela no shell | Nada sai do aparelho; textos conferidos em FONTES_VERIFICADAS | C2 (canais) | S2 |
| C7 | **VJ-15** `<QuizPrebunking/>`: 3 cenários (Familiar em Apuros, Emprego dos Sonhos, Golpe da Tarefa) com feedback explicado | Componente | Cada resposta explica o sinal; cenários fictícios | C2 | S3 |
| P1 | **VJ-50** Web Share Target (Android) · **VJ-51** destaque dos trechos · **VJ-55** leitura em voz alta | — | — | S3 | depois de S3 |

**Não toca:** `backend/**`, `features/{lab,trilha,guardiao}/**`, `engine/mentoria/**`, `App.jsx`, `package.json`.

## 5. Eu — shell, mentoria segura, oportunidades e slides

| # | Tarefa | Entregável verificável | Critério de aceitação | Depende de | Até |
|---|---|---|---|---|---|
| E1 | **VJ-00** Vitest no `package.json` (`npm test`); `App.jsx` vira shell com rotas `#/trilha`, `#/missao`, `#/checar`, `#/guardiao`; monitor ao vivo movido para `src/legacy/LiveMonitorApp.jsx` (não roteado); stubs provisórios que cada dono substitui | Push na `escudo-veraz` | `npm run build` e `npm test` passam | — | S0 |
| E2 | **VJ-30** `engine/mentoria` + testes adversariais | `*.test.js` verdes | Contrato §4.2; ≥ 30 casos (número por extenso, com espaços/pontos, "me chama no zap", e-mail, @, chave Pix, link fora da lista); lista de controle sem falso bloqueio ("tenho 15 anos", "aula 3", "2027") | E1 | S1 |
| E3 | **VJ-32** Tela 1 Trilha: container + microlição "como uma IA aprende" (exemplos, treino, erro, *inconclusivo*) + `LabDetector` + `QuizPrebunking` | Tela | Fluxo Trilha → Missão → Checador → Guardião clicável | E1, B6, C7 (stubs servem até lá) | S2 |
| E4 | **VJ-31** Tela 4: Selo Guardião (JSON formato OB 3.0, não assinado, rotulado) + sala de mentoria (mentores fictícios "exemplo", professor visível, sem mensagem privada, denúncia) + oportunidades curadas | Tela | Telefone/CPF bloqueados ao vivo; oportunidades com link, fonte e data de verificação | E2 | S2 |
| E5 | Perguntas à organização na abertura (§8) e validação da narrativa com os mentores | Respostas anotadas neste arquivo | — | — | 21/11, 13h50–18h |
| E6 | **VJ-33** PWA (manifest + service worker) | — | Sem rede, as 4 telas abrem após recarregar | E1 | S3 |
| E7 | **VJ-40/41** Teste integrado em modo avião + capturas | Checklist §7 marcado | — | todos | S3 |
| E8 | **VJ-42** Deck de 10 slides em PDF a partir de [SLIDES_CONTEUDO.md](SLIDES_CONTEUDO.md) + ≥ 3 ensaios | `pitch/veraz-jovem.pdf` | < 10 MB; ensaio entre 165 e 175 s; todos os números ✅/⚠️ | E7 | 22/11, 10h |
| E9 | **VJ-43** Submissão na GRITE | Comprovante | — | E8 | 22/11, 11h30 |

**Não toca:** `backend/**`, `features/{lab,golpes,missao}/**`, `engine/antigolpe/**`, `data/golpes/**`.

## 6. Dependências

```
E1 (shell + Vitest) ─┬─► C1 stubs ─► C2 regras ─► C3 casos ─► C4 motor ─► C5 Tela 3
                     │                    └──────────────────────────────► C6 Tela 2, C7 quiz
                     ├─► E2 filtro ─► E4 Tela 4
                     ├─► B6 LabDetector ◄── B3 endpoint ◄── B2 modelo+hash
                     │                       ▲
                     │                  B4 amostras (H-07)
                     └─► E3 Tela 1 (usa B6 e C7)
Tudo ─► S3: E7 teste em modo avião + capturas ─► E8 deck ─► E9 submissão
```

## 7. Sincronizações e checklists

| Ponto | Pronto quando |
|---|---|
| **S0** (20/11, 22h30) | Prompts lidos; contratos §4 aceitos sem mudança; H-07 decidida; E1 combinado para até 23h59 |
| **S1** (21/11, 11h) | `npm test` verde com antigolpe (≥ 3 golpes) e filtro (≥ 15 casos); `pytest backend/tests/test_lab_*.py` verde; `/api/v1/lab/analisar` devolve INCONCLUSIVO sem modelo; amostras gravadas e consentimento assinado |
| **S2** (21/11, 17h) | As 4 telas com conteúdo real no shell; lab funcionando com o modelo; feedback dos mentores anotado |
| **S3** (21/11, 23h) | Checklist abaixo 100% marcado; capturas feitas |
| **S4** (22/11, 8h) | Bugs do S3 corrigidos; textos revisados (nenhum "seguro", "real", "100%", "é golpe"); números do deck conferidos em FONTES_VERIFICADAS |

Checklist do teste integrado (S3), no notebook da demo em **modo avião**:

- [ ] `scripts/start_demo.ps1` sobe tudo em < 15 s
- [ ] Trilha: microlição, lab com amostra real, com amostra manipulada e com compressão forte (INCONCLUSIVO), quiz
- [ ] Lab com o backend desligado mostra o plano B rotulado
- [ ] Missão: Palavra-Segredo gerada; checklist marcado
- [ ] Checador: os 3 exemplos + 1 mensagem legítima (não pode dar ALTO)
- [ ] Guardião: selo gerado; telefone e CPF bloqueados na sala; links das oportunidades com data
- [ ] Recarregar a página sem rede abre as 4 telas (PWA)
- [ ] `/api/v1/health` mostra o hash do fp32
- [ ] Nenhum dado pessoal pedido em nenhuma tela

## 8. Decisões e perguntas pendentes

| ID | Pergunta | Recomendação | Quem decide | Até |
|---|---|---|---|---|
| H-07 | Quem aparece nas amostras do lab, com qual ferramenta é feita a versão manipulada, quem assina o consentimento | Brenno (adulto, dono do detector), ferramenta de código aberto local; consentimento escrito no `README_CONSENT.md` | Brenno + equipe | S0 |
| H-12 | Quem fala no pitch e em qual parte | Eu: problema e solução (slides 1–5); Cadu: protótipo e segurança (6–7); Brenno: ecossistema, negócio e futuro (8–10). Ou uma só voz, se ensaiar melhor | Equipe | S2 |
| H-13 | Perguntas à organização na abertura | (1) A banca espera as duas frases do desafio integradas? (2) Podemos usar código feito antes do evento por um integrante (o detector)? (3) O pitch é só com o PDF ou pode haver demo ao vivo? (4) "Barreira de entrada" = menor barreira de implementação é melhor? | Eu pergunta | 21/11, 13h50 |
| H-01 | `main` = `escudo-veraz` até `5e52412` | Deixar como está; ninguém mexe na `main` nem na tag `v4.0.0` | Brenno | — |
| H-03 | Release `v4.0.0` com pesos treinados em bases não comerciais | Com o repo privado, a urgência caiu; revisar licenças antes de tornar público | Brenno | pós-evento |

Respostas da organização (preencher em 21/11): …

## 9. Regras de Git

- Todos trabalham na `escudo-veraz`. **Ninguém mexe na `main` nem na tag `v4.0.0`.**
- Antes de cada push: `git pull --rebase origin escudo-veraz`; depois `npm test` / `pytest` da sua área.
- Commits pequenos, em português, terminando com a linha `Co-Authored-By` que o Claude Code sugerir.
- Nunca versionar `.onnx`, mídia de pessoas ou `frontend/public/mediapipe/`.
- `git add` só dos arquivos da sua área (nada de `git add -A`).
- Sem `git push --force`, `git reset --hard` ou `git clean`.

---

## Anexo — plano anterior (Escudo Veraz), obsoleto

O plano de 3 frentes (A: IA/modelo; B: full-stack/segurança/demo; C: produto/pitch) e as decisões H-01 a H-11 estão em `git show 38dfdfe:docs/TEAM_PLAN.md`. Status das decisões antigas: H-01 e H-03 seguem acima; H-02 resolvida (repo privado); H-04 resolvida (dossiê e regulamento versionados pela equipe); H-05 → fp32 V2 (D-19); H-06 e H-08 → substituídas pelo Veraz Jovem (D-17); H-07 segue acima; H-09 → divisão deste plano; H-10 → não fazer fine-tuning (D-03); H-11 → entregas do Brenno viram B2 e B8.
