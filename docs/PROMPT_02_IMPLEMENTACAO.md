# PROMPT 02 — IMPLEMENTAÇÃO DA PRIMEIRA ETAPA (Desbloqueio + Núcleo de Decisão Honesta)

> ⛔ **Obsoleto em 20/11/2026 (noite). Não colar no Claude Code.** Foi escrito para o Escudo Veraz (WebSocket ao vivo). Use os prompts por pessoa em [`docs/prompts/`](prompts/): `PROMPT_BRENNO.md`, `PROMPT_CADU.md`, `PROMPT_EU.md`. Mantido como histórico.

Você é o engenheiro líder do Escudo Veraz trabalhando no repositório `escudo-ao-vivo` (FastAPI + React/Vite + MediaPipe + ONNX Runtime). A auditoria da Missão 01 está em `docs/` — leia `REPOSITORY_AUDIT.md`, `MODEL_AUDIT.md`, `REUSE_STRATEGY.md`, `TARGET_ARCHITECTURE.md`, `DECISIONS.md` e `IMPLEMENTATION_PLAN.md` antes de qualquer alteração. Esta etapa cobre **somente** as tarefas T0.1–T0.5 e T1.1–T1.5 do plano.

## Fatos verificados que você deve assumir (atualizados em 20/11)

- Branch de trabalho: `escudo-veraz` (`5e52412`, igual à `main`). O estado original está na tag `v4.0.0` (`0ade9b8`).
- O app é um monitor de videochamada: o navegador envia 1 frame/s (JPEG 384×384, rosto com 10% de margem, + landmarks) via `WS /ws`; o backend (`backend/analyzers/analyzer.py`) valida, aplica o gate de qualidade e usa `CustomONNXDetector`.
- `frontend/src/lib/` já está versionada e `npm ci && npm run build` passa.
- Modelo padrão: **EfficientNet-B0 V2 fp32**, fora do Git. SHA-256 `ab5dede2c8862108da88c4eb9c8de5ed54bfb1cfa80da8283567c849abd48d3a`; entrada `input [b,3,224,224]`; saída `logits [b,2]` (classe 1 = fake, segundo o autor); 7,8 ms p50 nesta CPU. O código procura `effb0_deepfake_fp32.onnx`, mas o arquivo recebido se chama `effb0_deepfake_fp32V2.onnx`, e há fallback para o int8 e para `deepfake_detector_custom.onnx`. **Não usar o int8** (5× mais lento e divergente).
- Sem modelo, `analyze_frame` ainda cai no fallback heurístico que devolve `status: "safe"`. É o comportamento a eliminar.
- `smoothed_risk` continua global no singleton; o histórico pode ser passado por sessão.
- O modo ONNX usa fusão manual, limiares fixos 0,60/0,82 e declara `confidence: high` sem calibração.
- Há reset automático com intervalo de 1,5 s sem frames (`main.py`), arriscado com 1 frame/s.
- Testes com o fp32: 41 passam; 2 falham só no modo ViT (falta `torch`). `tests/test_vision_detector.py` acessa a rede.
- `c2pa-python` 0.39.0 instala no Windows/Python 3.12 (validado num venv isolado), mas não é tarefa desta etapa.
- O repositório é **público**: não faça push sem autorização.

## Regras invioláveis

- Trabalhar só na branch `escudo-veraz`; não alterar a `main` nem a tag `v4.0.0`. Sem commit ou push sem minha autorização explícita.
- Não excluir arquivos, não sobrescrever `.onnx`/`.joblib`, não mexer em datasets, não interromper treinos.
- Não inventar métricas. Todo número reportado deve vir de um comando executado aqui.
- Sem `git reset --hard`, `git clean` ou equivalentes.
- Preservar o contrato atual do WebSocket (campos existentes continuam presentes); apenas acrescentar campos.
- O sistema deve funcionar sem o arquivo ONNX: nesse caso a triagem visual é sempre `INCONCLUSIVO` com `uncertainty_reason: "model_unavailable"`, nunca "safe".

## Passo 0 — Pré-condições (pare e me pergunte se faltar algo)

1. Rode `git status` e `git log --oneline -3`; confirme que está em `escudo-veraz` sem mudanças pendentes além das que eu autorizei.
2. Verifique se o fp32 V2 está em `backend/models/` e se o SHA-256 confere. Se não estiver, **siga com o que não depende dele** e liste o que ficou bloqueado.
3. Leia `docs/TEAM_PLAN.md`: as decisões H-01 a H-08 podem ter mudado prioridades.

## Tarefas

**T0.2 — `.gitignore`**: já resolvido pelo autor (`/lib/` + `!frontend/src/lib/`). Só confirme com `git check-ignore -v frontend/src/lib/blink.js`.

**T0.3 — Model card e identidade do modelo**: crie `backend/models/MODEL_CARD.md` com SHA-256, tamanho e shapes lidas do próprio arquivo; os campos "origem/dados/divisão/métricas" ficam como *pendente — informar autor*. Não invente o conteúdo pendente. Na configuração, troque o nome fixo por **caminho explícito + SHA-256 esperado**. Se o hash não bater, o modelo não é carregado (vira `NullDetector`). Remova o int8 e o `deepfake_detector_custom.onnx` do fallback automático; eles continuam selecionáveis só explicitamente, por variável de ambiente.

**T0.4 — Dependências**: `backend/requirements.txt` com versões fixas compatíveis com o que está instalado e funcionando (inclua `scikit-learn`, `pandas`, `pyarrow`, `onnxruntime`); mova `torch`, `transformers` e `lightgbm` para `backend/requirements-optional.txt`. Valide num venv novo fora do repositório.

**T0.5 — Testes sem rede/artefato**: marque com `pytest.mark.skipif` os testes que exigem o `.onnx` ou `torch`/rede, com motivo claro. Meta: suíte verde num clone sem o modelo.

**T1.1 — Contrato**: `backend/analyzers/ml/base.py` com `DecisionState` (`INDICIOS_RELEVANTES`, `SEM_INDICIOS_SUFICIENTES`, `INCONCLUSIVO`), `DetectionResult`, `DetectorAdapter`, `DetectorSession` conforme `docs/TARGET_ARCHITECTURE.md` §2.

**T1.2 — Adaptadores**: `ml/adapters/team_onnx.py` reutilizando `CustomONNXDetector.preprocess_image` e a sessão ONNX, mas com **estado temporal por sessão** (uma `DetectorSession` por conexão WS), erro explícito (`inference_error`) e latência por inferência; `ml/adapters/null.py` para quando o modelo não carrega. Não apague `CustomONNXDetector`; ele continua existindo para compatibilidade.

**T1.3 — `DecisionGate`** (`ml/decision.py`): entradas = score bruto por frame, `quality` do `imaging`, `face_px`, tempo de warmup; agrega janela temporal (média e desvio); lê `backend/models/calibration.json` se existir (temperatura + τ_baixo/τ_alto); sem arquivo usa padrões **conservadores** documentados no código (faixa INCONCLUSIVA larga) e marca `calibrated: false`. Mapeamento legado para o frontend atual: INCONCLUSIVO→`analyzing`, SEM_INDICIOS→`safe`, INDICIOS→`warning`/`deepfake` conforme τ — documente o mapeamento.

**T1.4 — Integração**: no ramo ONNX de `analyze_frame`, use adaptador + gate. Mantenha a fusão antiga atrás de `LEGACY_FUSION=1` para comparação nos mesmos clipes. Remova `confidence: high`/`provisional: false` fixos (passe a refletir `calibrated`). Faça o fallback sem modelo retornar INCONCLUSIVO. Acrescente ao JSON: `decision_state`, `uncertainty_reason`, `calibrated`, `model: {id, version}`.

**T1.5 — `/health`**: inclua `model: {id, available, sha256}` e `detector_mode`.

## Testes a escrever (antes da implementação de cada parte)

- `test_adapter_sessions.py`: duas sessões com entradas diferentes não compartilham histórico; reset de uma não afeta a outra.
- `test_decision_3states.py`: sem modelo ⇒ INCONCLUSIVO; frame borrado/escuro ⇒ INCONCLUSIVO; score no meio da banda ⇒ INCONCLUSIVO; scores altos estáveis ⇒ INDICIOS; nenhuma combinação sem modelo produz `safe`.
- `test_health.py`: novos campos presentes.
- Os testes existentes de contrato do WS continuam passando.

## Critérios de aceitação da etapa

1. `python -m pytest -q` verde em clone sem `.onnx` (com skips justificados) e verde com o `.onnx` presente (se fornecido).
2. `npm ci && npm run build` passa **se** `src/lib/` tiver sido fornecido; caso contrário, reportado como bloqueado.
3. Nenhum caminho de código devolve `safe` sem modelo carregado.
4. Duas conexões WS simultâneas não interferem entre si (teste automatizado).
5. Diff revisável: lista de arquivos novos/alterados, sem remoções.

## Ao terminar, reporte

- Comandos executados e saídas resumidas (testes, build, hashes).
- O que ficou bloqueado e por quê.
- Diferenças de comportamento entre `LEGACY_FUSION=1` e o novo gate (se houver modelo e clipes autorizados para comparar; se não houver, diga que não foi medido).
- Proposta da próxima etapa (Fase 2 — UX em 3 estados — e Fase 3 — antigolpe/C2PA/upload), sem iniciá-la.
