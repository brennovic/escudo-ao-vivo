# Arquitetura Alvo — Escudo Veraz (protótipo do Ideathon)

> Evolução híbrida do `escudo-ao-vivo` (ver [REUSE_STRATEGY.md](REUSE_STRATEGY.md)). Tudo roda em **um notebook, offline, em CPU**. Componentes de IA são opcionais: se faltarem, o sistema responde INCONCLUSIVO e as camadas determinísticas continuam funcionando.

## 1. Visão em camadas

```
                         ┌────────────────────────── Frontend (React + Vite, JS) ──────────────────────────┐
                         │  /ao-vivo   Monitor de videochamada (existente, UX refeita em 3 estados)         │
                         │  /verificar Arquivo + texto da mensagem → C2PA + triagem + antigolpe             │
                         │  /escola    Prebunking (3 cenários), Palavra-Segredo, Jovens Guardiões de IA     │
                         │             (offline; nenhum dado sai do aparelho)                               │
                         └───────────────┬─────────────────────────────┬────────────────────────────────────┘
                                         │ WS /ws                       │ HTTP /api/v1/*
┌────────────────────────────────────────▼─────────────────────────────▼───────────────────────────────────────┐
│ Backend FastAPI (um processo)                                                                                 │
│                                                                                                               │
│  routers/live.py ── LiveSession (estado por conexão) ─┐                                                       │
│  routers/media.py ─ upload seguro (magic bytes, limite, UUID, tmp 0700, delete em finally)                    │
│        │                 │                            │                                                       │
│        ▼                 ▼                            ▼                                                       │
│  provenance/c2pa_reader  media/frames (imagem;        ml/quality_gate  ◀── reaproveita imaging.quality        │
│  VALIDA | IA_DECLARADA | vídeo ≤30 s → 8 quadros)     ml/adapters: TeamOnnxAdapter | NullDetector | (ViT opc.)│
│  INVALIDA | AUSENTE |                                 ml/decision: DecisionGate → 3 estados                   │
│  INDISPONIVEL                                         ml/xai_occlusion (P1, só arquivo, nunca INCONCLUSIVO)   │
│                                                                                                               │
│  routers/context.py ─ context/scam_rules (Familiar em Apuros, Falsa Central, Falso Advogado,                  │
│                        Falso Vendedor/Boleto, Emprego dos Sonhos/Falsa Mentoria IA, dados sensíveis)          │
│                        context/piaui_channels.json (BO Fácil, Procon/MPPI, SaferNet, Disque 100, Ligue 180,   │
│                        BC Protege+, MED)                                                                      │
│  response/composer ── junta camadas → resultado final + ações recomendadas + recibo de privacidade            │
└───────────────────────────────────────────────────────────────────────────────────────────────────────────────┘
```

## 2. Contrato do detector

Mantém o espírito da Seção 9.2 do dossiê, adaptado ao que existe (entrada = recorte facial já produzido pelo frontend ou pelo extrator de quadros):

```python
DecisionState = Literal["INDICIOS_RELEVANTES", "SEM_INDICIOS_SUFICIENTES", "INCONCLUSIVO"]

@dataclass(frozen=True)
class DetectionResult:
    model_id: str                 # "team-convnext-tiny-v4" | "none"
    model_version: str            # sha256 curto do arquivo
    raw_score: float | None       # p(fake) do modelo; None se não rodou
    calibrated_score: float | None
    decision_state: DecisionState
    uncertainty_reason: str | None  # "model_unavailable" | "low_quality" | "small_face" | "uncertainty_band" | "high_variance" | "warmup"
    quality: dict
    latency_ms: float

class DetectorAdapter(Protocol):
    model_id: str
    available: bool
    def new_session(self) -> "DetectorSession": ...          # estado temporal por conexão/arquivo

class DetectorSession(Protocol):
    def score(self, face_bgr: np.ndarray) -> float: ...       # p(fake) bruto de um quadro
```

Regras do `DecisionGate`:
- `available == False` → **INCONCLUSIVO** (`model_unavailable`). Nunca "safe".
- Gate de qualidade reprovado ou rosto pequeno → **INCONCLUSIVO**.
- Agregação temporal (live: janela de N frames; arquivo: 8 quadros) → média do score calibrado e dispersão σ.
- `p ≥ τ_alto` e σ baixa → INDICIOS_RELEVANTES; `p ≤ τ_baixo` → SEM_INDICIOS_SUFICIENTES; meio ou σ alta → INCONCLUSIVO.
- τ e calibração vêm de `models/calibration.json` (gerado a partir dos clipes da equipe); se ausente, faixa INCONCLUSIVA larga e conservadora e `calibrated: false` na resposta.

## 3. Contratos de API (a congelar na primeira etapa)

| Rota | Entrada | Saída (campos principais) |
|---|---|---|
| `GET /api/v1/health` | — | `model: {id, available, sha256}`, `c2pa_available`, `offline: true` |
| `WS /ws` (live) | contrato atual de frame (inalterado) | **acrescenta** `decision_state`, `uncertainty_reason`, `calibrated`; mantém `status` legado mapeado (`analyzing`/`safe`/`warning`/`deepfake`) durante a transição |
| `POST /api/v1/analyze/context` | `{message_text, channel?, asks_money?, asks_sensitive_data?, new_number?}` | `{risk_level: ALTO|ATENCAO|BAIXO, matched_patterns[], signals[], explanation, actions[], channels[]}` |
| `POST /api/v1/analyze/media` | multipart `file` (+ `context_text`, + `face_crops[]` opcionais do browser) | `{provenance_c2pa, media_triage: DetectionResult, contextual_scam_analysis, recommended_actions, privacy_receipt: {deleted: true}}` |

Decisão aberta (D-08 em [DECISIONS.md](DECISIONS.md)): para arquivos, o recorte do rosto pode ser feito no navegador com o mesmo MediaPipe e o mesmo `cropFace` do modo ao vivo (garante pré-processamento idêntico) enquanto o arquivo original vai ao backend só para C2PA. O OpenCV instalado aqui não traz cascatas de face, então um detector facial no servidor exigiria baixar outro modelo.

## 4. Degradação graciosa

| Falha | Comportamento |
|---|---|
| `.onnx` ausente ou corrompido | `/health` mostra `available:false`; triagem visual = INCONCLUSIVO (`model_unavailable`); C2PA e antigolpe continuam |
| `c2pa-python` ausente | `provenance_c2pa.status = INDISPONIVEL` com explicação; demais camadas seguem |
| Backend fora do ar | `/escola` (prebunking, Palavra-Segredo) funciona offline; `/ao-vivo` mostra "sem conexão" |
| Exceção na inferência | Resultado INCONCLUSIVO com `uncertainty_reason: "inference_error"` (nunca repetir valor antigo em silêncio) |

## 5. Privacidade por padrão

- Upload: magic bytes (JPEG/PNG/WebP/MP4), 10 MB imagem / 25 MB vídeo ≤30 s, nome descartado (UUID), pasta temporária 0700, exclusão em `finally` + varredura a cada 60 s, `Cache-Control: no-store`.
- Live: nada é gravado (como hoje). Telemetria só com `ESCUDO_LOG=1` e só para clipes autorizados da equipe.
- Logs nunca contêm imagem, Base64 ou texto da mensagem.
- Aviso na UI: a pessoa do outro lado da chamada também tem direitos de imagem; o modo ao vivo é para uso pessoal de triagem, não para gravar ou expor.

## 6. Limites assumidos (dizer no pitch)

- O modo ao vivo usa `getDisplayMedia`, disponível em navegadores de desktop; no celular, o fluxo é `/verificar` (arquivo/texto) e `/escola`.
- O detector visual é experimental, treinado em bases acadêmicas; nunca prova adulteração, e "sem indícios" nunca significa "autêntico".
- C2PA ausente é o caso comum em mídia de WhatsApp/redes e não indica falsificação.
