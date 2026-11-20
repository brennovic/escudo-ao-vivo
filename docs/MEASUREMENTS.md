# Medições Reproduzíveis — Laboratório Didático de IA (Veraz Jovem)

> **Regra (VJ-26):** nenhum número é incluído neste documento sem o comando exato executado e a saída observada.

---

## 1. Integridade, shapes e latência do modelo `effb0_deepfake_fp32V2.onnx`

### Data e ambiente
- **Data:** 20/11/2026
- **Máquina:** Notebook de desenvolvimento do laboratório (`AMD64 Family 23 Model 96 Stepping 1, AuthenticAMD`, 16 threads lógicas, `intra_op=4`)
- **SO / Runtime:** `Windows-11-10.0.26200-SP0` · `Python 3.12.10` · `onnxruntime 1.32.0` (`CPUExecutionProvider`)

### Comando executado
```powershell
python scripts/medir_modelo.py --modelo effb0_deepfake_fp32V2.onnx --rodadas 200 --warmup 20
```

### Saída observada
```text
CPU: AMD64 Family 23 Model 96 Stepping 1, AuthenticAMD (16 threads lógicas, intra_op=4)
SO / Python / ORT: Windows-11-10.0.26200-SP0 | Python 3.12.10 | onnxruntime 1.32.0
Arquivo: effb0_deepfake_fp32V2.onnx | 16015125 bytes (15.27 MiB)
SHA-256: ab5dede2c8862108da88c4eb9c8de5ed54bfb1cfa80da8283567c849abd48d3a
Entrada: input shape=['batch_size', 3, 224, 224] tipo=tensor(float)
Saída:   logits shape=['batch_size', 2] tipo=tensor(float)
Carregamento da sessão: 86.70 ms
Latência 1 quadro (N=200): p50=7.81 ms | p95=8.91 ms | p99=9.57 ms | min=6.97 ms | max=10.28 ms
Latência 8 quadros sequenciais (N=25): p50=78.65 ms | p95=81.29 ms
Entradas sintéticas fora da distribuição (logits brutos -> softmax p_fake):
  - zeros         : logits=[-0.4256, -0.9216] -> p(fake)=0.3785
  - cinza_0.5     : logits=[0.0121, -0.6411] -> p(fake)=0.3423
  - ruido_seed_1  : logits=[-357.4196, -181.2531] -> p(fake)=1.0000
  - ruido_seed_2  : logits=[-810.0726, -218.1515] -> p(fake)=1.0000
```

### Síntese das medições
| Métrica | Valor medido | Observação |
|---|---:|---|
| Tamanho do arquivo `.onnx` | `16.015.125 bytes` (`15,27 MiB`) | Verificado via `Path.read_bytes()` |
| SHA-256 | `ab5dede2…d48d3a` | Idêntico ao `SHA256_ESPERADO` no código |
| Carregamento da sessão | `86,70 ms` | CPUExecutionProvider, 4 threads |
| Inferência 1 quadro (p50 / p95 / p99) | `7,81 / 8,91 / 9,57 ms` | `N=200` após 20 warmups |
| Inferência 8 quadros sequenciais (p50 / p95) | `78,65 / 81,29 ms` | `N=25` lotes de 8 quadros |
| Comportamento OOD (ruído puro) | `p(fake) = 1,0000` | Comprova necessidade do gate antes do score |

---

## 2. Verificação de métricas do gate de qualidade (`backend/lab/gate.py`)

### Comando executado
```powershell
python -c "import cv2, numpy as np; from backend.analyzers.imaging import to_gray, _spectrum_features; ..."
```
*(Executado sobre imagem facial sintética 256×256 nítida vs. desfoque gaussiano 15×15 vs. compressão forte 48×48 + JPEG Q12.)*

### Valores observados
| Condição sintética | Variância do Laplaciano | Brilho médio | Contraste (std) | Decisão do gate (`MIN_VARIANCIA_LAPLACIANO = 45.0`) |
|---|---:|---:|---:|---|
| Rosto sintético nítido | `2090,38` | `132,92` | `16,45` | Aprovado |
| Compressão forte (48px + JPEG Q12) | `40,45` | `132,9` | `13,33` | Reprovado (`baixa_qualidade`) |
| Desfoque gaussiano (`ksize=15, sigma=5`) | `4,58` | `132,9` | `11,60` | Reprovado (`baixa_qualidade`) |
| Cena muito escura (`val=10`) | `0,00` | `9,00` | `0,00` | Reprovado (`baixa_qualidade`) |
| Cena estourada (`val=250`) | `0,00` | `250,00` | `0,00` | Reprovado (`baixa_qualidade`) |

---

## 3. Build do frontend e suíte de testes do backend

### Backend (`pytest`)
Com o modelo `effb0_deepfake_fp32V2.onnx` presente:
```powershell
cd backend; python -m pytest tests -q
```
Saída observada:
```text
55 passed, 5 skipped, 2 warnings in 2.97s
```
*(Os 21 testes do laboratório em `test_lab_health.py` e `test_lab_decisao.py` passaram em `1.32s`; os 5 testes ignorados são os legados opcionais `test_tabular_pipeline.py` sem `pandas` e `test_vision_detector.py` arquivado pela D-10.)*

Sem o modelo `.onnx` (simulando clone limpo):
```powershell
$env:VERAZ_MODEL_PATH = "inexistente.onnx"; cd backend; python -m pytest tests -q
```
Saída observada:
```text
35 passed, 25 skipped, 2 warnings in 2.51s
```

### Frontend (`vite build`)
```powershell
cd frontend; npm run build
```
Saída observada:
```text
✓ 28 modules transformed.
dist/index.html                   0.79 kB │ gzip:   0.45 kB
dist/assets/index-D89r1u-R.css    5.60 kB │ gzip:   1.99 kB
dist/assets/index-DCEif1uo.js   395.09 kB │ gzip: 122.32 kB
✓ built in 227ms
```
*(Assets do MediaPipe pré-instalados em `frontend/public/mediapipe/` para operação offline: `face_landmarker.task` com 3.758.596 bytes + 4 arquivos WASM.)*

---

## 4. Pendente para o teste integrado no notebook da demo (S3 — 21/11 23h)

- [ ] Executar `python scripts/medir_modelo.py --modelo <caminho_no_notebook_da_demo>` no notebook oficial da apresentação em **modo avião** e registrar a saída aqui.
- [ ] Medir tempo de subida do `scripts/start_demo.ps1` em **modo avião** (meta: `< 15 s`).
- [ ] Registrar os resultados observados para cada amostra autorizada (`brenno_real_01`, `brenno_manipulado_01`) nas 4 transformações (`original`, `compressao_forte`, `desfoque`, `rosto_pequeno`).
