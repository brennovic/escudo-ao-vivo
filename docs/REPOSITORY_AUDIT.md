# Auditoria do Repositório — `escudo-ao-vivo`

> ⚠️ **Nota de 20/11/2026 (noite):** auditoria **válida como retrato do código**, mas escrita para o Escudo Veraz. As recomendações sobre monitor ao vivo, `/verificar`, upload e C2PA estão **obsoletas** (D-25). O que vale para o Veraz Jovem: achados sobre o backend, o detector ONNX, o `cropFace` e os testes, usados pelo laboratório didático. Plano vigente: [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md).

> Data da auditoria: 19/11/2026, **atualizada em 20/11/2026** · Escopo: leitura completa do código, testes seguros executados localmente, sem alterações em código, dados, checkpoints ou Git.
> Documentos relacionados: [MODEL_AUDIT.md](MODEL_AUDIT.md) · [TECHNICAL_RISKS.md](TECHNICAL_RISKS.md) · [REUSE_STRATEGY.md](REUSE_STRATEGY.md)

## 0. Atualização de 20/11

| Item | Antes (19/11, `0ade9b8`) | Agora (`origin/escudo-veraz` = `origin/main` = `5e52412`) |
|---|---|---|
| Branches | só `main` | `escudo-veraz` criada, mas a `main` recebeu os **mesmos commits**; o estado original ficou preservado na tag `v4.0.0` |
| Visibilidade | — | **Repositório público** no GitHub; a Release `v4.0.0` publica o ConvNeXt v4 (111 MB) |
| `frontend/src/lib/` | ausente | ✅ incluída; `npm ci && npm run build` passa |
| Modelo padrão | ConvNeXt-Tiny v4 (ausente) | EfficientNet-B0 V2 fp32/int8 (fora do Git; recebidos à parte) — ver [MODEL_AUDIT.md §0](MODEL_AUDIT.md) |
| Testes | 27 passaram, 6 falharam | **41 passaram, 2 falharam** (só o modo ViT, por falta de `torch`), usando o fp32 V2 |
| Scripts novos | — | `scripts/test_inference_video.py` (benchmark/comparação), `scripts/export_vit_onnx.py` (exporta ViT do HF **com o nome `deepfake_detector_custom.onnx`**), `scripts/upload_release.py` (recebe token do GitHub como argumento; nenhum token foi versionado) |
| Rotas novas | — | `POST /reset`, `GET /model-info` |
| Fallback sem modelo | `safe` | **continua `safe`** |

As seções abaixo descrevem a auditoria original. Os riscos foram reclassificados em [TECHNICAL_RISKS.md](TECHNICAL_RISKS.md).

## 1. Estado do Git

| Item | Evidência |
|---|---|
| Remoto | `origin = github.com/brennovic/escudo-ao-vivo` |
| Branch | apenas `main`, sincronizada com `origin/main` |
| Histórico | 7 commits, **todos em 19/11/2026 entre 11h04 e 17h12**, mesmo autor |
| Não rastreados | `Estratégia Ideathon Campus Party Piauí.md` (dossiê) e `REGULAMENTO-IDEATHON_-_CPWPiaui3.pdf` |
| Pasta-mãe | `ideathon-brenno-repo/` **não é** repositório Git; o repo real é `escudo-ao-vivo/` |

Sequência de commits (evolução do detector):

1. `1016277` commit inicial: ViT via Transformers + motor forense tabular
2. `314ed94` detector EfficientNet-B0 em ONNX
3. `045a2f1` múltiplos rostos + seleção + reset de EMA
4. `320cda5` ajustes de sensibilidade do MediaPipe
5. `12f359a` margem facial + fusão "85% ONNX" + telemetria
6. `a52c9d8` troca para "modelo v4 ConvNeXt-Tiny" (só muda strings/nomes; o arquivo não está no repo)
7. `0ade9b8` logger de telemetria com pose, script de AUC por feature

Leitura: o projeto é muito recente e foi iterado rapidamente no mesmo dia, trocando de modelo três vezes (ViT → EfficientNet-B0 → ConvNeXt-Tiny). Os commits são bem descritos, mas cada troca deixou resíduos (configurações e caminhos de modelos antigos).

## 2. O que o produto é hoje

**Escudo ao Vivo**: um detector *em tempo real* de manipulação facial em **videochamadas**. O usuário compartilha a aba da chamada (Screen Capture API); o navegador roda MediaPipe Face Landmarker localmente; 1 vez por segundo envia ao backend um recorte JPEG 384×384 do rosto selecionado + polígonos de landmarks + estatísticas de piscada/tremor, via WebSocket. O backend devolve status (`analyzing` / `safe` / `warning` / `deepfake`), risco 0–1, motivos e uma grade de "mapa de calor".

Isso **não** é o fluxo central do dossiê (upload de arquivo/mensagem pelo celular com C2PA + triagem em 3 estados + motor antigolpe + módulo escolar). A sobreposição é a Camada 2 (triagem visual). Ver [REUSE_STRATEGY.md](REUSE_STRATEGY.md).

## 3. Arquitetura atual identificada

```
Navegador (Chrome desktop)                                  Backend (Python, FastAPI)
┌──────────────────────────────────────────┐   WebSocket   ┌──────────────────────────────────────────────┐
│ getDisplayMedia (aba da chamada, 720p)    │   /ws         │ main.py: valida tamanho/JSON, fila de 1 frame │
│ MediaPipe FaceLandmarker (WASM local,     │──────────────▶│   (descarta frames velhos = backpressure)     │
│   até 4 rostos, ~25 fps, seleção de rosto)│  1 frame/s    │ analyzer.analyze_frame                        │
│ BlinkTracker, LandmarkJitter (src/lib/*)  │  JPEG 384²    │   _validate_message (limites rigorosos)       │
│ cropFace (src/lib/frame) ⚠ ausente no repo│  + landmarks  │   gate: rosto pequeno / qualidade             │
│ stop-and-wait (1 frame em voo, watchdog)  │◀──────────────│   imaging.extract_features (SRM, FFT, fluxo,  │
│ UI: medidor %, heatmap, voz "deepfake"    │   resultado   │     luz rosto×orelha/pescoço, blur…)          │
└──────────────────────────────────────────┘               │   imaging.extract_heatmap (heurístico 16×16)  │
                                                            │   detector_mode = onnx | vision | tabular     │
                                                            │     onnx: CustomONNXDetector (arquivo AUSENTE)│
                                                            │     vision: ViT HF (torch AUSENTE)            │
                                                            │     tabular: HGB joblib (não carrega, ver §6) │
                                                            │   fusão manual 85/15 + "salvaguarda forense"  │
                                                            │   histerese com limiares fixos 0.40/0.70      │
                                                            │ POST /label, GET /health, telemetria CSV opt. │
                                                            └──────────────────────────────────────────────┘
```

## 4. Linguagens, frameworks e dependências

| Camada | Stack | Observações |
|---|---|---|
| Backend | Python 3.12 (testado), FastAPI 0.128, Uvicorn, OpenCV headless, NumPy, scikit-learn, onnxruntime, (torch, transformers) | `requirements.txt` sem versões fixas (`>=` ou sem versão). `torch` + `transformers` são pesados e só servem ao modo `vision`. `pandas`/`pyarrow` usados por scripts mas ausentes do requirements. |
| Frontend | React 19, Vite 8, `@mediapipe/tasks-vision` 1.2 | JavaScript (não TypeScript). `postinstall` copia o WASM e baixa o `face_landmarker.task` (precisa de internet uma vez). Fontes Google com fallback. |
| ML | ONNX Runtime CPU; MediaPipe no browser | Nenhum código de treino do modelo neural no repositório. |

## 5. Rotas e funcionalidades

| Rota/Função | Estado real | Evidência |
|---|---|---|
| `GET /health` | **Funcional** | Teste passou. Não informa se o modelo está carregado. |
| `WS /ws` (frames) | **Funcional no protocolo**; resultado depende do modelo | Validação de entrada, fila de 1 frame e reset testados (passaram). |
| `WS /ws` reset de rosto | **Funcional** | `test_websocket_reset_message` passou. |
| `POST /label` (rotular telemetria) | **Funcional**, sem autenticação | Muda estado global do processo. |
| Telemetria CSV (`ESCUDO_LOG=1`) | **Funcional** (não testado ponta a ponta) | Grava métricas, não imagens. |
| Detector ONNX (ConvNeXt-Tiny "v4") | **Não executável neste checkout** | `deepfake_detector_custom.onnx` ignorado pelo `.gitignore` (`*.onnx`) e ausente do disco. |
| Detector ViT (Hugging Face) | **Não executável** aqui | `torch` não instalado; o teste tentou acessar o Hub do Hugging Face. |
| Detector tabular (HGB) | **Quebrado em instalação limpa** | `.joblib` serializado com scikit-learn 1.6.1; falha ao carregar com 1.9.1 (`No module named '_loss'`). AUC declarada 0,668 com score invertido. |
| Fallback heurístico sem modelo | **Funcional, mas enganoso** | Sem modelo, devolve status `safe` (verde) a partir de percentil da grade heurística — medido (§8). |
| Mapa de calor | **Heurístico**, não reflete o modelo | `method: heuristica_patch_provisoria`; no modo ONNX a grade e as "regiões" vêm de sinais de patch, não da rede. |
| Frontend completo | **Não compila a partir do repositório** | `src/lib/{blink,landmarkJitter,frame,mock,status}` são importados mas não existem: a regra `lib/` do `.gitignore` (modelo de Python) os excluiu (`git check-ignore` confirma). |
| Modo `?demo=1` | Simulação de cenários (mock) | Botões forçam veredictos; **não pode** ser apresentado como resultado real. |
| `MOCK_MODE=1` | Roteiro simulado no backend | Mesmo cuidado. |
| Scripts de calibração/avaliação (`scripts/`) | Implementados para o pipeline tabular | Exigem dataset local inexistente; não executados. |
| `collect_dataset.py`, `train_tabular.py` | Implementados (tabular) | Exigem `data/raw/{real,fake}`; não executados. Os testes sintéticos passaram. |

## 6. Testes

Execução local (Python 3.12.7, Windows 11; `pytest -p no:cacheprovider`, sem gravar bytecode):

| Conjunto | Resultado | Causa das falhas |
|---|---|---|
| `tests/` + `test_smoke.py` (ambiente global) | **20 passaram, 6 falharam** (2 módulos não coletados por falta de scikit-learn) | 4 falhas: arquivo ONNX ausente. 2 falhas: `torch` ausente (modo vision). |
| `test_metrics.py` + `test_tabular_pipeline.py` (venv isolado no scratchpad + scikit-learn 1.9.1 + pyarrow) | **7 passaram** | — |

Total: **27 aprovados, 6 reprovados por ausência de artefatos/dependências**, nenhum por erro lógico detectado. Os testes validam contrato e robustez de entrada, mas **nenhum teste mede qualidade de detecção** (não há dataset de teste no repo).

Efeito colateral a registrar: `tests/test_vision_detector.py` tentou baixar os modelos do Hugging Face e criou pastas de cache vazias (~6 KB) em `~/.cache/huggingface/hub`. Testes não devem depender de rede.

## 7. Qualidade, modularidade e organização

Pontos fortes:
- Validação de entrada do WebSocket muito cuidadosa (tamanho, Base64, dimensões, landmarks, NaN/inf, limites).
- Backpressure correto nos dois lados (stop-and-wait no browser + fila de 1 no servidor).
- Gate de qualidade, aquecimento (warmup) e histerese já existem como conceitos.
- Logs estruturados em JSON sem imagens; documentação honesta sobre limites no README e no HEATMAP.md.
- MediaPipe servido localmente (funciona offline após o `npm install`).
- Seleção de múltiplos rostos com reset de estado — boa UX para chamadas em grupo.

Pontos fracos:
- `analyzer.py` (623 linhas) mistura validação, três detectores, fusão manual e montagem de resposta; os ramos ONNX/vision/tabular repetem código.
- Fusão com números mágicos (0,85/0,15, 0,08–0,25, 15 px, 25 px, 5 px/s, 0,80…) sem calibração registrada.
- Resposta do modo ONNX declara `confidence: {"level": "high", "provisional": false}` e `scored: true` fixos, sem calibração.
- Duplicações: `analyze_log.py` (raiz e backend, idênticos), `calibrate.py`/`evaluate.py` na raiz do backend e em `scripts/`.
- Configuração inconsistente: `config.json` aponta `models/model_calibrated.joblib` e `onnx_path: models/deepfake_effnet_b0.onnx` (não usado); o detector ONNX procura `deepfake_detector_custom.onnx` por nome fixo; `min_face_px` 32 (json) vs 64 (default no código).
- Docstrings divergentes do código: "~30% de margem" (código usa 10%), "~25 ms" (comentário no mesmo arquivo cita 160–280 ms).
- `print()` de diagnóstico no caminho quente; `@app.on_event` depreciado.
- Detector como *singleton* com estado temporal (histórico/EMA) **compartilhado entre conexões** (ver TECHNICAL_RISKS R-05).

## 8. Medições realizadas

| Medição | Resultado | Condições |
|---|---|---|
| Pipeline sem modelo (features + heatmap + decisão) | **~28–37 ms/frame (mediana)**, máx. 49 ms | Frame sintético 384×384, CPU deste notebook, 6 frames por cenário |
| Saída sem modelo | `status=safe`, `risk` 0,0–0,22, `scored=false`, modo `heuristic_fallback` | 3 níveis de ruído sintético |
| Leitor C2PA (`c2pa-python` 0.39.0) | Instala no Windows/Py3.12; JPEG sem manifesto → `ManifestNotFound` (2 ms); JPEG corrompido → `Other: could not parse` (0,6 ms) | Venv isolado no scratchpad; arquivo assinado **não** testado (falta certificado de teste) |
| Latência do ONNX ConvNeXt-Tiny | **Não medida** — arquivo ausente | — |

## 9. Segurança e privacidade

| Tema | Situação |
|---|---|
| Imagens | Não são gravadas por padrão; telemetria grava só métricas. Bom. |
| CORS | `allow_origins=["*"]`. Aceitável para demo local; restringir em qualquer implantação. |
| Autenticação | Nenhuma (WS e `/label`). Aceitável só em `localhost`. |
| Limites de entrada | Bons para o WS. Não há rota de upload de arquivo ainda (C2PA/arquivo exigirão magic bytes, limites e descarte em `finally`). |
| Pickle | `joblib.load` executa código do arquivo; só carregar artefatos de origem confiável. |
| Segredos | Nenhum segredo/credencial encontrado no repositório. |
| Dados biométricos | Rostos de terceiros em chamadas são dados sensíveis (LGPD art. 5º, II). O consentimento da pessoa do outro lado da chamada não é tratado na UI. |

## 10. Desempenho e otimização

- O custo forense (SRM, FFT, fluxo óptico, heatmap) roda a cada frame mesmo no modo ONNX, onde contribui com só 15% do risco. Pode ser reduzido ao gate de qualidade quando a fusão for substituída.
- 1 frame/s é adequado à CPU, mas limita qualquer sinal temporal (o README reconhece isso para rPPG).
- `intra_op_num_threads` ajustado à CPU; bom.

## 11. Executabilidade

- **Backend**: sobe e responde, mas sem o arquivo ONNX opera em fallback heurístico.
- **Frontend**: **não compila** a partir do clone por falta de `src/lib/`. Não executei `npm install` (baixaria pacotes e o modelo MediaPipe e gravaria `node_modules/` no repo); a ausência dos módulos é verificável pelos imports e pelo `git check-ignore`.
- Conclusão: **o sistema não é reprodutível hoje a partir do GitHub**; só funciona na máquina do autor, que tem `src/lib/` e o `.onnx` locais.
