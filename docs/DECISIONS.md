# Registro de Decisões

Formato curto: contexto → decisão → consequência. Status: **Proposta** (aguarda revisão humana), **Aceita**, **Rejeitada**.

| ID | Decisão | Status | Contexto e justificativa | Consequência |
|---|---|---|---|---|
| D-01 | Adotar a **Estratégia C (híbrida)** | Proposta | Núcleo de captura/protocolo/gate é bom e testado; decisão/UX contradizem o dossiê; modelo incerto ([REUSE_STRATEGY.md](REUSE_STRATEGY.md)) | Refatoração cirúrgica + novos módulos no mesmo repo |
| D-02 | Trabalhar na branch `escudo-veraz`; `main` intocada | Proposta | Preservar o trabalho do autor e permitir comparação | Merge em `main` só com aceite do autor |
| D-03 | **Não retreinar nem trocar o modelo** antes de 22/11 | Proposta | Nenhuma alternativa tem evidência melhor no nosso domínio; prazo | Esforço vai para abstenção, C2PA e antigolpe |
| D-04 | Sistema deve funcionar **sem modelo** (`NullDetector` → INCONCLUSIVO) | Proposta | R-02/R-03 | Demo nunca depende de um arquivo único |
| D-05 | Saída visual em **3 estados**; sem % de risco na UI principal | Proposta | Seção 5.2 e 10.1 do dossiê; NIST AI 100-4 citado no dossiê | Score bruto só em "detalhes técnicos" |
| D-06 | Heatmap heurístico sai da tela principal; XAI real = oclusão sob demanda em arquivo (P1) | Proposta | Mapa atual não reflete o modelo | Live sem mapa ou com rótulo "sinal heurístico" |
| D-07 | Manter frontend em **JavaScript** (não migrar para TS agora) | Proposta | Migração não agrega valor em 2 dias | Revisitar no MVP |
| D-08 | Arquivo: recorte facial no **navegador** (mesmo MediaPipe/`cropFace`); arquivo original ao backend só para C2PA | Proposta | Pré-processamento idêntico ao live; OpenCV local sem detector facial | `/analyze/media` aceita `face_crops[]` opcionais |
| D-09 | Um único backend FastAPI com routers (live, media, context) | Proposta | Um comando para subir a demo | Sem microserviços no protótipo |
| D-10 | Arquivar pipeline tabular e modo ViT (código mantido, fora do caminho padrão) | Proposta | AUC 0,668 invertida; quebra por versão; torch pesado | `requirements-optional.txt` |
| D-11 | Tratar a pergunta "jovens do interior / IA / mentoria segura" como **parte do desafio oficial** | Proposta | Está no regulamento 2026, p. 1 | Trilha Guardiões de IA vira P1 de produto e de pitch |
| D-12 | Piscada não entra em nenhuma decisão | Proposta | Sinal obsoleto (dossiê, Seção 4.3) | Mantida só como telemetria |
| D-02 | (atualização 20/11) Branch `escudo-veraz` criada pelo autor; a `main` recebeu os mesmos commits | **Fato** | Tag `v4.0.0` = estado original | Ver decisão humana H-01 em [TEAM_PLAN.md](TEAM_PLAN.md) |
| D-13 | Detector padrão = **EfficientNet-B0 V2 fp32**; o int8 sai do fallback automático | Proposta | fp32 com 7,8 ms; int8 5× mais lento e divergente ([MODEL_AUDIT.md §0](MODEL_AUDIT.md)) | Arquivo + SHA-256 fixados na configuração |
| D-14 | O carregamento do modelo verifica o SHA-256 e recusa arquivo desconhecido (vira `NullDetector`) | Proposta | Risco de troca silenciosa (R-19) | `/health` exibe id + hash |
| D-15 | Pesos (`.onnx`) fora do Git; distribuição só entre a equipe até decidir licenças | Proposta | Repo público; dados de treino não comerciais | Ver H-02 |
| D-16 | Calibração e demo só com mídia autorizada de integrantes adultos | Proposta | R-23; dossiê 10.2; regulamento 1.3.2 | Clipes de celebridades ficam fora |
