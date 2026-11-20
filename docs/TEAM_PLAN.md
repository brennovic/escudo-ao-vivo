# Plano da Equipe — Divisão em 3 Frentes e Decisões Pendentes

> Criado em 20/11/2026. As tarefas (T*) vêm de [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md). As decisões humanas (H*) precisam de resposta da equipe antes do início do sprint.
> Calendário: hoje (20/11) preparação · 21/11, 13h50, abertura do Ideathon · 22/11, 10h, *code freeze* · 22/11, 13h, prazo do PDF na GRITE · pitch de até 3 min.

## 1. Três frentes com donos de arquivos separados

O objetivo é que duas pessoas nunca editem os mesmos arquivos. Cada frente tem um dono e um revisor.

### Frente A — IA, Modelo e Avaliação
**Perfil:** quem treinou o detector (sugestão: Brenno). **Revisor:** Frente B.
**Arquivos:** `backend/analyzers/ml/**`, `backend/analyzers/custom_onnx_detector.py`, `backend/models/**`, `backend/scripts/{calibrate,evaluate,test_inference_video}.py`, `docs/MODEL_AUDIT.md`.

| Ordem | Tarefa | Prior. | Entregável verificável |
|---|---|---|---|
| A1 | Entregar as informações do **EfficientNet-B0 V2**: bases, contagem por classe, divisão, métricas, notebook/script, `.pth` | P0 | Seção preenchida em `backend/models/MODEL_CARD.md` |
| A2 | Model card + caminho/SHA-256 fixos + int8 e `deepfake_detector_custom.onnx` fora do fallback automático (T0.3, D-13, D-14) | P0 | `/health` mostra o hash; hash errado ⇒ modelo não carrega |
| A3 | `DetectorAdapter` + `DetectorSession` (estado por conexão) + `NullDetector` (T1.1, T1.2) | P0 | `test_adapter_sessions.py` verde |
| A4 | `DecisionGate` em 3 estados (T1.3): sem modelo ou qualidade ruim ⇒ INCONCLUSIVO | P0 | `test_decision_3states.py` verde |
| A5 | Gravar ≥10 clipes **reais autorizados** da equipe e medir FPR e latência no notebook da demo (T4.3) | P0 | `docs/MEASUREMENTS.md` com números medidos |
| A6 | Gerar a mídia **manipulada autorizada** (integrante adulto, com consentimento) para o cenário 2 (T4.1) | P0 | Arquivo + `README_CONSENT.md` |
| A7 | Calibração com os clipes da equipe (T5.1) | P1 | `models/calibration.json` com N declarado |
| A8 | XAI por oclusão (ou Grad-CAM com o `.pth`) só em `/verificar` (T5.2) | P1 | Mapa oculto em INCONCLUSIVO + teste de randomização |

### Frente B — Full-stack, Segurança e Demo
**Perfil:** quem integra com o Claude Code. **Revisor:** Frente A (contratos de ML) e Frente C (textos).
**Arquivos:** `backend/main.py`, `backend/analyzers/analyzer.py`, `backend/routers/**`, `backend/provenance/**`, `backend/context/engine.py`, `backend/security/**`, `backend/requirements*.txt`, `backend/tests/**` (exceto os testes de ML da Frente A), `frontend/src/**` (exceto `frontend/src/content/**`), `scripts/start_demo*`.

| Ordem | Tarefa | Prior. | Entregável verificável |
|---|---|---|---|
| B1 | Fixar dependências + testes sem rede/artefato com `skipif` (T0.4, T0.5) | P0 | `pytest` verde em venv limpo |
| B2 | Congelar os **contratos JSON** (`/health`, WS, `/analyze/context`, `/analyze/media`) | P0 | `docs/API_CONTRACTS.md` aprovado por A e C |
| B3 | Integrar o gate de A no `analyze_frame`, eliminar o "safe" sem modelo, corrigir o reset de 1,5 s (T1.4, T1.5, R-21) | P0 | Testes de contrato do WS verdes |
| B4 | Leitor C2PA com 5 estados (T3.3) | P0 | `test_c2pa_reader.py` verde |
| B5 | Motor antigolpe (engine) lendo o catálogo de regras da Frente C + `POST /analyze/context` (T3.1, T3.2) | P0 | Casos de teste de C passam |
| B6 | `POST /analyze/media` com upload seguro e descarte (T3.5) | P0 | 415, 413 e pasta temporária vazia testados |
| B7 | UI ao vivo em 3 estados, sem % e sem heatmap heurístico (T2.1–T2.4) | P0 | Revisão visual com C |
| B8 | Página `/verificar` (T3.6) | P0 | Fluxo completo < 5 s local |
| B9 | `start_demo` + teste em modo avião (T4.2) | P0 | Sobe em < 15 s sem internet |
| B10 | Assinar a mídia autêntica com certificado de teste C2PA (T3.4) | P0 | Leitor retorna VALIDA |
| B11 | `/escola` e PWA offline (T5.3, T5.6) com o conteúdo de C | P1 | Funciona sem rede |

### Frente C — Produto, Conteúdo, Negócio e Pitch
**Perfil:** quem apresenta. **Revisor:** A (afirmações técnicas) e B (viabilidade).
**Arquivos:** `backend/context/rules/*.json` e `piaui_channels.json` (dados), `frontend/src/content/**` (textos, roteiros), `demo_assets_authorized/README_CONSENT.md`, `pitch/**`, `docs/{PITCH,QA_BANCA}.md`.

| Ordem | Tarefa | Prior. | Entregável verificável |
|---|---|---|---|
| C1 | Catálogo de golpes em dados (Familiar em Apuros, Falsa Central, Falso Advogado, Falso Vendedor/Boleto, Emprego dos Sonhos/Falsa Mentoria IA, dados sensíveis): sinais, explicação, ações e **5 exemplos positivos + 5 negativos por golpe** | P0 | JSON + casos de teste entregues a B |
| C2 | Canais oficiais verificados (BO Fácil, Procon/MPPI, SaferNet, Disque 100, Ligue 180, BC Protege+, MED), com fonte e data de consulta | P0 | `piaui_channels.json` com fontes |
| C3 | Textos da UI dos 3 estados + aviso de privacidade + rota sem upload para montagem íntima | P0 | Revisado contra "nada de 100% real" |
| C4 | Termo de consentimento e roteiro dos 3 cenários da demo (com A) | P0 | `README_CONSENT.md` assinado |
| C5 | Deck de 10 slides em PDF + roteiros de 180 s e 120 s | P0 | PDF < 10 MB; ensaio entre 170 e 175 s |
| C6 | Perguntas à organização na abertura (21/11, 13h50): peso da 2ª pergunta do desafio, uso de código e modelos prévios | P0 | Respostas registradas neste arquivo |
| C7 | Roteiros dos 3 microcenários de prebunking + Missão Familiar + trilha Guardiões de IA (H-08) | P1 | Conteúdo em `frontend/src/content/` |
| C8 | Submissão na GRITE entre 11h30 e 12h de 22/11 | P0 | Comprovante |

### Dependências entre as frentes

```
B2 (contratos) ──► A3/A4 ──► B3 ──► B7
   │           └─► C1/C2 ──► B5 ──► B8 ──► B9 ──► C5 (capturas reais)
   └─► B4 ──► B10 (precisa de C4/A6 para a mídia)
A5/A6 (clipes autorizados) ──► A7 (calibração) e C5 (capturas)
```

Pontos de sincronização: **hoje à noite** (contratos congelados e decisões H respondidas) · **21/11, 16h** (núcleo backend) · **21/11, 22h** (1º teste integrado offline) · **22/11, 10h** (freeze).

## 2. Decisões humanas pendentes

| ID | Decisão | Opções | Recomendação | Quem decide | Até |
|---|---|---|---|---|---|
| H-01 | A `main` recebeu os mesmos commits da `escudo-veraz` | (a) Deixar como está e congelar a `main`; o original fica na tag `v4.0.0`. (b) Voltar a `main` para `v4.0.0` (*force push*, destrutivo) | **(a)**: nada se perde, e a tag preserva o original | Brenno (dono do repo) | hoje |
| H-02 | O repositório é **público** | (a) Tornar privado até depois do pitch. (b) Manter público sem enviar docs e estratégia. (c) Manter público com tudo | **(a)**: a auditoria e o plano revelam a estratégia às outras equipes; reabrir depois como open source (o regulamento incentiva, item 1.3.1) | Equipe; Brenno executa | hoje |
| H-03 | A Release `v4.0.0` publica pesos treinados em bases de uso não comercial | (a) Manter. (b) Tornar privada ou remover até checar as licenças | **(b)** enquanto o repo for público | Brenno | antes do evento |
| H-04 | Versionar o dossiê e o PDF do regulamento no repositório? | Sim / Não | **Não**: o dossiê é estratégia; o regulamento é documento de terceiros (basta citar) | Equipe | hoje |
| H-05 | Modelo da demo | (a) EfficientNet-B0 V2 fp32. (b) ConvNeXt v4. (c) Nenhum (só C2PA + antigolpe) | **(a)**, com INCONCLUSIVO como padrão seguro; (c) é o plano B automático | A + equipe | hoje |
| H-06 | Peça central da demo e dos slides | (a) Fluxo `/verificar` (arquivo + mensagem), com o modo ao vivo como bônus/"Elemento Futuro". (b) Modo ao vivo como centro | **(a)**: funciona no celular, cobre golpes sem deepfake e é o caso INCONCLUSIVO + antigolpe do dossiê; o ao vivo entra em 1 captura e no Q&A | Equipe | hoje |
| H-07 | Quem aparece na mídia manipulada autorizada, com qual ferramenta, e quem assina o consentimento | — | Um integrante adulto; nenhum clipe de celebridade (Silvio Santos/Elon Musk ficam fora) | Equipe | hoje |
| H-08 | Peso da 2ª pergunta do desafio ("jovens do interior / IA / mentoria segura / dados"), que **está no regulamento** | (a) Tela real Guardiões de IA + ~20% do pitch. (b) Só menção no slide 7 | **(a)**, e confirmar na abertura (C6) | Equipe; C pergunta à organização | 21/11, 13h50 |
| H-09 | Nomes nas frentes A, B e C e quem apresenta o pitch | — | A = Brenno; B = quem opera o Claude Code; C = quem apresenta | Equipe | hoje |
| H-10 | Fine-tuning com frames da telemetria antes do evento | Sim / Não | **Não**: sem tempo para validar, e os frames contêm rostos de terceiros | A + equipe | hoje |
| H-11 | Entregas pendentes do Brenno e prazo | Informações de treino do V2; `.pth`; CSVs de telemetria; esclarecer qual arquivo é `deepfake_detector_custom.onnx` (o script de exportação do ViT grava com esse nome) | Hoje à noite: pelo menos as bases e a divisão do V2 | Brenno | hoje |
