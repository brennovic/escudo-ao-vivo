# Heatmap espacial

## Contrato

O browser envia `image` como JPEG quadrado de 384×384, `image_size: 384`,
`scene_rect: [x, y, largura, altura]` normalizado no vídeo-fonte, `face_px`,
`landmarks`, `blink` e `landmark_jitter`. `scene_rect` alinha o mapa ao vídeo.
O backend também aceita v2 com `segmentation: {w: 96, h: 96, labels: base64}`.
Os bytes são rótulos `uint8`: 0 fundo, 1 cabelo, 2 pele do corpo, 3 pele do
rosto, 4 roupa e 5 outros. Sem esse campo, as regiões vêm de aproximações
geométricas. O frontend deste checkout ainda não tem um modelo ImageSegmenter;
por isso continua enviando v1 até que esse asset seja incluído.
O backend valida e decodifica o JPEG na resolução recebida. As features globais
e a grade de patches são calculadas num canvas compacto de 256×256 para limitar
o custo de CPU. A captura maior inclui contexto, mas detalhe espacial acima dessa
escala não é usado pelo extrator atual. Features globais rodam por frame; o
heatmap completo é recalculado a cada `heatmap_every_n` frames e reutilizado
nos frames rápidos.

O backend mantém `status`, `risk`, `reasons` e `metrics`, e acrescenta:

```json
{
  "scored": false,
  "confidence": {"level": "low", "provisional": true},
  "analysis": {"mode": "full", "latency_ms": 0, "every_n": 3},
  "heatmap": {
    "grid": [[0.0]],
    "signals": {"blur": [[0.0]], "seam": [[0.0]]},
    "regions": [{"region": "contorno do rosto", "reason": "Possível borda de emenda", "score": 0.7, "cell": [8, 7]}],
    "size": 16,
    "rect": [0.1, 0.1, 0.4, 0.7],
    "method": "heuristica_patch_provisoria",
    "calibrated": false,
    "notice": "Mapa exploratório; suspeita não comprova manipulação."
  }
}
```

`signals` contém subgrades de borrão, emenda, textura, ruído/frequência, cor/luz
e variação temporal. A suavização temporal é EMA por conexão. As regiões de
cabelo, orelha, pescoço e roupa são aproximações geométricas; o contorno facial
usa landmarks. Não há face parsing semântico neste caminho.
`scored: false` indica ausência de probabilidade calibrada. Nesse caso o risco
é uma heurística provisória e o status não escala para `deepfake`. Mapas
heurísticos comparam desvios robustos com a vizinhança; cena uniforme não recebe
células altas apenas por normalização independente de percentis.

## Calibrar e avaliar

Use vídeos/imagens agrupados por pessoa/vídeo em `dados/{real,fake}/`. Para
calibrar a classificação global e também treinar o localizador espacial, cada
imagem fake precisa de sidecar `<arquivo>.json` com caminho relativo para máscara
binária da área trocada:

```json
{"mask": "mascaras/cena_001.png", "landmarks": {"face_oval": [[100, 100], [200, 100], [200, 200], [100, 200]]}}
```

Com dependências instaladas e pelo menos dois grupos independentes, rode:

```bash
cd backend
python -m scripts.calibrate ../dados --localization-masks --folds 5 \
  --output models/deepfake_calibrated.joblib
python -m scripts.evaluate ../dados --localization-masks --output evaluation
```

A avaliação geral grava `metrics.csv`, `sample_scores.csv` e gráfico de
robustez. A localização grava `localization.csv` com IoU, pointing game e AUC
por célula. Sem sidecars de máscara, o detector global ainda pode ser calibrado,
mas o mapa fica heurístico e `calibrated: false`. Use grupos disjuntos por pessoa
e vídeo: separar frames do mesmo vídeo entre folds causa vazamento.

Os limiares globais vêm das probabilidades OOF reais e falsificadas. As escalas
dos sinais espaciais heurísticos, o gate de qualidade e o corte usado para
explicar regiões permanecem provisórios até validação no seu domínio. O mapa
marca evidência visual sensível a codec, luz, foco e enquadramento; não constitui
prova nem atribui causalidade.
