# Model Card — EfficientNet-B0 V2 fp32 (`effb0-v2-fp32`)

> **Uso pretendido: exclusivamente didático** dentro do laboratório de IA do **Veraz Jovem** (Ideathon Campus Weekend Piauí 2026). **Não é perícia, não prova autenticidade nem manipulação e não deve ser usado para vigilância biométrica ou moderação automatizada.**

## 1. Identificação do artefato

| Campo | Valor verificado |
|---|---|
| `modelo_id` (API) | `effb0-v2-fp32` |
| Nome do arquivo (fora do Git) | `effb0_deepfake_fp32V2.onnx` |
| Tamanho exato | `16.015.125 bytes` (`15,27 MiB`) |
| SHA-256 (obrigatório na carga) | `ab5dede2c8862108da88c4eb9c8de5ed54bfb1cfa80da8283567c849abd48d3a` |
| Arquitetura | EfficientNet-B0 com cabeça linear de 2 classes (`GlobalAveragePool → Flatten → Gemm`, 3.989.102 parâmetros — ver `docs/MODEL_AUDIT.md §0.1`) |
| Formato / produtor | ONNX opset 17 (`torch.onnx.export`), precisão `float32` |
| Entrada | `input`, shape `['batch_size', 3, 224, 224]`, `tensor(float)` (RGB, `[0, 1]`, normalização ImageNet `mean=[0.485, 0.456, 0.406]`, `std=[0.229, 0.224, 0.225]`) |
| Saída | `logits`, shape `['batch_size', 2]`, `tensor(float)` — **sem camada Softmax no grafo** (logits brutos; softmax numericamente estável aplicada no backend; classe 0 = real, classe 1 = fake) |
| Variante descartada | `effb0_deepfake_int8V2.onnx` (`ed6bf3ba…`) **removida do código** por ser ~5× mais lenta em CPU e divergir do fp32 (decisão D-19) |

## 2. Desempenho computacional medido

Medições reproduzíveis registradas em [`docs/MEASUREMENTS.md`](../../docs/MEASUREMENTS.md).

### Máquina de desenvolvimento/testes do laboratório (20/11/2026)
- **Hardware / ambiente:** `AMD64 Family 23 Model 96 Stepping 1, AuthenticAMD` (16 threads lógicas, `intra_op_num_threads=4`, `CPUExecutionProvider`), Windows 11, Python 3.12.10, `onnxruntime 1.32.0`.
- **Carregamento da sessão ONNX:** `86,70 ms`
- **Inferência 1 quadro (`N=200`, após 20 warmups):** `p50 = 7,81 ms`, `p95 = 8,91 ms`, `p99 = 9,57 ms`
- **Inferência 8 quadros sequenciais (`N=25`, fluxo completo do lab):** `p50 = 78,65 ms`, `p95 = 81,29 ms`
- **Comando executado:**
  ```powershell
  python scripts/medir_modelo.py --modelo effb0_deepfake_fp32V2.onnx --rodadas 200 --warmup 20
  ```

### Referência no notebook do líder (registrada em `docs/MODEL_AUDIT.md §0.1`)
- **Hardware / ambiente:** Intel i5-1135G7 (4 núcleos / 8 threads), ONNX Runtime 1.29.
- **Carregamento:** `67 ms` · **Inferência 1 quadro:** `p50 = 7,8 ms`, `p95 = 8,7 ms`.

> **Nota para o notebook da demo (S3):** repetir o comando acima no notebook oficial da apresentação em modo avião e anexar a saída em `docs/MEASUREMENTS.md`.

## 3. Dados de treino, divisão e métricas declaradas

| Item | Estado e declaração honesta |
|---|---|
| Bases de treino declaradas pelo autor | Celeb-DF v2, WildDeepfake, "Manjil-190k" (Kaggle) e aumentos sintéticos SBI (Self-Blended Images). **Observação (auditoria §0.2):** a descrição detalhada foi relatada para a família anterior (v4); o arquivo `.onnx` V2 não contém metadados internos de treino nem notebooks versionados. |
| Divisão treino / validação / teste | Declarada por vídeo/identidade em Celeb-DF/WildDeepfake e split estratificado prévio na base Kaggle. **Risco conhecido:** split estratificado sem agrupamento por identidade pode inflar a métrica de validação. |
| Pré-processamento esperado | Recorte facial com ~10% de margem (`CROP_PADDING = 0.10`), redimensionado para `224×224` (`INTER_AREA`), RGB `[0, 1]`, normalização ImageNet. |
| Métricas declaradas | `94,1%` de acurácia **apenas in-domain** na validação do autor (relatada para o treino anterior; sem AUC, sem intervalo de confiança e **sem validação externa independente**). **Não citar essa porcentagem como desempenho real em campo.** |
| Calibração no laboratório | Limiares iniciais **provisórios**: `baixo = 0,30`, `alto = 0,80`, `dispersao_max = 0,25` (`calibrado: false`). Só muda para `calibrado: true` após existir `backend/models/calibration.json` gerado sobre amostras autorizadas com `N` declarado. |

## 4. Limitações conhecidas e salvaguardas

1. **Superconfiança fora da distribuição (OOD):** medido com `scripts/medir_modelo.py` — entradas de ruído gaussiano aleatório sem nenhum rosto produziram logits `[-357,42, -181,25]` e `[-810,07, -218,15]`, resultando em `p(fake) = 1,0000`.
   - **Mitigação obrigatória:** o backend aplica um **gate de presença de rosto e qualidade** (`backend/lab/gate.py`: detecção facial, `lado_rosto_px >= 80`, variância do Laplaciano `>= 45`, brilho `[25, 235]`, contraste `>= 8`, energia de grade JPEG `<= 0,25`) **antes** de executar qualquer inferência ONNX.
2. **Sensibilidade a compressão (ex.: WhatsApp), desfoque e rosto distante:** a perda de textura degrada o sinal; nesses casos o laboratório retorna **`INCONCLUSIVO`** e explica o motivo ao estudante.
3. **Sem validação externa nem cobertura garantida de geradores novos:** geradores recentes (difusão, reenactment moderno) podem passar sem alerta (`SEM_INDICIOS_SUFICIENTES`), e vídeos legítimos podem gerar falsos alertas (`INDICIOS`).
4. **Sem garantias absolutas:** a interface exibe apenas 3 estados (`INDICIOS`, `SEM_INDICIOS_SUFICIENTES`, `INCONCLUSIVO`), sem porcentagem na área principal e sempre com a frase fixa *"Laboratório didático. Nenhuma IA prova que um vídeo é real ou falso."*

## 5. Governança, privacidade e licenças

- **Uso permitido:** demonstração pedagógica no laboratório escolar do Veraz Jovem, exclusivamente com amostras autorizadas de integrantes adultos (`demo_assets_authorized/README_CONSENT.md`).
- **Uso proibido:** câmera ao vivo de alunos/terceiros, upload de mídia de terceiros, vigilância biométrica, avaliação disciplinar ou tomada de decisão automatizada (alinhado à Res. CNE/CP nº 1/2026, art. 41, e ECA Digital).
- **Licenças das bases declaradas:** parte das bases acadêmicas citadas (ex.: Celeb-DF, WildDeepfake) possui restrição não comercial; os pesos `.onnx` ficam **fora do Git** (D-15) e o protótipo é estritamente educacional/experimental.
- **Integridade:** o backend bloqueia qualquer arquivo cujo SHA-256 divirja de `ab5dede2…d48d3a`, retornando `INCONCLUSIVO / modelo_indisponivel`.
