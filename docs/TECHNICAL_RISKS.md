# Riscos Técnicos e Competitivos

> Severidade: **Crítica** (impede a demo ou expõe a equipe), **Alta**, **Média**, **Baixa**. Evidências em [REPOSITORY_AUDIT.md](REPOSITORY_AUDIT.md) e [MODEL_AUDIT.md](MODEL_AUDIT.md).

## Atualização de 20/11

| ID | Novo status |
|---|---|
| R-01 | ✅ **Resolvido**: `src/lib/` versionada; o build passa |
| R-02 | ⚠️ **Reduzido**: o EfficientNet-B0 V2 fp32 foi recebido (hash registrado; 7,8 ms). Treino, dados e métricas do V2 continuam desconhecidos |
| R-03 | ❌ **Aberto**: o fallback continua devolvendo `safe` |
| R-05 | ⚠️ **Parcial**: o histórico pode ser passado por sessão, mas `smoothed_risk` segue global |
| R-08 | ❌ Aberto |
| R-19 (novo) | **Alta**: troca silenciosa de modelo. O nome esperado (`effb0_deepfake_fp32.onnx`) difere do recebido (`…V2.onnx`), e há fallback para `deepfake_detector_custom.onnx`, que `export_vit_onnx.py` pode ter sobrescrito com um ViT de terceiros. Mitigação: caminho explícito + verificação de SHA-256 no carregamento + `/health` exibindo o hash |
| R-20 (novo) | **Alta**: o int8 diverge do fp32 e é 5× mais lento. Mitigação: remover o int8 do fallback automático |
| R-21 (novo) | **Alta**: reset automático com intervalo de 1,5 s contra 1 frame/s. Qualquer atraso zera o estado e prolonga o "analisando". Mitigação: limiar ≥ 3 s ou reset por troca de rosto/vídeo |
| R-22 (novo) | **Alta (competitiva/jurídica)**: o repositório é **público**. Fazer push do dossiê, das auditorias ou do plano expõe a estratégia a outras equipes. A Release redistribui pesos treinados em bases de uso não comercial. Mitigação: decisão da equipe (ver [TEAM_PLAN.md](TEAM_PLAN.md)) |
| R-23 (novo) | **Alta (ética/jurídica)**: limiares calibrados "no olho" com deepfakes de pessoas reais (Silvio Santos, Elon Musk). Não usar esses clipes em slides nem na demo; calibrar só com mídia autorizada |
| R-24 (novo) | **Média**: `main` = `escudo-veraz`, então a comparação com o original passa a depender da tag `v4.0.0` |

## Riscos técnicos

| ID | Risco | Sev. | Evidência | Mitigação | Dono |
|---|---|---|---|---|---|
| R-01 | Frontend não compila a partir do repo (falta `src/lib/`) | **Crítica** | Imports em `App.jsx`/`ShieldStatus.jsx`; `.gitignore:14 lib/` | Autor envia os 5 arquivos; trocar regra por `/backend/lib/`; commit na branch nova | Autor do detector |
| R-02 | Modelo ONNX ausente e não auditável | **Crítica** | `*.onnx` ignorado; sem treino/métricas | Obter arquivo + SHA-256 + origem; `NullDetector` garante funcionamento sem ele | Autor do detector |
| R-03 | Sem modelo, a UI mostra "safe" (verde) | **Crítica** (ética) | Medido: `status=safe`, `mode=heuristic_fallback` | Mapear para INCONCLUSIVO (P0) | Implementação |
| R-04 | UI de % de risco, voz "deepfake detectado", `confidence: high` fixo | Alta | `ShieldStatus.jsx`, `App.jsx`, `analyzer.py:517` | 3 estados + textos do dossiê | Implementação |
| R-05 | Estado temporal compartilhado entre conexões (singleton) | Alta | `CustomONNXDetector.history/smoothed_risk` | `DetectorSession` por conexão | Implementação |
| R-06 | Pré-processamento de inferência diferente do de treino | Alta | Enquadramento depende de `cropFace` ausente; margem 10%/30% divergente | Autor documenta o recorte do treino; teste que trava o contrato | Autor + implementação |
| R-07 | Falsos positivos em rostos reais no palco (luz, câmera, compressão) | Alta | Sem medição de FPR | Faixa INCONCLUSIVA larga; validar nos clipes reais da equipe; demo com clipes pré-testados | IA/Dados |
| R-08 | Dependências sem versão; `.joblib` já quebrou | Alta | sklearn 1.6.1 vs 1.9.1 | `requirements` com pins + `requirements-optional.txt`; wheels em cache local | Implementação |
| R-09 | Sem internet no evento (MediaPipe, fontes, pip/npm) | Alta | `postinstall` baixa modelo | Instalar tudo antes; testar em modo avião; empacotar `public/mediapipe` | Demo |
| R-10 | Heatmap heurístico confundido com explicação do modelo | Alta (ética) | `method: heuristica_patch_provisoria` exibido sobre o vídeo | Remover da tela principal; XAI por oclusão só em arquivo (P1) | Implementação |
| R-11 | Assinatura C2PA de teste não funcionar a tempo | Média | Só testado o caso sem manifesto | Testar `Builder`/c2patool cedo; plano B: amostra pública de teste do C2PA (verificar licença) | IA/Dados |
| R-12 | Upload de arquivo sem detector facial no servidor | Média | OpenCV headless aqui sem cascatas | Recorte no browser com MediaPipe (D-08) | Implementação |
| R-13 | Testes dependem de rede/artefatos (HF, ONNX) | Média | 6 falhas aqui | Marcar testes de modelo como `skipif` sem artefato; mock de rede | Implementação |
| R-14 | Licenças dos dados de treino (não comerciais) | Média | Celeb-DF/WildDeepfake | Rotular "pesquisa experimental"; no plano de negócio, prever re-treino com bases consentidas/licenciadas | Produto |
| R-15 | Live usa `getDisplayMedia`, inexistente no celular | Média | API de desktop | Posicionar live como módulo desktop/"Elemento Futuro"; mobile = `/verificar` + `/escola` | Produto |
| R-16 | `analyzer.py` monolítico dificulta mudanças rápidas | Média | 623 linhas, 3 ramos repetidos | Extrair adapters/decision antes de mexer na UX | Implementação |
| R-17 | Demo mostrar `?demo=1`/`MOCK_MODE` como real | Média (ética) | Botões de cenário | Faixa "SIMULAÇÃO" visível; nunca usar no pitch | Demo |
| R-18 | `/label` e WS sem autenticação, CORS `*` | Baixa (local) | `main.py` | Bind em `127.0.0.1` na demo | Implementação |

## Riscos competitivos

| ID | Risco | Mitigação |
|---|---|---|
| C-01 | Ser visto como "mais um detector de deepfake" | Abrir pelo golpe nº 1 do PI e mostrar o caso INCONCLUSIVO em que o motor contextual protege o Pix |
| C-02 | Ignorar a segunda frase do desafio (jovens do interior, IA, mentoria segura, dados) — **ela está no regulamento oficial** | Trilha *Jovens Guardiões de IA* com tela real: verificador de falsa vaga/mentoria + checklist de compartilhamento de dados |
| C-03 | Banca técnica perguntar a acurácia | Resposta honesta: sem métrica de campo; o que medimos (latência, FPR nos clipes da equipe) e o protocolo EVAL-VERAZ para o MVP |
| C-04 | Escopo "Frankenstein" em 3 minutos | Uma jornada única (Dona Raimunda/Lucas) atravessando as camadas |
| C-05 | Falha ao vivo no palco | Capturas reais nos slides; demo interativa só no Q&A |
| C-06 | Promessa de parcerias/números não confirmados | Marcar projeções como ilustrativas; nenhum parceiro citado como confirmado |
