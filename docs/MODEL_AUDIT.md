# Auditoria do Modelo de Deepfake

> ℹ️ **Nota de 20/11/2026 (noite):** a §0 (EfficientNet-B0 V2 fp32) **continua válida** e é a base do laboratório didático do Veraz Jovem (D-19). As seções 1–9 descrevem o ConvNeXt v4 e a fusão do monitor ao vivo, que saiu da jornada (D-25).

> Data: 19/11/2026, **atualizada em 20/11/2026** · Baseada em código, configurações e testes deste checkout. Nenhum treino foi executado, nenhum checkpoint foi alterado.
> Protocolo de referência: dossiê, Seção 9.2 (14 itens) e Seção 5.2 (EVAL-VERAZ).

## 0. Atualização de 20/11 — o modelo mudou para EfficientNet-B0 V2

Na branch `escudo-veraz` (`5e52412`), o detector padrão passou a ser **EfficientNet-B0 V2** (`effb0_deepfake_fp32.onnx`, com fallback para `effb0_deepfake_int8.onnx`). O ConvNeXt-Tiny v4 continua publicado na Release `v4.0.0` do GitHub (`deepfake_detector_custom_v4_verdadeiro.onnx`, 111 MB). As seções 1 a 9 abaixo descrevem o v4; **esta seção vale para o modelo atual**.

### 0.1 Fatos verificados nos arquivos recebidos

| Item | `effb0_deepfake_fp32V2.onnx` | `effb0_deepfake_int8V2.onnx` |
|---|---|---|
| SHA-256 | `ab5dede2c8862108da88c4eb9c8de5ed54bfb1cfa80da8283567c849abd48d3a` | `ed6bf3ba01666923789f46766eee92d98b3c84665eef0d375c61966e0abe4194` |
| Tamanho | 16,0 MB | 4,3 MB |
| Produtor | `pytorch` (torch.onnx.export), opset 17 | `onnx.quantize` (quantização **dinâmica** do ONNX Runtime) |
| Entrada / saída | `input [batch, 3, 224, 224] float` → `logits [batch, 2] float` | idem |
| Softmax no grafo | Não (logits brutos, como o backend espera) | Não |
| Parâmetros | 3.989.102 — compatível com EfficientNet-B0 com cabeça de 2 classes | 3.989.590 |
| Cabeça | `GlobalAveragePool → Flatten → Gemm` (linear direta após o pooling) | `MatMulInteger` |
| Metadados de treino | Nenhum (sem descrição, sem dataset, sem versão) | Nenhum |

Medições neste notebook (Intel i5-1135G7, 4 núcleos/8 threads, ONNX Runtime 1.29, mesmas opções de sessão do backend):

| Medição | fp32 | int8 |
|---|---|---|
| Carregamento | 67 ms | 129 ms |
| Inferência p50 / p95 (1 imagem) | **7,8 / 8,7 ms** | **39,3 / 42,9 ms** |
| Concordância com o fp32 em 40 entradas sintéticas (ruído, cores lisas, gradientes) | — | diferença média de 0,23 em p(fake); **20% caem do lado oposto de 0,5** |
| p(fake) em entradas sem rosto | vai de 0,000 a 1,000 | idem |
| Suíte de testes da branch com o fp32 | **41 passaram**, 2 falharam (modo ViT, falta `torch`) | não testada |

Conclusões objetivas:
1. **Usar só o fp32.** O int8 é ~5× mais lento nesta CPU (a quantização dinâmica de convoluções costuma ser lenta em CPU) e não reproduz o fp32. As entradas sintéticas não são rostos; a divergência em rostos reais precisa ser medida, mas, com o fp32 em 8 ms, não há motivo para usar o int8.
2. **O modelo é muito confiante fora da distribuição**: dá 0 ou 1 para ruído e cores lisas. Por isso o gate de qualidade e de presença de rosto precisa vir **antes** do score, e o estado INCONCLUSIVO é obrigatório.
3. **A explicabilidade fica mais fácil**: com o checkpoint PyTorch, Grad-CAM/HiResCAM são aplicáveis diretamente, porque a cabeça é linear logo após o pooling. Só com ONNX, a oclusão continua viável (8 ms por passada → uma grade 7×7 custa ~0,4 s).
4. **Os nomes não batem**: o código procura `effb0_deepfake_fp32.onnx`, e os arquivos recebidos se chamam `...fp32V2.onnx`. Se o arquivo não for encontrado, o código cai para `deepfake_detector_custom.onnx`, ou seja, **pode carregar outro modelo sem avisar**. É preciso fixar caminho + SHA-256 na configuração.

### 0.2 Respostas do autor × evidência

As respostas do autor descrevem principalmente o **ConvNeXt v4**. Para o EfficientNet-B0 V2 **não há descrição de treino, dados, divisão nem métricas**.

| # | Afirmação do autor | Status | Observação |
|---|---|---|---|
| 1 | v4 com 107 MB, SHA `dc4a7e66…`; `.pth` "pode ser compartilhado" | ⚠️ Parcial | A Release tem `deepfake_detector_custom_v4_verdadeiro.onnx` com 111.416.621 bytes. O hash não foi conferido. O `.pth` não foi entregue. O script `export_vit_onnx.py` grava um ViT do Hugging Face com o **mesmo nome** `deepfake_detector_custom.onnx` — confirmar qual arquivo é qual. |
| 2 | `src/lib/` incluída e `.gitignore` corrigido | ✅ Verificado | `npm ci && npm run build` passa (395 kB de JS). |
| 3 | Treino em Colab/Kaggle, AdamW, cosseno, label smoothing; notebooks "podem ser compartilhados" | ❌ Não entregue | Vale para o v4. Para o V2 não há informação. |
| 4 | Celeb-DF v2, "Manjil-190k" (Kaggle), WildDeepfake, SBI | ⚠️ Declarado | Sem links nem contagens. O artigo do SBI é de Shiohara & **Yamasaki** (CVPR 2022), e não "Shiohara & Matsuo". O erro sugere texto escrito sem consultar a fonte; pedir links conferidos. |
| 5 | Divisão por vídeo/identidade em Celeb-DF/WildDeepfake; Manjil com "split estratificado prévio" | ⚠️ Risco | Um split estratificado **não** separa identidades. Como o Manjil é a maior base, o vazamento pode inflar a acurácia de validação. |
| 6 | 224², ImageNet, margem de 10%, aumentos JPEG 50–95, ±15°, brilho/contraste, resize | ✅ Coerente | Bate com `preprocess_image` e com `frame.js` (`side = faceSide × 1,2`). Falta confirmar se o V2 usou o mesmo pré-processamento. |
| 7 | 94,1% de acurácia na validação; ao vivo "o score sofreu atenuação" | ⚠️ In-domain apenas | Acurácia na validação das próprias bases, sem AUC, sem IC, sem conjunto externo. A "atenuação" ao vivo **é** a evidência de mudança de domínio. |
| 8 | Classe 1 = fake; saída em logits | ✅ Estrutura / ⚠️ semântica | Logits `[batch, 2]` sem softmax confirmados no V2. Que o índice 1 é "fake" só se verifica com rostos rotulados. |
| 9 | 20–30 ms por frame em CPU | ✅ Superado | O fp32 V2 mediu 7,8 ms p50 aqui. |
| 10 | Treino concluído; fine-tuning planejado com frames da telemetria | ⚠️ Atenção | Frames de chamadas incluem rostos de terceiros: exige consentimento e um split por pessoa/clipe. |
| 11 | `cropFace` envia só o rosto com 10% de margem | ✅ Verificado | O comentário "cabeça, ombros" em `config.js` é legado e deve ser corrigido. |
| 12 | Limiares definidos em testes manuais com deepfakes do Silvio Santos e do Elon Musk; CSVs existem | ⚠️ | Os CSVs não foram compartilhados. **Não usar deepfakes de pessoas reais sem autorização em slides ou na demo** (regulamento 1.3.2 e dossiê 10.2). |
| 13 | Branch `escudo-veraz` criada sem tocar na `main` | ❌ Divergente | Os mesmos 3 commits foram para a `main` (`main` = `escudo-veraz` = `5e52412`). O original está preservado na tag `v4.0.0` (`0ade9b8`). |

### 0.3 Mudanças de comportamento na branch (código lido)

- Agregação: mediana de 10 frames com EMA (α 0,18 subindo, 0,35 descendo). Antes: percentil 85 com subida rápida.
- Limiares do modo ONNX: 0,60 para atenção e 0,82 para deepfake (antes 0,40 e 0,70). Ainda fixos e sem calibração; a resposta continua declarando `confidence: high`.
- Reset automático quando passa mais de 1,5 s sem frames. O frontend envia 1 frame/s com stop-and-wait, então qualquer atraso acima de 0,5 s zera o estado.
- Novas rotas `POST /reset` e `GET /model-info`, sem autenticação.
- O fallback sem modelo **continua devolvendo `safe`** (`analyzer.py:761`).
- O estado de suavização (`smoothed_risk`) continua global no singleton, mesmo com o histórico por sessão.

## 1. Resumo em uma frase

O detector "oficial" do projeto (ConvNeXt-Tiny "v4" em ONNX) **não está no repositório e não tem código de treino, dados, divisão, métricas nem logs versionados**; portanto, hoje ele é um **artefato não auditável**. O que existe e pode ser auditado é o *encapsulamento* de inferência (pré-processamento, softmax, suavização temporal) e a camada de fusão heurística em volta dele.

## 2. Inventário de modelos encontrados

| Modelo | Onde aparece | Arquivo no repo? | Executável aqui? | Estado |
|---|---|---|---|---|
| ConvNeXt-Tiny "v4" (classes: 0=real, 1=fake), entrada 1×3×224×224, normalização ImageNet, saída logits → softmax | `analyzers/custom_onnx_detector.py` | **Não** (`*.onnx` no `.gitignore`) | Não | Modo padrão (`detector_mode: onnx`). Docstring cita treino em "Celeb-DF + Manjil-190k + WildDeepfake + SBI". |
| EfficientNet-B0 ONNX | commit `314ed94`, `config.json → onnx_path` | Não | Não | Substituído pelo v4; resíduo de configuração. |
| ViT `prithivMLmods/Deep-Fake-Detector-v2-Model` (+ fallback `dima806/deepfake_vs_real_image_detection`) | `analyzers/vision_detector.py` | Não (baixa do Hugging Face) | Não (`torch` ausente) | Licença declarada no Hub: Apache-2.0 (ambos; verificado via API do Hub). Dados de treino não verificados. |
| HistGradientBoosting tabular sobre 64 features forenses | `models/model_calibrated.joblib` (+ `.json`) | Sim (4,3 MB) | **Não** com scikit-learn 1.9.1 (serializado em 1.6.1) | AUC declarada **0,668** em "FaceForensics++_C23_balanced_2000vids", com `invert: true` (o score precisou ser invertido). |

## 3. Respostas às 12 perguntas da missão

| # | Pergunta | Resposta com evidência |
|---|---|---|
| 1 | Qual arquitetura? | **Declarada**: ConvNeXt-Tiny com cabeça de 2 classes, exportada para ONNX (entrada `input`, saída `output`). **Não confirmada**: sem o arquivo não é possível inspecionar o grafo. |
| 2 | Está efetivamente treinado? | **Provavelmente sim na máquina do autor** (os commits ajustam limiares olhando logits reais e há um log de diagnóstico `[ONNX DIAG]`), mas **não há evidência verificável no repositório**: nenhum checkpoint, hash, notebook, curva de treino ou relatório. |
| 3 | O treinamento está em execução? | **Não há indício** de treino neste ambiente: nenhum script de treino neural, nenhum processo, nenhuma pasta de checkpoints/logs. Se houver treino, é em outra máquina/Colab — **perguntar ao autor**. |
| 4 | Dados suficientes e adequados? | **Desconhecido.** As bases citadas são, em sua maioria, de **uso acadêmico/não comercial** (Celeb-DF, WildDeepfake — conforme a tabela 5.1 do dossiê). "Manjil-190k" parece referir-se a um dataset de imagens do Kaggle (origem, licença e método de geração a confirmar). SBI (Self-Blended Images) é técnica de aumento sintético que tende a ajudar a generalização para face-swap, mas a licença do código deve ser verificada. Nenhuma base é de videochamada brasileira, nenhuma cobre difusão recente de forma documentada. |
| 5 | Problemas de generalização? | **Esperados, não medidos.** O dossiê cita quedas fortes fora do domínio em benchmarks públicos; nada no repo mede o modelo fora do domínio. O domínio de uso (captura de tela de chamada, 720p, JPEG Q0.7, 1 fps, recorte do frontend) difere das bases de treino. |
| 6 | Risco de vazamento treino/teste? | **Alto e não descartável.** Celeb-DF tem só 59 identidades; datasets de imagens soltas (tipo Kaggle) costumam ter frames do mesmo vídeo/identidade nos dois lados. Sem o script de divisão não há como verificar separação por identidade/vídeo-fonte. O pipeline tabular tem GroupKFold, mas cai para **divisão por linha** (`np.arange(len(df))`) quando faltam `person_id`/`video_id` — e em FF++ agrupar só por `video_id` não separa o vídeo real do fake derivado dele. |
| 7 | Reação a compressão? | **Não medida.** O frontend já envia JPEG Q0.7 de uma tela capturada (dupla compressão: codec da chamada + JPEG). `scripts/evaluate.py` tem varredura JPEG/blur/H.264, mas só para o pipeline tabular e sem dados. |
| 8 | Geradores desconhecidos? | **Sem evidência.** Nenhum teste cross-generator. Tratar como não suportado até prova em contrário. |
| 9 | Execução em CPU? | **Sim, por desenho**: `onnxruntime` CPUExecutionProvider, threads ajustadas. Latência **não medida** (arquivo ausente); os comentários do código se contradizem (~25 ms vs 160–280 ms). ConvNeXt-Tiny a 224² é um modelo médio para CPU; deve caber em ~1 inferência/s sem problemas, mas é preciso medir no notebook da apresentação. |
| 10 | Métricas comprovadas? | **Nenhuma para o modelo neural.** A única métrica versionada é AUC 0,668 do modelo tabular (in-domain FF++ c23, com inversão de classe) — fraca e de outro modelo. |
| 11 | Custo de melhorar ou substituir? | Ver §6. Resumo: **calibrar e envolver** o modelo atual custa horas (se o arquivo e alguns clipes rotulados existirem); **retreinar** com protocolo correto custa dias + GPU — inviável antes de 22/11; **substituir** por ViT do Hub custa ~1 h de integração, mas também sem métricas no nosso domínio. |
| 12 | Que evidência justificaria uso em demo pública? | (a) arquivo `.onnx` com hash SHA-256 registrado e origem conhecida; (b) pré-processamento de treino documentado e igual ao de inferência; (c) latência p50/p95 medida no notebook da demo; (d) taxa de falso positivo medida em clipes **reais e autorizados** da equipe capturados pelo próprio pipeline (meta: nenhum "indício relevante" em rostos reais com boa qualidade); (e) comportamento nos 3 clipes oficiais da demo registrado; (f) apresentação como **"triagem experimental com abstenção"**, nunca com acurácia de laboratório como verdade de campo. |

## 4. Os 14 itens do protocolo 9.2 do dossiê

| Item | Status | Observação |
|---|---|---|
| 1. Código-fonte do modelo e treino | ❌ Ausente | Só inferência. |
| 2. Arquitetura exata e cabeça | ⚠️ Declarada | ConvNeXt-Tiny, 2 classes (docstring). |
| 3. Datasets | ⚠️ Declarados | Celeb-DF, "Manjil-190k", WildDeepfake, SBI. |
| 4. Licenças | ❌ Não documentadas | Maioria acadêmica/não comercial ⇒ rotular a demo como **pesquisa experimental**. |
| 5. Origem/consentimento | ❌ | Bases públicas sem consentimento dos retratados (Celeb-DF, WildDeepfake). |
| 6. Pré-processamento exato | ⚠️ Parcial | Inferência: resize 224 (INTER_AREA), RGB, ImageNet. **Recorte**: no live, imagens quadradas não são recortadas no backend — o enquadramento depende de `cropFace` do frontend, que **não está no repo**. Margem de treino desconhecida. |
| 7. Divisão treino/val/teste | ❌ | Desconhecida. |
| 8. Formato/tamanho do checkpoint | ⚠️ | ONNX; tamanho desconhecido. |
| 9. Métricas in-domain e OOD | ❌ | Nenhuma. |
| 10. Logs reproduzíveis | ❌ | Nenhum. |
| 11. Requisitos computacionais | ⚠️ | CPU via ONNX Runtime; não medido. |
| 12. Ambiente de execução | ⚠️ | Python 3.12 funciona; versões não fixadas. |
| 13. Versões de dependências | ❌ | `requirements.txt` sem pins; o `.joblib` já quebrou por versão. |
| 14. Limitações conhecidas | ✅ Parcial | README e HEATMAP.md são honestos sobre limites do pipeline forense. |

Veredito pelo critério do dossiê (Alternativas A/B/C): **ainda não é possível escolher A com segurança**. A decisão fica **condicionada** às respostas do autor (ver §7). Recomendação operacional: implementar a interface `DetectorAdapter` de forma que A (modelo da equipe), B (baseline aberto) e "nenhum modelo" sejam intercambiáveis por configuração, e decidir com base em medições feitas no próprio notebook.

## 5. Problemas técnicos no encapsulamento e na decisão

1. **Estado temporal global**: histórico, EMA e `last_inference_time` vivem no singleton — duas abas/conexões contaminam o risco uma da outra, e o reset de uma zera a outra.
2. **Falha silenciosa**: exceção em `session.run` só gera `warning` e devolve o último risco suavizado, congelando a tela num valor antigo.
3. **Limitador de taxa** (50 ms) devolve valor antigo sem indicar que não houve inferência.
4. **Pico como alvo**: percentil 85 de 25 frames + subida rápida (α 0,45) e descida lenta (α 0,08) favorecem alarmes persistentes; sem dado de calibração que justifique.
5. **Fusão manual**: 85% ONNX + 15% heurísticas (heatmap p90, piscada, tremor) + "salvaguarda forense" com 8 constantes não calibradas; piscada é sinal obsoleto segundo a literatura citada no dossiê.
6. **Limiares fixos** 0,40/0,30/0,70/0,55 e `confidence: high` declarado sem calibração.
7. **Explicações não vêm do modelo**: os "motivos" e o mapa exibido vêm de heurísticas de patch; só a frase "Padrões de síntese facial detectados pela rede ConvNeXt-Tiny" se relaciona ao modelo.
8. **Sem modelo ⇒ "safe"**: o fallback heurístico pode pintar a tela de verde sem nenhum classificador.

## 6. Comparação com alternativas (sem métricas inventadas)

Os números de literatura abaixo são **os citados no dossiê** e não foram reproduzidos aqui; não são comparáveis ao nosso modelo porque foram obtidos em outros dados.

| Opção | Desempenho comprovado no nosso domínio | Robustez OOD (literatura citada no dossiê) | CPU | Licença | Integração com o repo | Risco na apresentação |
|---|---|---|---|---|---|---|
| **ConvNeXt-Tiny v4 da equipe (A)** | Nenhum | Desconhecida | Provável OK (ONNX) | Dados não comerciais ⇒ só demo de pesquisa | Já integrado | Médio: depende do arquivo e de clipes de validação |
| **ViT do Hugging Face (B)** | Nenhum | Desconhecida; modelos de "real vs fake" do Hub frequentemente são treinados em um único dataset de imagens | Pesado sem ONNX (torch) | Apache-2.0 declarada no Hub | Código já existe (`vision_detector.py`) | Médio-alto: +2 GB de dependências, download |
| **EfficientNet-B0/B4, Xception** (DeepfakeBench) | Nenhum | Dossiê: ~0,76–0,79 AUC média cross-dataset | B0 leve | Código do DeepfakeBench é de pesquisa; pesos variam | Exigiria exportar ONNX | Alto antes de 22/11 |
| **CLIP/DINOv2 + LoRA** | Nenhum | Dossiê: ganhos OOD relatados | Pesado | Varia | Exigiria treino | Inviável no prazo |
| **Modelos temporais (FTCN etc.)** | Nenhum | Melhor para vídeo, pesados | Ruim em CPU | Pesquisa | Incompatível com 1 fps | Inviável no prazo |
| **C2PA (proveniência)** | Determinístico | Não depende de gerador | 0,6–2 ms medidos | Apache-2.0/MIT | Novo módulo | Baixo (já instalado e testado em venv) |
| **Motor contextual antigolpe** | Regras auditáveis | Independe de deepfake | Desprezível | Próprio | Novo módulo | Baixo |

Conclusão: **não substituir o modelo** antes do evento. Nenhuma alternativa tem evidência melhor no nosso domínio, e a troca não muda a narrativa. O ganho competitivo está em **envolver** o modelo com abstenção honesta, C2PA e o motor contextual.

## 7. Benchmark justo proposto (executar só com autorização e dados autorizados)

1. **Conjunto da equipe** (consentido): ≥10 clipes reais curtos de integrantes (luzes, câmeras e distâncias diferentes) + clipes manipulados autorizados (face-swap de integrante adulto, gerado com consentimento) + versões recomprimidas (JPEG Q90/Q60/Q40, redução de resolução, H.264 CRF 23/32, captura de tela).
2. **Mesmo caminho de captura** para todos os modelos: tocar o clipe numa aba e passar pelo Escudo (telemetria `ESCUDO_LOG=1` + `POST /label`), ou um script que reproduz exatamente `cropFace`.
3. **Métricas**: AUC e PR-AUC com IC por bootstrap **por clipe** (não por frame), FPR em reais, taxa de abstenção, ECE/Brier após calibração (temperatura/Platt), latência p50/p95.
4. **Regra de decisão** (do dossiê): com <2 pontos de AUC de diferença, vence o mais rápido/mais bem calibrado/licença mais simples.
5. **Nunca** comparar com números de artigos como se fossem equivalentes.

Com o volume de dados possível até 22/11 (dezenas de clipes), qualquer número é **indicativo** e deve ser apresentado assim.

## 8. Explicabilidade possível com o que existe

- **Só ONNX disponível**: mapa de **oclusão** (cobrir blocos da imagem e medir a queda do score) é fiel ao modelo por construção e não precisa de gradientes. Custo ≈ (nº de blocos + 1) inferências — adequado para análise de arquivo sob demanda, **não** para o modo ao vivo.
- **Se o autor tiver o checkpoint PyTorch**: Grad-CAM via `pytorch-grad-cam`. Observação: HiResCAM pressupõe cabeça linear direta após o pooling; ConvNeXt tem LayerNorm entre pooling e classificador, então a equivalência exata do HiResCAM não vale — usar Grad-CAM e validar.
- **Sanidade**: teste de randomização (Adebayo) — com ONNX dá para randomizar inicializadores do grafo com a biblioteca `onnx` e verificar que o mapa muda.
- Regras do dossiê mantidas: aviso de "não é laudo", mapa oculto em INCONCLUSIVO, nunca usar o heatmap heurístico atual como "explicação do modelo".

## 9. Perguntas ao autor do detector

Ver lista completa em [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md#perguntas-ao-integrante-responsável-pelo-detector).
