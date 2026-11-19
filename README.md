# Escudo ao Vivo

Detector experimental de manipulação facial em videochamadas. O front captura um recorte facial 256×256 em JPEG, landmarks do MediaPipe, `face_px`, piscadas e estabilidade temporal; o backend valida a entrada, extrai features, aplica gate de qualidade e usa um classificador calibrado quando existe um artefato treinado.

## Mudanças forenses

- As regiões da face, olhos e bochechas são construídas com polígonos MediaPipe mapeados para o recorte. Sem landmarks, o extrator usa máscara geométrica apenas como fallback, marca `landmark_mask_used=0` e o gate mantém o status `analyzing`.
- As features incluem resíduos SRM em dois filtros e canais verde/crominância R-B, perfil FFT radial com janela Hann, energia da grade JPEG em campo separado, borda, nitidez, cor/iluminação, fluxo LK compensado e métricas de qualidade. Orelhas/pescoço são aproximações geométricas do recorte, não segmentação anatômica.
- Features, fusão e decisão são módulos separados. A média ponderada foi removida. O runtime carrega `backend/models/deepfake_calibrated.joblib`; sem o arquivo, retorna `analyzing`, `risk=0` e as métricas, sem inventar confiança.
- O modelo é treinado com regressão logística, GroupKFold por vídeo/pessoa e calibração Platt em predições out-of-fold. Os limiares de aviso/alerta são quantis do conjunto real OOF, com metas FAR configuráveis. A saída agrega probabilidades numa janela temporal e usa limiares distintos de entrada/saída.
- A qualidade (blur, brilho, tamanho, possível oclusão escura dos olhos) é gateada antes da classificação. Limiares em `backend/analyzers/config.json` estão marcados `quality_thresholds_provisional: true` até calibração por câmera/dataset.
- Entrada WebSocket tem limites de bytes, formato, dimensão, campos e landmarks. Logs estruturados JSON vão para stdout e não registram as imagens.

### Confirmação do diagnóstico

| # | Resultado | Correção |
|---|---|---|
| 1 | Confirmado | Referências fixas removidas da decisão; configuração e limiares vêm da calibração. Qualidade permanece provisória. |
| 2 | Confirmado | Removida média ponderada com renormalização; modelo usa vetor estável e indicadores de validade. |
| 3 | Confirmado | ROIs seguem landmarks e máscara oval; fallback geométrico é identificado. A máscara é convexa e não substitui segmentação semântica. |
| 4 | Confirmado | Hann e perfil radial; grade JPEG medida separadamente e não tratada isoladamente como evidência de fake. |
| 5 | Confirmado | Fluxo LK remove transformação afim global e divide deslocamento pelo `dt`. |
| 6 | Confirmado | `8 BPM` retirado; piscadas são feature supervisionada e só válidas após observação mínima configurada. O modelo precisa de dados temporais para aprender esse sinal. |
| 7 | Confirmado | Warmup por segundos de frames válidos, agregação temporal e histerese calibrada. |
| 8 | Confirmado | Hann, grade espectral, filtros e kernels são pré-computados. Máscaras orientadas por landmarks são geradas por frame. |
| 9 | Confirmado | Validação do JSON, data URL, Base64, bytes, dimensões, números e quantidade de landmarks. |
| 10 | Confirmado | `noise_ratio` único removido; o modelo recebe escalas SRM por canal/região e covariáveis de cor/qualidade. Ainda exige validação real sob câmeras e codecs distintos. |
| 11 | Confirmado | Harness de calibração/avaliação, testes pytest e logging JSON adicionados. |

## Dados e calibração

O detector não vem com modelo treinado nem dados de exemplo. As pastas de entrada devem conter **recortes faciais já alinhados como o JPEG do frontend**, organizados por vídeo/pessoa para evitar vazamento entre partições:

```text
dataset/
  real/
    pessoa_001/ chamada_01.mp4
                 chamada_02.mp4
  fake/
    roop/ pessoa_101/ chamada.mp4
    simswap/ pessoa_203/ chamada.mp4
```

Imagens estáticas são aceitas. Para usar máscaras do MediaPipe offline, coloque ao lado de cada imagem um JSON de mesmo nome com os polígonos `landmarks` (`face_oval`, `left_eye`, `right_eye`, `cheeks`, `ears`, `neck`) em coordenadas 0–255. Para vídeos, crie sidecars em `video_sem_ext/000000.json`, `000001.json` etc. na mesma ordem de amostragem (um por segundo por padrão). Sidecars podem incluir também `blink: {bpm, observed_s}`, `landmark_jitter` e `face_px`; sem esses campos, as features correspondentes são removidas do modelo por terem variância zero. A calibração exclui frames sem landmarks de rosto/olhos/bochechas e as regiões estimadas de orelha/pescoço.

Instale dependências e rode a suíte:

```bash
cd backend
python -m pip install -r requirements.txt
python -m pytest -q
```

Calibre e exporte o modelo:

```bash
python scripts/calibrate.py ../dataset \
  --output models/deepfake_calibrated.joblib \
  --report calibration_report.json \
  --warning-far 0.10 --warning-release-far 0.20 \
  --deep-far 0.01 --deep-release-far 0.05
```

Essas metas são parâmetros de política, não resultados garantidos. A separação é feita por grupos; cada fold precisa conter exemplos reais e falsos. O threshold usa probabilidades OOF reais agregadas por janela. Inspecione `calibration_report.json` e valide em um conjunto final independente antes de usar os status como sinal operacional.

Avalie AUC, EER, TPR@FPR=1%, AUC por feature, ablação leave-one-feature-out, variações de ruído/blur/resize/JPEG, bitrates H.264 e geradores:

```bash
python scripts/evaluate.py ../dataset --output evaluation \
  --h264-bitrates-kbps 150 300 700 1500
```

H.264 exige `ffmpeg` e vídeos já recortados. O script salva `metrics.csv`, `sample_scores.csv` e `evaluation.png`. A validação cruzada por gerador exige nomes de pastas de fake com o gerador como primeiro nível (`fake/roop/...`). As variações sintéticas de blur, ruído e resize não substituem uma transcodificação de chamada real.

## Rodar a aplicação

```bash
# Terminal 1
cd backend
uvicorn main:app --reload --port 8000

# Terminal 2
cd frontend
npm install
npm run dev
```

`MOCK_MODE=1` mantém o roteiro de demonstração. Para classificar frames reais, treine e coloque o modelo no caminho configurado em `backend/analyzers/config.json`.

## Limites e próximos passos

1. Reunir dataset consentido e representativo por câmera, pessoa, gerador, iluminação e codec; recalibrar limiares de qualidade e revisar FAR/FRR.
2. Validar a máscara facial, regiões de orelha/pescoço e features de cor em diferentes poses. O recorte não inclui uma segmentação anatômica robusta.
3. Coletar sequências com roop/SimSwap/DeepFaceLab e blink sintético. O detector não pode provar identidade nem atribuição a um gerador.
4. rPPG não foi incluído: o frontend envia um frame por segundo, abaixo da amostragem necessária para estimar pulso de forma útil. Aumentar a taxa de captura teria custo de banda/CPU e exigiria consentimento e validação separados.
5. Medir latência no hardware-alvo; o orçamento de ~15 ms não foi presumido como atingido. A extração é leve, mas FFT, filtros SRM e OpenCV variam por CPU.
