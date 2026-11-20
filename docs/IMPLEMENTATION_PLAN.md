# Plano de Implementação

## Atualização de 20/11/2026 (noite) — Plano do Veraz Jovem (vigente)

> Substitui as Fases 0–6 abaixo, que eram do "Escudo Veraz" e ficam como histórico (status de cada uma na tabela de transição no fim desta seção).
> Arquitetura e contratos: [TARGET_ARCHITECTURE.md](TARGET_ARCHITECTURE.md). Donos, horários e critérios por pessoa: [TEAM_PLAN.md](TEAM_PLAN.md). Números: só [FONTES_VERIFICADAS.md](FONTES_VERIFICADAS.md).
> **Code freeze: 22/11, 10h.** PDF na GRITE: até 13h de 22/11 (meta: 11h30).

### P0 — sem isso não há demo honesta (até o freeze)

| ID | Tarefa | Dono | Depende de | Critério de aceitação |
|---|---|---|---|---|
| VJ-00 | Vitest no `package.json`; `npm test` roda; shell com as 4 rotas importando stubs de cada dono; monitor ao vivo movido para `src/legacy/` sem ser roteado | Eu | — | `npm run build` e `npm test` passam; as 4 rotas abrem |
| VJ-01 | Stubs dos componentes de cada dono exportando o nome combinado (`LabDetector`, `QuizPrebunking`, `ChecadorScreen`, `MissaoScreen`) | Cada dono | VJ-00 | Build passa com os stubs |
| VJ-10 | `regras.json` com os 6 golpes P0 e sinais de pedido de dados | Cadu | — | Validação do esquema no teste |
| VJ-11 | `casos_teste.json` com ≥ 5 positivos e ≥ 5 negativos por golpe | Cadu | VJ-10 | Arquivo revisado por Eu |
| VJ-12 | `engine/antigolpe` conforme contrato §4.1 | Cadu | VJ-10 | Todos os casos de teste passam; nenhuma saída com "seguro" ou "é golpe" |
| VJ-13 | Tela 3 "Posso enviar meus dados?" (colar texto, resultado explicado, ações, canais) | Cadu | VJ-12 | 3 exemplos prontos em 1 clique; resultado em < 300 ms |
| VJ-14 | Tela 2 Missão Família (Palavra-Segredo local, checklist 2FA/BC Protege+/B.O. Fácil/MED 2.0) | Cadu | VJ-00 | Textos batem com FONTES_VERIFICADAS; nada sai do aparelho |
| VJ-15 | `<QuizPrebunking/>` com 3 cenários (Familiar em Apuros, Emprego dos Sonhos, Golpe da Tarefa) | Cadu | VJ-10 | Feedback explicado em cada resposta |
| VJ-20 | Backend do lab: modelo por caminho explícito + SHA-256; sem int8 nem `deepfake_detector_custom.onnx` no fallback; `GET /api/v1/health` | Brenno | — | Hash errado ⇒ `disponivel:false`; teste pytest |
| VJ-21 | `POST /api/v1/lab/analisar`: gate de rosto/qualidade, sessão por requisição, agregação e 3 estados (contrato §4.5) | Brenno | VJ-20 | Sem modelo ⇒ INCONCLUSIVO; quadro borrado ⇒ INCONCLUSIVO; duas requisições não se influenciam |
| VJ-22 | Mensagens pedagógicas por estado e motivo (`lab/textos.py`) | Brenno | VJ-21 | Revisadas por Eu (sem "real", "100%", "seguro") |
| VJ-23 | Amostras autorizadas (≥ 1 real e ≥ 1 manipulada de integrante adulto) + `README_CONSENT.md` + `GET /api/v1/lab/amostras` | Brenno | — | Consentimento escrito; mídia fora do Git |
| VJ-24 | `<LabDetector/>`: escolher amostra → transformação → extrair 8 quadros com MediaPipe → enviar → mostrar estado, motivo, "o que fazer" e "detalhes técnicos" recolhidos | Brenno | VJ-21 | Mesma amostra dá resultados diferentes com compressão forte (demonstra o INCONCLUSIVO) |
| VJ-25 | Plano B do lab: backend fora ⇒ explicação + capturas rotuladas "resultado gravado em 21/11" | Brenno | VJ-24 | Testado com o backend desligado |
| VJ-26 | `MODEL_CARD.md` (hash, shapes, latência medida, limites, dados de treino declarados) + medições em `docs/MEASUREMENTS.md` | Brenno | VJ-20 | Nenhum número sem comando executado |
| VJ-27 | `scripts/start_demo.ps1` sobe backend e frontend | Brenno | VJ-21 | Sobe em < 15 s em modo avião |
| VJ-30 | `engine/mentoria` conforme contrato §4.2 + testes adversariais (número por extenso, com espaços, com pontos, "me chama no zap") | Eu | VJ-00 | ≥ 30 casos; nenhum falso bloqueio em frases comuns da lista de controle |
| VJ-31 | Tela 4: Selo Guardião (JSON formato OB 3.0, não assinado, rotulado) + sala de mentoria (mentores fictícios rotulados "exemplo", sem mensagem privada, botão de denúncia) + oportunidades curadas | Eu | VJ-30 | Digitar telefone ou CPF é bloqueado ao vivo; links e datas batem com FONTES_VERIFICADAS |
| VJ-32 | Tela 1: container da Trilha + microlição "como uma IA aprende" (integra `LabDetector` e `QuizPrebunking`) | Eu | VJ-01 | Fluxo Trilha → Missão → Checador → Guardião clicável de ponta a ponta |
| VJ-33 | PWA: manifest + service worker cacheando o build | Eu | VJ-00 | Recarregar sem rede abre as 4 telas |
| VJ-40 | Teste integrado em modo avião no notebook da demo | Todos | tudo acima | Checklist do TEAM_PLAN marcado |
| VJ-41 | Capturas reais das telas para o slide 6 | Eu | VJ-40 | Capturas sem edição de conteúdo |
| VJ-42 | Deck de 10 slides em PDF + roteiro de 180 s ([SLIDES_CONTEUDO.md](SLIDES_CONTEUDO.md)) | Eu | VJ-41 | Ensaio entre 165 e 175 s; todos os números com ✅/⚠️ |
| VJ-43 | Submissão na GRITE | Eu | VJ-42 | Comprovante até 11h30 de 22/11 |

### P1 — se sobrar tempo depois do P0 estável

| ID | Tarefa | Dono |
|---|---|---|
| VJ-50 | Web Share Target no Android (compartilhar do WhatsApp direto para o checador) | Cadu |
| VJ-51 | Explicar no checador por que cada sinal pesa (destaque do trecho no texto) | Cadu |
| VJ-52 | Calibração simples dos limiares do lab com as amostras autorizadas (`calibration.json`, N declarado) | Brenno |
| VJ-53 | Painel "para a família" em linguagem simples (visual law) com o que o aluno fez, sem dados pessoais | Eu |
| VJ-54 | Exportar o selo como arquivo `.json` e cartão com QR que aponta para a explicação do formato | Eu |
| VJ-55 | Leitura em voz alta (Web Speech) do resultado do checador para idosos | Cadu |

### P2 — pós-evento (roadmap do slide 10)

`onnxruntime-web` no laboratório (sem servidor); bot de WhatsApp opt-in reaproveitando `regras.json`; selo assinado (Open Badges 3.0 / W3C VC 2.0) por emissor institucional; login escolar com sinal etário sem biometria; painel parental (ECA Digital, arts. 17–18); orientador vocacional com LLM soberano sob mediação docente; credenciamento de mentores com certidões (art. 59-A do ECA); C2PA como conteúdo da trilha; retreino do detector com bases licenciadas e protocolo por identidade.

### Testes obrigatórios (Veraz Jovem)

- `npm test`: casos do antigolpe (positivos e negativos por golpe), filtro da mentoria (adversariais e controle), validação do esquema de `regras.json` e `oportunidades.json`.
- `pytest backend/tests/test_lab_*.py`: hash, sem modelo ⇒ INCONCLUSIVO, gate, sessões isoladas, limites do payload (422/404).
- `npm run build` num clone limpo; demo em modo avião.
- Revisão humana de todos os textos de tela: nenhum "seguro", "real", "100%", "é golpe"; nenhum número fora de FONTES_VERIFICADAS.

### Transição: o que acontece com as fases antigas

| Fase antiga | Status |
|---|---|
| Fase 0 (desbloqueio) | T0.1 ✅, T0.2 ✅; T0.3 → VJ-20/VJ-26; T0.4/T0.5 → dentro de VJ-20 (Brenno), restritos ao que o lab usa |
| Fase 1 (decisão honesta) | Absorvida por VJ-20 a VJ-22, no endpoint do laboratório em vez do WebSocket |
| Fase 2 (UX do modo ao vivo) | **Obsoleta** (monitor ao vivo fora da jornada) |
| Fase 3 (C2PA, upload, `/verificar`, antigolpe em Python) | **Obsoleta**; o antigolpe renasce como VJ-10 a VJ-13 no navegador |
| Fase 4 (demo) | Reescrita como VJ-23, VJ-27, VJ-40, VJ-41 |
| Fase 5 (diferenciais) | T5.3/T5.4 viraram P0 (Telas 1, 2 e 4); T5.6 → VJ-33; T5.7 → VJ-55; T5.1 → VJ-52; demais obsoletas |
| Fase 6 (pós-evento) | Substituída pelo P2 acima |

---

## Histórico — Plano do Escudo Veraz (19–20/11/2026), obsoleto

# Plano de Implementação — Escudo Veraz sobre o `escudo-ao-vivo`

> Estratégia C (híbrida). Branch `escudo-veraz`. Tarefas pequenas, verificáveis e em ordem de dependência.
> Regra geral: o sistema deve continuar funcional quando qualquer componente experimental de IA estiver indisponível.

> **Status em 20/11:** T0.1 ✅ (branch criada pelo autor; `main` também atualizada — ver H-01). T0.2 ✅ (`src/lib/` versionada; build ok). T0.3 ⚠️ (o fp32 V2 foi recebido com hash, mas falta model card e a verificação de hash no código). As perguntas ao autor foram respondidas para o v4, e o modelo mudou para EfficientNet-B0 V2: ver [MODEL_AUDIT.md §0.2](MODEL_AUDIT.md). A divisão de trabalho entre as 3 pessoas está em [TEAM_PLAN.md](TEAM_PLAN.md).

## Prioridades

- **P0** — essencial para um protótipo confiável e honesto até 22/11, 10h (code freeze sugerido pelo dossiê).
- **P1** — diferenciais depois do núcleo estável.
- **P2** — evolução pós-evento (MVP / aceleração).

## Fase 0 — Desbloqueio e reprodutibilidade (P0)

| ID | Tarefa | Depende de | Critério de aceitação | Teste | Revisão humana |
|---|---|---|---|---|---|
| T0.1 | Criar branch `escudo-veraz` a partir de `main@0ade9b8` (e tag `escudo-ao-vivo-v0`, se autorizado) | — | `main` inalterada | `git log main` igual | Autorização do líder |
| T0.2 | Recuperar `frontend/src/lib/*` com o autor; corrigir `.gitignore` (`lib/` → `/backend/lib/` ou remover) | autor | `npm ci && npm run build` passa num clone limpo | build | Autor confere os arquivos |
| T0.3 | Obter o `.onnx` v4 fora do Git; registrar SHA-256, tamanho, origem em `models/MODEL_CARD.md` | autor | Arquivo carrega; hash documentado | `test_onnx_detector` passa localmente | Autor |
| T0.4 | Fixar versões em `backend/requirements.txt`; mover `torch`, `transformers`, `lightgbm` para `requirements-optional.txt`; incluir `pandas`, `pyarrow`, `scikit-learn`, `c2pa-python` | — | `pip install -r requirements.txt` em venv limpo + `pytest` sem erros de coleta | pytest | — |
| T0.5 | Testes que exigem artefato/rede viram `skipif` quando o artefato falta | T0.4 | Suíte verde num clone sem `.onnx` | pytest | — |

## Fase 1 — Núcleo de decisão honesta (P0)

| ID | Tarefa | Depende de | Critério de aceitação | Teste |
|---|---|---|---|---|
| T1.1 | `ml/base.py`: `DetectorAdapter`, `DetectorSession`, `DetectionResult`, `DecisionState` | T0.5 | Tipos importáveis; sem lógica nova | unit |
| T1.2 | `ml/adapters/team_onnx.py` encapsula `CustomONNXDetector` com **estado por sessão**, erro explícito e latência medida; `ml/adapters/null.py` | T1.1 | Duas sessões simultâneas não se influenciam; exceção ⇒ `inference_error` | `test_adapter_sessions.py` |
| T1.3 | `ml/decision.py`: `DecisionGate` (qualidade → INCONCLUSIVO; sem modelo → INCONCLUSIVO; banda de incerteza; dispersão) lendo `models/calibration.json` opcional | T1.1 | Sem modelo **nunca** retorna SEM_INDICIOS/`safe`; imagem borrada ⇒ INCONCLUSIVO | `test_decision_3states.py` |
| T1.4 | Plugar o gate no `analyze_frame` do modo ONNX, substituindo fusão 85/15 (manter `LEGACY_FUSION=1` para comparação) e removendo `confidence: high` fixo | T1.2, T1.3 | Contrato WS anterior preservado + campos novos; testes antigos passam | `test_onnx_detector.py`, `test_pipeline.py` |
| T1.5 | `/health` informa modelo (id, disponível, hash) e C2PA | T1.2 | JSON conforme TARGET_ARCHITECTURE §3 | `test_health.py` |

## Fase 2 — UX do modo ao vivo (P0)

| ID | Tarefa | Depende de | Critério de aceitação | Teste |
|---|---|---|---|---|
| T2.1 | `ShieldStatus` em 3 estados com os textos do dossiê; % só em "detalhes técnicos" | T1.4 | Nenhum % na tela principal; "sem indícios" sempre com aviso de não-garantia | revisão visual + snapshot |
| T2.2 | Remover heatmap heurístico da sobreposição principal (ou rotular "sinal heurístico, não é o modelo") | T1.4 | Nenhum mapa sem rótulo | revisão visual |
| T2.3 | Voz: frase única para INDICIOS ("Atenção: indícios de manipulação. Confirme por outro canal antes de qualquer Pix.") | T2.1 | Sem "deepfake detectado" | revisão |
| T2.4 | Faixa "SIMULAÇÃO" visível em `?demo=1`/`MOCK_MODE` | — | Impossível confundir mock com real | revisão |

## Fase 3 — Camadas novas (P0)

| ID | Tarefa | Depende de | Critério de aceitação | Teste |
|---|---|---|---|---|
| T3.1 | `context/scam_rules.py` + `piaui_channels.json`: Familiar em Apuros, Falsa Central, Falso Advogado, Falso Vendedor/Boleto, Emprego dos Sonhos/Falsa Mentoria IA, pedido de dados sensíveis; saída explicável + ações | T0.4 | Exemplos positivos e negativos por golpe; nunca afirma "é golpe" | `test_scam_rules.py` |
| T3.2 | `POST /api/v1/analyze/context` | T3.1 | Contrato congelado | `test_api_context.py` |
| T3.3 | `provenance/c2pa_reader.py`: VALIDA, IA_DECLARADA, INVALIDA, AUSENTE, INDISPONIVEL | T0.4 | Sem manifesto ⇒ AUSENTE com aviso "não indica falsificação"; corrompido ⇒ INVALIDA | `test_c2pa_reader.py` |
| T3.4 | Assinar 1 mídia autorizada com certificado de teste (c2pa `Builder` ou c2patool) | T3.3 | Leitor retorna VALIDA (emissor de teste) | manual + teste |
| T3.5 | `POST /api/v1/analyze/media`: magic bytes, limites, UUID, tmp 0700, `finally` delete; imagem e vídeo ≤30 s (8 quadros); recortes faciais do browser (D-08) | T1.3, T3.3 | Spoof ⇒ 415; >limite ⇒ 413; pasta tmp vazia após sucesso e erro | `test_api_security.py` |
| T3.6 | Página `/verificar` (arquivo + texto colado) com 3 cartões e ações (Palavra-Segredo, BO Fácil, MED) | T3.2, T3.5 | Fluxo completo em <5 s local | e2e manual |

## Fase 4 — Demo e empacotamento (P0)

| ID | Tarefa | Critério de aceitação |
|---|---|---|
| T4.1 | 3 ativos autorizados (`demo_assets_authorized/` + `README_CONSENT.md`): autêntico assinado; manipulado autorizado; comprimido + texto "Oi mãe, troquei de número…" | Só adultos da equipe, consentimento escrito |
| T4.2 | `scripts/start_demo` (PowerShell e sh): sobe backend em `127.0.0.1` + frontend | Sobe em <15 s, em modo avião |
| T4.3 | Medir e registrar: latência p50/p95 do ONNX no notebook da demo; resultado dos 3 cenários; FPR em ≥10 clipes reais da equipe | Números em `docs/MEASUREMENTS.md`, nenhum inventado |
| T4.4 | Capturas HD reais para o slide 5 | Capturas sem edição |

## Fase 5 — Diferenciais (P1)

| ID | Tarefa |
|---|---|
| T5.1 | Calibração com clipes da equipe via telemetria (`ESCUDO_LOG=1` + `/label`) → `calibration.json` (temperatura/Platt, τ_baixo/τ_alto, ECE), com N explicitado |
| T5.2 | XAI por oclusão no ONNX para `/verificar` (oculto em INCONCLUSIVO, aviso de não-laudo, teste de randomização de pesos) |
| T5.3 | `/escola`: 3 microcenários de prebunking (90 s) offline, gerador de Palavra-Segredo local, Missão Familiar |
| T5.4 | Trilha *Jovens Guardiões de IA*: verificador de vaga/mentoria (reusa T3.1) + checklist "o que nunca enviar" (RG, selfie, senha) + programas oficiais (Seduc IA, CapacitIA, PIT) |
| T5.5 | Varredura de robustez (JPEG/resize/H.264) nos clipes da equipe |
| T5.6 | PWA (Service Worker) para `/escola` e `/verificar` offline no celular |
| T5.7 | Leitura em áudio pt-BR dos resultados (Web Speech, já usada no app) |

## Fase 6 — Pós-evento (P2)

Áudio anti-spoofing pt-BR (ParlaSpoof-BR/BRSpeech-DF), retreino com protocolo por identidade e bases licenciadas, modelo temporal, ONNX Web/edge, bot WhatsApp, painel territorial anônimo, emissão C2PA institucional.

## Ordem de execução (dependências)

```
T0.1 → T0.2 ─┐
       T0.3 ─┤
       T0.4 → T0.5 → T1.1 → T1.2 ─┬→ T1.4 → T2.1 → T2.2 → T2.3
                          T1.3 ───┘   T1.5
       T0.4 → T3.1 → T3.2 ─────────────────────────┐
       T0.4 → T3.3 → T3.4                          ├→ T3.6 → T4.x
                 T1.3 + T3.3 → T3.5 ───────────────┘
```
T3.1–T3.3 não dependem do modelo e podem andar em paralelo ao desbloqueio com o autor.

## Testes obrigatórios (resumo)

- Sessões isoladas no detector; INCONCLUSIVO sem modelo; INCONCLUSIVO com imagem degradada.
- Upload: spoof de extensão (415), tamanho (413), pasta temporária vazia após sucesso **e** após erro.
- C2PA: ausente, inválido, válido (com ativo de teste).
- Regras de golpe: positivos e negativos por categoria; nenhuma saída afirma fraude como fato.
- Build do frontend em clone limpo; demo em modo avião.

## Pontos de revisão humana

1. Antes de T0.1: líder autoriza branch/tag.
2. Após T0.2/T0.3: autor confirma arquivos e pré-processamento de treino.
3. Após T1.4: comparar decisão antiga × nova nos mesmos clipes.
4. Antes de T4.1: consentimento escrito dos integrantes que aparecem.
5. Antes do freeze: revisão de todos os textos da UI (nada de "100% real").

## Perguntas ao integrante responsável pelo detector

1. Onde está o `deepfake_detector_custom.onnx` v4? Pode compartilhar fora do Git (com SHA-256)? Existe o checkpoint PyTorch (`.pt/.pth`)?
2. Pode enviar a pasta `frontend/src/lib/` (blink, landmarkJitter, frame, mock, status)? Ela não foi para o GitHub por causa da regra `lib/` do `.gitignore`.
3. Onde foi treinado (Colab/Kaggle/local)? Há notebook, script, seed e logs (curvas, métricas por época)?
4. Quais datasets exatamente, com quantas amostras por classe? O que é "Manjil-190k" (link e licença)? Como o SBI foi gerado e com qual código?
5. Como foi a divisão treino/val/teste? Separou por identidade e por vídeo-fonte? Frames do mesmo vídeo podem estar nos dois lados?
6. Qual pré-processamento no treino: detector facial, margem do recorte (10%? 30%?), resolução, aumento de dados (JPEG, blur, resize)?
7. Quais métricas obteve (AUC, acurácia, F1) e em qual conjunto? Testou em algum dataset que **não** entrou no treino?
8. A classe 1 é mesmo "fake" no export ONNX? A saída é logit (sem softmax interno)?
9. Qual latência você observou e em qual CPU?
10. O treino ainda está rodando ou planejado? Não vamos interromper nada — só precisamos saber.
11. O que o `cropFace` do frontend envia hoje: só o rosto com 10% de margem ou cabeça + ombros (o comentário de `CROP_SIZE` sugere a segunda opção)?
12. Os limiares 0,40/0,70 e a fusão 85/15 foram escolhidos com base em quais clipes? Pode compartilhar os CSVs de telemetria?
13. Você concorda em trabalharmos numa branch `escudo-veraz` sem tocar na `main`?
