# Riscos Técnicos e Competitivos

> Severidade: **Crítica** (impede a demo ou expõe a equipe), **Alta**, **Média**, **Baixa**. Evidências em [REPOSITORY_AUDIT.md](REPOSITORY_AUDIT.md) e [MODEL_AUDIT.md](MODEL_AUDIT.md).

## Atualização de 20/11 (noite) — Veraz Jovem

Com o pivô (D-17 a D-28 em [DECISIONS.md](DECISIONS.md)), vários riscos do monitor ao vivo deixam de valer e surgem outros, de integração, conteúdo e ética.

### Status dos riscos anteriores

| ID | Status |
|---|---|
| R-01 | ✅ Resolvido |
| R-02 | ⚠️ Reduzido: fp32 V2 recebido; treino, dados e métricas seguem desconhecidos → o lab é **didático**, sem promessa de acurácia |
| R-03 | ⚠️ Continua no código legado; **no laboratório é obrigatório** devolver INCONCLUSIVO sem modelo (VJ-21) |
| R-04, R-10, R-12, R-15, R-16, R-17 | ⏸️ **Fora de escopo**: monitor ao vivo, heatmap, upload e `/verificar` não entram na jornada |
| R-05 | ⚠️ Vale para o lab: estado por requisição (VJ-21) |
| R-06 | ⚠️ Vale: o lab usa o mesmo `cropFace` do treino declarado (margem 10%) |
| R-07 | ⚠️ Vale, mas o efeito é menor: o lab **mostra** falsos positivos e incerteza como lição |
| R-08 | ⚠️ Vale para o backend do lab (Brenno fixa versões do que o lab usa) |
| R-09 | 🔴 **Sobe para Crítico** (ver R-25) |
| R-11 | ⏸️ Fora de escopo (C2PA no roadmap) |
| R-13 | ⚠️ Vale: testes do lab sem rede e com `skipif` sem `.onnx` |
| R-14 | ⚠️ Vale: o model card declara as bases e o uso só didático |
| R-18 | ⚠️ Vale: backend só em `127.0.0.1` |
| R-19, R-20 | ⚠️ Mitigados por VJ-20 (caminho + hash; sem int8) |
| R-21 | ⏸️ Fora de escopo (reset do WebSocket) |
| R-22 | ✅ Resolvido: repositório privado (404 sem autenticação, conferido em 20/11) |
| R-23 | ⚠️ Vale: só mídia autorizada (D-20) |
| R-24 | ⚠️ Vale: `main` = `escudo-veraz` até `5e52412`; original na tag `v4.0.0` |
| C-01 a C-06 | Substituídos pelos riscos competitivos abaixo |

### Novos riscos

| ID | Risco | Sev. | Mitigação | Dono |
|---|---|---|---|---|
| R-25 | MediaPipe baixado no `postinstall` (`frontend/public/mediapipe/`, fora do Git): sem internet no evento, o lab fica sem detecção de rosto | **Crítica** | Rodar `npm ci` hoje; copiar a pasta para pendrive; teste em modo avião (VJ-40); sem rosto ⇒ INCONCLUSIVO explicado | Brenno |
| R-26 | Três pessoas no mesmo frontend com Claude Code: conflitos e build quebrado na véspera | **Alta** | Pastas com dono único (TEAM_PLAN §2); contratos congelados; stubs na 1ª hora; `git pull --rebase` antes de cada push; só o Eu edita `App.jsx` e `package.json` | Todos |
| R-27 | Filtro da mentoria burlável ("nove oito...", "8 6 9 9", "zap", emojis) ou bloqueando frases comuns ("tenho 15 anos", "aula 3") | **Alta** | Testes adversariais e lista de controle (VJ-30); na tela, dizer que o filtro é uma das camadas, junto com professor visível e denúncia | Eu |
| R-28 | O checador passa falsa sensação de segurança quando não acha sinais | **Alta** (ética) | Sem nível "seguro"; rótulo "não achei sinais fortes — isso não garante"; ação padrão sempre "confirme por outro canal" | Cadu |
| R-29 | Número errado no slide diante de banca do governo | **Alta** | Só [FONTES_VERIFICADAS.md](FONTES_VERIFICADAS.md) (D-26); revisão cruzada às 8h de 22/11 | Eu |
| R-30 | Mentores ou instituições parecerem parceiros reais | **Alta** (ética/regulamento 1.3.2.b) | Mentores fictícios rotulados "exemplo"; no pitch, parcerias são "a buscar", nunca "confirmadas" | Eu |
| R-31 | O lab ser lido como "vigilância por IA" ou "detector que funciona" | **Alta** | Sem câmera, sem upload (D-20); mensagem central = "às vezes a IA tem que dizer *inconclusivo*"; citar o glossário da Res. CNE/CP 1/2026 (item 34) | Brenno + Eu |
| R-32 | Backend do lab falhar no palco | **Média** | A jornada não depende dele; plano B rotulado (VJ-25); demo ao vivo só se a banca pedir, o pitch usa capturas | Brenno |
| R-33 | Escopo grande demais para o tempo | **Alta** | P0 enxuto (4 telas); P1 só depois do teste integrado de 21/11, 23h | Eu |
| R-34 | Links de oportunidades quebrados ou prazos vencidos | **Média** | `verificado_em` em cada item; a tela mostra a data; checar de novo em 22/11 de manhã | Eu |
| R-35 | Prometer financiamento indisponível (Centelha 3 já está em contratação) | **Média** | No modelo de negócio, citar "editais estaduais de inovação" sem valores; CPSI com números da LC 182 | Eu |
| R-36 | Interpretação errada da Lei 14.811 ("voluntários", prazo de 6 meses) | **Média** | Usar a redação de FONTES_VERIFICADAS §3; mentores só por instituições âncora | Eu |
| R-37 | Uso de código pré-existente (detector, monitor) questionado pela organização | **Média** | Perguntar na abertura (21/11, 13h50); deixar claro que o detector é do integrante Brenno, anterior ao evento, e que a jornada foi feita no evento | Eu |

### Riscos competitivos (Veraz Jovem)

| ID | Risco | Mitigação |
|---|---|---|
| C-07 | Ser visto como "mais um app educativo" | Abrir pelo dado do Procon/MPPI e pelo dado de que metade dos pais aprende com os filhos; mostrar a ponte concreta para PIT, IMPA Tech e Piauí Oportunidades |
| C-08 | Banca de segurança pública × banca de inovação | Os primeiros 50 s amarram as duas frases do desafio |
| C-09 | "Por que não usar o Piauí Oportunidades?" | Não competimos: somos a ponte segura até ele, para quem ainda tem menos de 18 anos e não tem conta gov.br/PC |
| C-10 | Pergunta sobre acurácia do detector | "Não prometemos detecção. O lab ensina por que a IA às vezes não sabe, como pede a Resolução CNE/CP 1/2026" |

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
