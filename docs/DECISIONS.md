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

---

## Atualização de 20/11/2026 (noite) — pivô para o Veraz Jovem

Contexto: a proposta "Escudo Veraz" respondia ao título do desafio, mas não à pergunta oficial (jovens do interior, oportunidades em IA, mentoria segura, dados). A equipe adotou o **Veraz Jovem** ([ANALISE_PESQUISA_VERAZ_JOVEM.md](ANALISE_PESQUISA_VERAZ_JOVEM.md)). As decisões abaixo foram tomadas pela equipe (D-17, D-19, D-21) ou pelo líder técnico (demais) e valem a partir de agora.

### Status das decisões anteriores

| ID | Novo status | Por quê |
|---|---|---|
| D-01 (Estratégia C, híbrida sobre o detector) | **Substituída** por D-18 | O detector deixou de ser o centro |
| D-02 (branch `escudo-veraz`) | **Aceita** | `main` e tag `v4.0.0` intocadas |
| D-03 (não retreinar) | **Aceita** | Continua valendo |
| D-04 (funcionar sem modelo → INCONCLUSIVO) | **Aceita**, no laboratório | Ver contrato §4.5 de [TARGET_ARCHITECTURE.md](TARGET_ARCHITECTURE.md) |
| D-05 (3 estados, sem %) | **Aceita**, ampliada em D-21 | — |
| D-06 (heatmap/XAI) | **Obsoleta** | O laboratório explica pela comparação entre transformações, sem mapa |
| D-07 (frontend em JS) | **Aceita** | — |
| D-08 (recorte no navegador) | **Aceita**, reaproveitada pelo laboratório | O lab usa `cropFace` + MediaPipe do frontend |
| D-09 (um backend com routers live/media/context) | **Substituída** por D-18 | Só o laboratório usa backend |
| D-10 (arquivar tabular e ViT) | **Aceita** | — |
| D-11 (pergunta oficial como P1) | **Substituída** por D-17 | A pergunta virou o centro do produto |
| D-12 (piscada fora da decisão) | **Obsoleta** | O monitor ao vivo saiu da jornada |
| D-13, D-14, D-15, D-16 | **Aceitas** | Valem para o laboratório |
| H-02 (repositório público) | **Resolvida** | Repositório privado: a API do GitHub devolve 404 sem autenticação (conferido em 20/11) |
| H-06 (peça central da demo) | **Substituída** por D-17 | — |

### Novas decisões

| ID | Decisão | Status | Contexto e justificativa | Consequência |
|---|---|---|---|---|
| D-17 | **Produto = Veraz Jovem.** Jornada: Trilha no laboratório da escola → Missão Família → "Posso enviar meus dados?" → Selo Guardião → mentoria segura em grupo + oportunidades curadas | **Aceita (equipe)** | Responde às duas frases do desafio; ver análise | Telas 1–4 de [TARGET_ARCHITECTURE.md](TARGET_ARCHITECTURE.md) |
| D-18 | **Arquitetura híbrida com núcleo no navegador** (comparação abaixo) | **Aceita (líder técnico)** | Maior nota ponderada; nenhum ponto da jornada depende de servidor no palco | Motores em JS puro com Vitest; FastAPI só para o laboratório |
| D-19 | O detector do Brenno entra como **laboratório didático de IA** dentro da Trilha, com EfficientNet-B0 V2 **fp32** (SHA-256 `ab5dede2…d48d3a`); o int8 não é usado | **Aceita (equipe)** | Ensina IA e senso crítico sem prometer detecção | Contrato §4.5; gate de rosto/qualidade antes do score |
| D-20 | O laboratório **não usa câmera nem aceita upload**: só amostras autorizadas de integrantes adultos, com transformações didáticas (compressão, desfoque, rosto pequeno) aplicadas no navegador | **Aceita (líder técnico)** | Res. CNE/CP 1/2026, art. 41 (vedada vigilância biométrica contínua e inferência de emoções); nenhum dado biométrico de aluno; regulamento 1.3.2 | Sem rotas de upload; `README_CONSENT.md` obrigatório |
| D-21 | Linguagem de resultado: laboratório = `INDICIOS` / `SEM_INDICIOS_SUFICIENTES` / `INCONCLUSIVO`; antigolpe = `ALTO` / `ATENCAO` / `SEM_SINAIS_FORTES`. **Nunca** "real", "100%", "seguro", "autêntico" | **Aceita (equipe)** | Regras éticas da equipe; glossário da Res. CNE/CP 1/2026 (item 34: detectores têm falsos positivos e negativos) | Revisão de textos antes do freeze |
| D-22 | **Regras como dados**: o motor antigolpe lê `regras.json`; cada resultado cita os sinais e o trecho que os ativou | **Aceita (líder técnico)** | Explicabilidade e testabilidade; permite reaproveitar as regras num bot de WhatsApp depois | Casos de teste em `casos_teste.json` |
| D-23 | **Nenhum dado pessoal guardado.** Sem nome, CPF, telefone, foto ou localização; progresso local só com ids de etapas e pseudônimo gerado; a mensagem colada não sai do aparelho | **Aceita (equipe)** | ECA Digital; LGPD art. 14; regra ética "nenhum dado de menor guardado" | Nada de backend para a jornada |
| D-24 | Mentoria segura = **só em grupo, professor visível, sem mensagem privada por arquitetura**, filtro de telefone/CPF/e-mail/@/chave Pix/link/convite privado, botão de denúncia. Mentores e salas da demo são **fictícios e rotulados "exemplo"** | **Aceita (equipe)** | TIC Kids Online 2025: 20% de 11–17 anos receberam mensagem de cunho sexual; art. 59-A do ECA; não insinuar parceria inexistente | Contrato §4.2 |
| D-25 | **C2PA e upload de mídia vão para o roadmap**; o monitor ao vivo fica no repositório como legado, não roteado e fora do pitch | **Aceita (equipe)** | Fora da pergunta do desafio; C2PA some em mídia recomprimida | Rotas antigas não entram na demo |
| D-26 | **Números só de [FONTES_VERIFICADAS.md](FONTES_VERIFICADAS.md)**; valores ⚠️ só com a redação corrigida; ❌ nunca | **Aceita (líder técnico)** | Banca de governo; a pesquisa do Gemini tinha valores errados | Revisão cruzada dos slides |
| D-27 | Oportunidades: **só programas públicos/gratuitos verificados** (PIT, Piauí Oportunidades, IMPA Tech, Hackers do Bem, ONIA), com link de origem e data de verificação; nada de "vagas" de empresas privadas | **Aceita (líder técnico)** | Somar ao que o estado já tem, sem competir | `oportunidades.json` |
| D-28 | Frontend ganha **Vitest** como única dependência nova de desenvolvimento | **Aceita (líder técnico)** | Motores precisam de testes rápidos e sem DOM | Dono do `package.json`: Eu |

### D-18 — Comparação das arquiteturas

Opções: **(a)** app 100% no navegador, com o detector via `onnxruntime-web`; **(b)** React/Vite + FastAPI, reaproveitando o backend atual para tudo (antigolpe, mentoria e lab em Python); **(c)** híbrido: jornada e motores no navegador, laboratório no FastAPI local.

Notas de 1 (pior) a 5 (melhor). Pesos refletem o que mais pesa na banca e no palco.

| Critério | Peso | (a) Só navegador | (b) React + FastAPI | (c) Híbrido |
|---|---|---|---|---|
| Funciona offline na demo | 3 | 5 — um bundle estático | 3 — dois processos; tudo cai se o backend cair | 5 — jornada sem servidor; só o lab usa `127.0.0.1` |
| Qualidade e explicabilidade do motor antigolpe | 3 | 4 — JS puro, regras em JSON | 4 — Python + pytest, mesma lógica | 4 — idem (a) |
| Reaproveitamento do código do Brenno | 2 | 2 — pré-processamento, gate e decisão reescritos em JS; risco de divergir do treino | 5 | 5 — backend, `imaging.py`, `cropFace` e testes aproveitados |
| Testabilidade | 2 | 4 — Vitest | 5 — pytest maduro | 4 — Vitest + pytest (duas suítes, cada uma com um dono) |
| Risco no palco | 3 | 4 — sem servidor, mas o onnxruntime-web (WASM, 16 MB) nunca foi testado aqui | 2 — qualquer falha do backend derruba a jornada inteira | 5 — falha do backend afeta só o lab, que tem plano B rotulado |
| Privacidade como argumento ("nada sai do aparelho") | 2 | 5 | 2 — mensagens iriam a um servidor | 5 |
| Evolução pós-evento | 1 | 4 — PWA pronto; lab já no navegador | 3 — servidor para cada escola | 4 — lab migra para `onnxruntime-web` (P2); regras reaproveitáveis no bot |
| Paralelismo entre 3 pessoas sem conflito | 2 | 3 — todos no mesmo frontend | 3 — todos no backend + frontend | 5 — Brenno no backend; Cadu e Eu em pastas separadas do frontend |
| **Total ponderado (máx. 90)** | | **71** | **60** | **84** |

Decisão: **(c)**. A opção (a) fica como evolução (P2) quando houver tempo para validar que o `onnxruntime-web` reproduz o Python nas amostras. A (b) foi descartada porque coloca toda a jornada atrás de um servidor e enfraquece o argumento de privacidade para menores.
