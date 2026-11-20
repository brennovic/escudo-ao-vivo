# Estratégia de Reaproveitamento

> ⛔ **Obsoleto em 20/11/2026 (noite).** Era o plano de reaproveitamento do Escudo Veraz (Estratégia C, D-01), substituído pela arquitetura híbrida do Veraz Jovem (D-18). O que se reaproveita agora está em [TARGET_ARCHITECTURE.md](TARGET_ARCHITECTURE.md) (§3 e Anexo A). Mantido como histórico.

> Como transformar o `escudo-ao-vivo` no protótipo do **Escudo Veraz** aproveitando o máximo do trabalho existente sem herdar seus problemas estruturais.
> Base de evidências: [REPOSITORY_AUDIT.md](REPOSITORY_AUDIT.md) e [MODEL_AUDIT.md](MODEL_AUDIT.md).

## 1. Restrições que pesam na decisão

| Restrição | Fonte | Consequência |
|---|---|---|
| Entrega oficial = **PDF de ~10 slides até 13h de 22/11 + pitch de até 3 min** | Regulamento 2026, itens 8.1 e 8.2 | O software é evidência, não o produto avaliado. Confiabilidade da demo > sofisticação do modelo. |
| 5 critérios de peso igual (0–5): criatividade, aplicabilidade, modelo de negócio, **barreira de entrada ("barreiras de implementação")**, elemento futuro | Regulamento 2026, item 9.1 | Detector puro pontua mal; o valor está no ecossistema. |
| O desafio oficial traz **as duas frases**: "Cidadania digital contra golpes e deepfakes: da escola à comunidade" **e** "Como podemos orientar e conectar jovens do interior a oportunidades em IA, com mentoria segura e compartilhamento responsável de suas informações?" | Regulamento 2026, p. 1 | A hipótese do dossiê de "erro editorial" fica **enfraquecida**: a segunda pergunta está no próprio regulamento. A trilha *Jovens Guardiões de IA* deve ser visível no produto e no pitch, não só nota de rodapé. |
| Trabalho baseado em aplicativo existente é admitido com garantias de direitos | Regulamento 2026, item 1.4 | Reaproveitar o repo é permitido; ainda vale confirmar na abertura (21/11, 13h50). |
| Hoje é 19/11 à noite; evento 21–22/11 | Calendário | ~2 dias úteis. Nada de retreino. |

## 2. O que o repositório vale (inventário de valor)

| Componente | Valor para o Escudo Veraz | Decisão |
|---|---|---|
| Captura de aba + MediaPipe local + seleção de rosto (frontend) | **Alto**: demo "ao vivo" é visualmente forte e cobre o golpe de videochamada (falso familiar/falsa central por vídeo); apoia *Elemento Futuro* | **Preservar** (após recuperar `src/lib/`) |
| Protocolo WebSocket com backpressure e validação | Alto: robusto e testado | **Preservar** |
| Gate de qualidade (blur, brilho, tamanho, oclusão) e warmup | Alto: é exatamente o insumo do estado INCONCLUSIVO | **Preservar e reaproveitar** como `quality_gate` |
| Wrapper ONNX (pré-processamento, softmax) | Médio-alto, **se** o arquivo vier | **Preservar** atrás de `DetectorAdapter`; corrigir estado por sessão |
| Modelo ConvNeXt-Tiny v4 | Desconhecido (não auditável) | **Condicional**: usar como "triagem experimental" só após checagens mínimas |
| Fusão heurística 85/15 + salvaguarda forense | Baixo/negativo: números mágicos, explicações que não vêm do modelo | **Substituir** por decisão em 3 estados calibrada |
| Heatmap heurístico 16×16 | Negativo como "explicação" | **Remover da tela principal**; manter só em "detalhes técnicos" com rótulo de heurística, ou desligar |
| Medidor de risco em %, voz "Possível deepfake detectado" | Negativo (contradiz a UX honesta) | **Substituir** pelos 3 estados e frases do dossiê |
| Telemetria rotulada + `analyze_log.py` | Alto para calibrar com clipes da equipe | **Preservar** |
| Pipeline tabular (features, train, calibrate, evaluate) + `.joblib` | Baixo: AUC 0,668 invertida, quebra por versão | **Arquivar** (manter código, tirar do caminho de execução) |
| ViT via Transformers | Baixo para a demo (pesado, sem métrica) | **Manter opcional**, fora do `requirements` principal |
| Testes de contrato/entrada | Alto | **Preservar** e ampliar |

## 3. Matriz comparativa das estratégias

Escala: ●●● alto · ●● médio · ● baixo.

| Dimensão | A — Evolução direta | B — Integração modular (detector intocado) | C — Híbrida (reaproveitar + substituir o inadequado) | D — Reconstrução seletiva |
|---|---|---|---|---|
| **O que é** | Refatorar `escudo-ao-vivo` e ir ampliando dentro dele | Manter o detector como está e construir os demais módulos ao lado (serviço separado) | Mesmo repo e mesma app; preserva captura, protocolo, gate e wrapper; troca decisão/UX/XAI; adiciona C2PA, antigolpe, upload e escola como módulos | App nova (estrutura do dossiê, TS, `backend/app/...`) importando só peças comprovadas |
| Vantagens | Zero fricção inicial | Não toca no trabalho do colega; isolamento | Aproveita o que funciona; corrige o que engana; um único `start_demo` | Estrutura limpa, aderente ao dossiê |
| Desvantagens | Herda fusão mágica, UX de %, estado global | Preserva justamente o que está errado (status "safe" sem modelo, % de risco, heatmap heurístico); 2 serviços na demo | Exige refatorar `analyzer.py` com cuidado | Joga fora trabalho funcional; reescreve frontend em TS sob pressão |
| Riscos | Alto: incoerência com a narrativa ética | Médio-alto: demo mostra duas filosofias opostas | Médio: regressão no live (mitigável com testes existentes) | Alto: prazo |
| Complexidade | ● | ●● | ●● | ●●● |
| Impacto no trabalho existente | Alto (muda tudo in-place) | Nenhum | Moderado e reversível (branch separada) | Alto (descarta) |
| Dependências | Arquivo ONNX + `src/lib` | Idem + orquestração de 2 serviços | Arquivo ONNX + `src/lib` (com fallback sem modelo) | Idem + nova base |
| Potencial de evolução | ●● | ●● | ●●● | ●●● |
| Compatível com o prazo | ●●● | ●● | ●●● | ● |
| Qualidade esperada da demo | ●● | ●● | ●●● | ●● (risco de incompletude) |
| Manutenção com Claude Code | ● (arquivo monolítico) | ●● | ●●● (módulos pequenos com contratos) | ●●● |

## 4. Estratégia recomendada: **C — Arquitetura híbrida**

Justificativa ancorada no repositório:

1. **O núcleo de engenharia é bom e testado** (validação, backpressure, gate, warmup, seleção de rosto: 27 testes passando). Reescrevê-lo (D) não traz ganho.
2. **A camada de decisão e de UX contradiz o dossiê** (status `safe` sem modelo, `confidence: high` fixo, % de risco, heatmap heurístico apresentado como explicação). Preservá-la intacta (A/B) põe a demo em choque com a tese de "abstenção honesta" — o maior diferencial do pitch.
3. **O modelo é incerto**; a arquitetura precisa funcionar **com ou sem ele**. Isso pede `DetectorAdapter` + estado INCONCLUSIVO explícito — uma substituição cirúrgica, não um serviço paralelo (B).
4. **A demo precisa subir com um comando, offline, em um notebook**. Um único backend FastAPI com routers (live + arquivo + contexto) é mais seguro que dois serviços.
5. **Manutenção com Claude Code** melhora com módulos pequenos e contratos JSON congelados.

Como preservar o trabalho e a comparação:
- Nunca alterar `main`. Trabalhar na branch **`escudo-veraz`** criada a partir de `main@0ade9b8`.
- Manter `detector_mode`/flag `LEGACY_FUSION=1` por algumas iterações para comparar a decisão antiga com a nova nos mesmos clipes.
- Tag sugerida `escudo-ao-vivo-v0` em `0ade9b8` (só com autorização).

## 5. O que preservar, melhorar, substituir e adicionar

| Ação | Componentes |
|---|---|
| **Preservar** | `useScreenCapture`, `useFaceMesh`, `useShieldSocket`, `CaptureStage`, `src/lib/*` (após recuperar), `_validate_message`, fila do WS, `imaging` (qualidade e features), `telemetry_log`, `analyze_log.py`, testes |
| **Melhorar** | `CustomONNXDetector` → estado por sessão, erro explícito, hash do modelo, latência medida; `.gitignore` (`lib/` → `/backend/lib/`); `requirements` com versões e extras opcionais; `/health` informando modelo/C2PA |
| **Substituir** | Fusão 85/15 + limiares fixos → `DecisionGate` de 3 estados; medidor %/voz → cartões de estado; heatmap heurístico na tela → oculto/rotulado; fallback "safe" sem modelo → INCONCLUSIVO |
| **Adicionar** | `DetectorAdapter` + `NullDetector`; leitor C2PA (4 estados); rota de análise de arquivo (imagem e vídeo curto) com upload seguro e descarte; motor contextual antigolpe (golpes do PI + canais oficiais); módulo escolar offline (prebunking, Palavra-Segredo, Guardiões de IA); XAI por oclusão sob demanda (P1) |
| **Arquivar** (não apagar) | Pipeline tabular e `.joblib`, modo ViT, `MOCK_MODE` (manter só para testes, com aviso visível) |
