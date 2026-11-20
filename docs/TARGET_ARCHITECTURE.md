# Arquitetura Alvo — Veraz Jovem (protótipo do Ideathon)

> **Reescrita em 20/11/2026 (noite)** para o Veraz Jovem. Substitui a arquitetura do "Escudo Veraz" (monitor ao vivo + C2PA + upload), que está preservada no [Anexo A](#anexo-a--arquitetura-anterior-escudo-veraz-1920112026-obsoleta).
> Decisão e comparação das opções: [DECISIONS.md, D-18](DECISIONS.md). Números citados nas telas: só de [FONTES_VERIFICADAS.md](FONTES_VERIFICADAS.md).

## 1. Decisão em uma frase

**Híbrido com núcleo no navegador:** as 4 telas da jornada e os dois motores de regras (antigolpe e filtro da mentoria) rodam **100% no navegador**, sem servidor e sem enviar nada para fora do aparelho; o **laboratório didático de IA** (detector do Brenno) roda num **FastAPI local** (`127.0.0.1`) que reaproveita o backend atual. Se o backend cair, só o laboratório mostra "laboratório indisponível"; o resto da demo continua.

## 2. Visão geral

```
┌──────────────────────── Navegador (React 19 + Vite, JS, PWA offline) ────────────────────────┐
│                                                                                               │
│  App (shell, rotas por hash, progresso local)                                    [Eu]        │
│   ├─ #/trilha    Tela 1  Trilha no laboratório da escola                                     │
│   │               ├─ Microlição "como uma IA aprende"                             [Eu]        │
│   │               ├─ <LabDetector/>  laboratório de IA (deepfake)  ──HTTP──┐      [Brenno]    │
│   │               └─ <QuizPrebunking/> golpes do Piauí                     │      [Cadu]      │
│   ├─ #/missao    Tela 2  Missão Família (Palavra-Segredo, 2FA, BC Protege+, BO Fácil) [Cadu]│
│   ├─ #/checar    Tela 3  "Posso enviar meus dados?" ── engine/antigolpe     │      [Cadu]      │
│   └─ #/guardiao  Tela 4  Selo Guardião → Sala de mentoria ── engine/mentoria│      [Eu]        │
│                          → Oportunidades curadas                            │                  │
│                                                                             │                  │
│  engine/antigolpe  (JS puro, sem DOM, regras em JSON, testes Vitest)        │      [Cadu]      │
│  engine/mentoria   (JS puro, sem DOM, testes Vitest)                        │      [Eu]        │
│  data/*.json       (regras, casos de teste, canais, quiz, oportunidades)    │                  │
└─────────────────────────────────────────────────────────────────────────────┼──────────────────┘
                                                                              │ 127.0.0.1:8000
┌───────────────────────── Backend FastAPI local (opcional) ──────────────────▼──────────────────┐
│  routers/lab.py   GET /api/v1/health · GET /api/v1/lab/amostras · POST /api/v1/lab/analisar   │
│  lab/session.py   estado por requisição (nada global)                                        │
│  lab/gate.py      gate de rosto e qualidade (reaproveita analyzers/imaging.py)               │
│  lab/decision.py  3 estados + mensagem pedagógica                                            │
│  analyzers/custom_onnx_detector.py  EfficientNet-B0 V2 fp32 (hash verificado)    [Brenno]    │
│  WS /ws e rotas antigas: legado do monitor ao vivo, fora da jornada (não usar na demo)       │
└───────────────────────────────────────────────────────────────────────────────────────────────┘
```

## 3. Módulos e responsabilidades

| Módulo | O que faz | Não faz | Dono |
|---|---|---|---|
| `app/` (shell) | Rotas `#/trilha`, `#/missao`, `#/checar`, `#/guardiao`; barra de progresso da jornada; tema; registro do service worker; faixa "Protótipo — dados fictícios" | Guardar nome, CPF, telefone, foto | Eu |
| `engine/antigolpe` | Recebe o texto colado e devolve padrão de golpe, sinais com trecho, pedidos de dados, resposta "Posso enviar?" e ações | Dizer "é golpe" ou "é seguro"; chamar rede; guardar a mensagem | Cadu |
| `features/golpes` | Tela 3 (checador) e `<QuizPrebunking/>` | — | Cadu |
| `features/missao` | Tela 2: gerador de Palavra-Segredo (local, `crypto.getRandomValues`), checklist 2FA / BC Protege+ / BO Fácil / MED | Enviar a palavra para qualquer lugar | Cadu |
| `features/lab` + `backend/**` | Laboratório didático: escolhe amostra autorizada, aplica transformação (original/compressão/desfoque/rosto pequeno), extrai quadros com MediaPipe, envia ao backend, mostra 3 estados + "por que a IA pode errar" | Câmera ao vivo; upload de mídia de terceiros; rosto de alunos | Brenno |
| `engine/mentoria` | Filtro de dados pessoais na sala (telefone, CPF, e-mail, @, chave Pix, link não homologado, endereço, convite para conversa privada) | Mensagem privada (não existe na arquitetura) | Eu |
| `features/guardiao` | Selo Guardião (JSON no formato Open Badges 3.0, não assinado), sala de mentoria em grupo com mentores **fictícios rotulados "exemplo"**, botão de denúncia, lista de oportunidades com link e data de verificação | Inventar parceria; perfis reais de mentores | Eu |

## 4. Contratos congelados (v1, 20/11/2026)

Mudança de contrato só com aviso no grupo e aceite dos outros dois. Campos novos podem ser **acrescentados**; nenhum campo existente muda de nome ou de tipo.

### 4.1 Motor antigolpe (`frontend/src/engine/antigolpe/index.js`)

```js
export function analisarMensagem(texto, contexto = {}) // → ResultadoAntigolpe (síncrono, puro)
export const VERSAO_REGRAS // ex.: "2026-11-21.1"
// contexto (opcional): { canal: "whatsapp"|"sms"|"email"|"rede_social"|"outro", remetente_novo: boolean }
```

```json
{
  "versao_regras": "2026-11-21.1",
  "nivel": "ALTO",
  "rotulo": "Sinais fortes de golpe",
  "padroes": [
    { "id": "familiar_em_apuros", "nome": "Familiar em Apuros", "forca": "forte",
      "sinais": ["numero_novo", "pedido_pix", "urgencia"] }
  ],
  "sinais": [
    { "id": "pedido_pix", "rotulo": "Pede Pix ou depósito", "trecho": "faz um pix pra mim", "peso": 3 }
  ],
  "pedidos_de_dados": [
    { "tipo": "selfie", "trecho": "manda uma selfie segurando o RG" }
  ],
  "posso_enviar": {
    "resposta": "NAO",
    "motivo": "A mensagem pede selfie com documento antes de qualquer seleção formal."
  },
  "explicacao": "Mensagem de número novo, com pressa e pedido de Pix: é o padrão do golpe mais registrado no Piauí em 2025.",
  "acoes": [
    { "id": "confirmar_outro_canal", "texto": "Ligue para o número antigo da pessoa ou pergunte a Palavra-Segredo." }
  ],
  "canais": ["bo_facil", "procon_mppi"],
  "aviso": "Triagem educativa: não prova que é golpe nem garante que é seguro."
}
```

- `nivel`: `"ALTO" | "ATENCAO" | "SEM_SINAIS_FORTES"`. **Não existe nível "SEGURO".** O rótulo de `SEM_SINAIS_FORTES` é "Não achei sinais fortes — isso não garante que é seguro".
- `posso_enviar.resposta`: `"NAO" | "SO_DEPOIS_DE_CONFIRMAR" | "NAO_HA_PEDIDO_DE_DADOS"`.
- `pedidos_de_dados[].tipo`: `"cpf" | "rg" | "selfie" | "senha" | "codigo_verificacao" | "dados_bancarios" | "cartao" | "pagamento_taxa" | "endereco"`.
- `canais[]` são ids de `data/golpes/canais.json`.
- Padrões obrigatórios (P0): `familiar_em_apuros`, `falsa_central`, `falso_advogado`, `falso_vendedor`, `emprego_dos_sonhos`, `golpe_da_tarefa`. A ordem e o texto de contexto vêm de [FONTES_VERIFICADAS.md §1](FONTES_VERIFICADAS.md).

**Regras como dados** (`frontend/src/data/golpes/regras.json`):

```json
{
  "versao": "2026-11-21.1",
  "sinais": [
    { "id": "pedido_pix", "rotulo": "Pede Pix ou depósito", "peso": 3,
      "padroes_regex": ["\\bpix\\b", "\\bdeposit(a|o)\\b", "transfer[eê]ncia"] }
  ],
  "golpes": [
    { "id": "familiar_em_apuros", "nome": "Familiar em Apuros",
      "requer_todos": ["pedido_dinheiro"], "requer_algum": ["numero_novo", "parentesco"],
      "reforca": ["urgencia", "segredo"],
      "explicacao": "...", "acoes": ["confirmar_outro_canal", "palavra_segredo"], "canais": ["bo_facil"] }
  ]
}
```

**Casos de teste** (`frontend/src/data/golpes/casos_teste.json`): `[{ "id", "texto", "esperado": { "nivel", "padrao"?, "posso_enviar"? } }]`, com **≥ 5 positivos e ≥ 5 negativos por golpe** (negativos = mensagens legítimas parecidas, ex.: mãe pedindo pão, banco avisando sem pedir senha, vaga real do Piauí Oportunidades).

### 4.2 Filtro da sala de mentoria (`frontend/src/engine/mentoria/index.js`)

```js
export function filtrarMensagem(texto, { papel }) // papel: "aluno"|"mentor"|"professor" → ResultadoFiltro
```

```json
{
  "permitido": false,
  "bloqueios": [
    { "tipo": "telefone", "trecho_mascarado": "(86) 9••••-••12" }
  ],
  "texto_exibido": null,
  "motivo_para_usuario": "Por segurança, a sala não aceita telefone. Combine tudo aqui, com o professor junto."
}
```

- `tipo`: `"telefone" | "cpf" | "email" | "arroba" | "chave_pix" | "link_nao_homologado" | "endereco" | "convite_privado"`.
- `convite_privado` cobre "me chama no zap/direct/privado", "te passo meu número" etc.
- Links permitidos: lista em `data/mentoria.json → dominios_homologados` (ex.: `pi.gov.br`, `piauioportunidades.pi.gov.br`, `oniabrasil.com.br`, `impatech.edu.br`).
- Mensagem de mentor é filtrada igual à do aluno. Nada é enviado à rede; a sala da demo vive em memória.

**Modelo da sala** (só em memória):

```json
{ "sala": { "id": "python-iniciante", "tema": "Primeiros passos em Python", "instituicao_ancora": "Exemplo: instituição parceira",
            "professor_visivel": true, "mensagens_privadas": false },
  "mensagem": { "id": "m1", "autor": { "pseudonimo": "Guardião Carnaúba 27", "papel": "aluno" },
                "texto": "...", "status": "publicada" } }
```

### 4.3 Selo Guardião (`features/guardiao/selo.js`)

JSON **no formato** Open Badges 3.0 (`@context` OB 3.0, `type: ["VerifiableCredential","OpenBadgeCredential"]`), **sem assinatura** no protótipo e rotulado assim na tela. Sujeito = pseudônimo gerado + município escolhido de uma lista; sem nome, CPF, foto, telefone ou e-mail. Conquistas = ids das etapas concluídas (`trilha`, `missao_familia`, `checador`).

### 4.4 Oportunidades (`frontend/src/data/oportunidades.json`)

```json
[{ "id": "impa_tech", "nome": "IMPA Tech Nordeste", "orgao": "IMPA / Governo do Piauí",
   "tipo": "graduacao", "publico": "Concluintes do EM (olimpíadas ou Enem)", "custo": "gratuito",
   "prazo": "Inscrições até 23/12", "link": "https://impatech.edu.br/",
   "fonte": "https://www.pi.gov.br/impa-tech-abre-inscricoes-...", "verificado_em": "2026-11-20" }]
```

Só entram itens marcados ✅ ou ⚠️ (com a redação corrigida) em [FONTES_VERIFICADAS.md §4](FONTES_VERIFICADAS.md).

### 4.5 Laboratório de IA (backend, `http://127.0.0.1:8000`)

`GET /api/v1/health`

```json
{ "status": "ok",
  "modelo": { "id": "effb0-v2-fp32", "disponivel": true, "sha256": "ab5dede2c8862108da88c4eb9c8de5ed54bfb1cfa80da8283567c849abd48d3a", "sha256_ok": true },
  "offline": true }
```

`GET /api/v1/lab/amostras`

```json
[{ "id": "brenno_real_01", "titulo": "Vídeo real (Brenno, autorizado)", "origem": "real",
   "arquivo": "/lab-media/brenno_real_01.mp4", "consentimento": "README_CONSENT.md#brenno_real_01" }]
```

`POST /api/v1/lab/analisar`

```json
{ "amostra_id": "brenno_real_01",
  "transformacao": "original",
  "quadros": [ { "imagem_jpeg_b64": "...", "rosto_detectado": true, "lado_rosto_px": 182 } ] }
```

- `transformacao`: `"original" | "compressao_forte" | "desfoque" | "rosto_pequeno"` (aplicada **no navegador**, antes do recorte; o backend só registra).
- Limites: 1 a 16 quadros; cada JPEG ≤ 200 kB; senão `422`. `amostra_id` desconhecido → `404`. Nenhum quadro é gravado em disco.

Resposta:

```json
{ "estado": "INCONCLUSIVO",
  "motivo": "baixa_qualidade",
  "titulo": "Inconclusivo",
  "mensagem_pedagogica": "Depois da compressão, a imagem perdeu os detalhes que a IA usa. Ela não tem como saber, e o certo é dizer isso.",
  "o_que_fazer": ["Confirme por outro canal.", "Use a Palavra-Segredo da família."],
  "quadros": { "recebidos": 8, "aprovados_no_gate": 2 },
  "detalhes_tecnicos": { "modelo_id": "effb0-v2-fp32", "sha256_curto": "ab5dede2", "score_medio": null,
                          "dispersao": null, "limiares": { "baixo": 0.30, "alto": 0.80 }, "calibrado": false,
                          "latencia_ms": 41 },
  "aviso": "Laboratório didático. Nenhuma IA prova que um vídeo é real ou falso." }
```

- `estado`: `"INDICIOS" | "SEM_INDICIOS_SUFICIENTES" | "INCONCLUSIVO"`. **Nunca** "real", "autêntico", "seguro" ou porcentagem na área principal.
- `motivo` (obrigatório quando `INCONCLUSIVO`): `"modelo_indisponivel" | "sem_rosto" | "rosto_pequeno" | "baixa_qualidade" | "faixa_de_incerteza" | "quadros_discordantes" | "erro_inferencia"`.
- Limiares iniciais (0,30/0,80) são **provisórios**; o Brenno os ajusta com as amostras autorizadas e registra o N no model card. `calibrado` só vira `true` com `calibration.json`.
- Sem modelo ou hash errado → `INCONCLUSIVO / modelo_indisponivel`, sempre.

## 5. Estrutura de pastas (alvo)

```
escudo-ao-vivo/
├─ frontend/
│  ├─ public/
│  │  ├─ manifest.webmanifest, sw.js, icons/                      [Eu]
│  │  └─ mediapipe/  (baixado no postinstall; NÃO versionado; pré-instalar)  [Brenno]
│  ├─ src/
│  │  ├─ main.jsx, App.jsx                                        [Eu]
│  │  ├─ app/          Shell, rotas, progresso, tema, Aviso de protótipo      [Eu]
│  │  ├─ features/
│  │  │  ├─ trilha/    TrilhaScreen.jsx (container + microlição)  [Eu]
│  │  │  ├─ lab/       LabDetector.jsx, extrairQuadros.js, labApi.js           [Brenno]
│  │  │  ├─ golpes/    ChecadorScreen.jsx, QuizPrebunking.jsx     [Cadu]
│  │  │  ├─ missao/    MissaoScreen.jsx, palavraSegredo.js        [Cadu]
│  │  │  └─ guardiao/  GuardiaoScreen.jsx, SalaMentoria.jsx, Oportunidades.jsx, selo.js  [Eu]
│  │  ├─ engine/
│  │  │  ├─ antigolpe/ index.js, normalizar.js, *.test.js         [Cadu]
│  │  │  └─ mentoria/  index.js, detectores.js, *.test.js         [Eu]
│  │  ├─ data/
│  │  │  ├─ golpes/    regras.json, casos_teste.json, canais.json, quiz.json   [Cadu]
│  │  │  ├─ trilha/    microlicao.json                            [Eu]
│  │  │  ├─ mentoria.json, oportunidades.json                     [Eu]
│  │  ├─ lib/          blink.js, frame.js (cropFace), …  (existente)          [Brenno]
│  │  ├─ hooks/        useFaceMesh.js (existente; usado pelo lab)              [Brenno]
│  │  └─ legacy/       LiveMonitorApp.jsx + componentes do monitor ao vivo (não roteado) [Eu move]
│  └─ package.json  (+ vitest)                                    [Eu]
├─ backend/
│  ├─ main.py  (inclui routers/lab.py; legado mantido)            [Brenno]
│  ├─ routers/lab.py · lab/{session,gate,decision,textos}.py      [Brenno]
│  ├─ analyzers/** (existente)                                    [Brenno]
│  ├─ models/MODEL_CARD.md, calibration.json (sem .onnx)          [Brenno]
│  └─ tests/test_lab_*.py                                         [Brenno]
├─ demo_assets_authorized/   (NÃO versionado, exceto README_CONSENT.md)        [Brenno]
├─ scripts/start_demo.ps1, start_demo.sh                          [Brenno]
├─ pitch/  (deck PDF, roteiro)                                    [Eu]
└─ docs/                                                          [Eu]
```

O `.gitignore` já ignora `*.onnx`. Acrescentar `demo_assets_authorized/*` com exceção para `README_CONSENT.md` (dono: Brenno).

## 6. Como roda na demo

| Peça | Comando | Precisa de internet? |
|---|---|---|
| Frontend | `cd frontend && npm run build && npm run preview` (ou `npm run dev`) | Não, se `npm ci` e o `postinstall` do MediaPipe rodaram antes |
| Backend do lab | `cd backend && uvicorn main:app --host 127.0.0.1 --port 8000` com `VERAZ_MODEL_PATH` apontando para o `.onnx` | Não |
| Tudo | `scripts/start_demo.ps1` | Não |

Teste obrigatório antes do freeze: notebook em **modo avião**, abrir as 4 telas e o laboratório.

## 7. Degradação graciosa

| Falha | Comportamento |
|---|---|
| Backend fora do ar | `<LabDetector/>` mostra "Laboratório indisponível agora" + explicação dos 3 estados com **capturas rotuladas "resultado gravado em 21/11"**. Telas 1–4 seguem funcionando |
| `.onnx` ausente ou hash diferente | `/health` com `disponivel:false`; laboratório devolve `INCONCLUSIVO / modelo_indisponivel` |
| MediaPipe não carregou | Lab envia quadros com `rosto_detectado:false` → `INCONCLUSIVO / sem_rosto`, e a tela explica |
| Exceção no motor antigolpe | A tela mostra "Não consegui analisar. Na dúvida, não envie dados e confirme por outro canal." |
| Sem internet | Tudo funciona; os links das oportunidades abrem só com rede (a tela avisa) |

## 8. Privacidade e ética por construção

- Nenhuma tela pede nome, CPF, RG, telefone, e-mail, foto ou localização. O progresso fica em `localStorage` só com ids de etapas e o pseudônimo gerado.
- A mensagem colada no checador nunca sai do aparelho e não é guardada.
- O laboratório **não usa câmera e não aceita upload**: só amostras autorizadas de integrantes adultos, listadas no `README_CONSENT.md`. Isso mantém o produto fora das vedações do art. 41 da Resolução CNE/CP nº 1/2026 (vigilância biométrica contínua, inferência de emoções) e evita dado biométrico de menores.
- Sem anúncios e sem perfilamento (ECA Digital, arts. 22 e 26; CNE/CP 1/2026, art. 24).
- Sala de mentoria: só em grupo, professor visível, sem mensagem privada por arquitetura, filtro de dados pessoais, botão de denúncia.
- Mentores, salas e mensagens da demo são **fictícios e rotulados "exemplo"**; nenhuma pessoa ou instituição real aparece como parceira.

## 9. Evolução pós-evento (não é P0)

1. Laboratório no próprio navegador com `onnxruntime-web` (sem servidor no laboratório da escola).
2. Motor antigolpe exposto também como bot de WhatsApp opt-in, reaproveitando `regras.json`.
3. Selo assinado (Open Badges 3.0 / W3C VC 2.0) por emissor institucional.
4. Orientador vocacional com LLM soberano (SoberanIA) sob mediação docente.
5. C2PA como conteúdo da trilha (proveniência), não como verificação automática.

---

## Anexo A — arquitetura anterior (Escudo Veraz, 19–20/11/2026), obsoleta

Mantida como histórico. **Não implementar.** Motivo: ver [DECISIONS.md, seção de 20/11 (noite)](DECISIONS.md).
Texto integral: `git show 7449506:docs/TARGET_ARCHITECTURE.md` (introduzido em `69e5cd6`).

Resumo do que era e do que aconteceu com cada parte:

| Parte da arquitetura anterior | Destino no Veraz Jovem |
|---|---|
| `/ao-vivo`: monitor de videochamada (WS `/ws`, `getDisplayMedia`, fusão 85/15) | **Fora da jornada.** O código fica no repositório como legado e não é roteado nem demonstrado |
| `/verificar`: upload de arquivo + C2PA + triagem visual + antigolpe (`POST /analyze/media`) | Upload e C2PA saem (C2PA vira conteúdo da trilha e roadmap). O antigolpe vira o motor no navegador (§4.1) |
| `POST /api/v1/analyze/context` (antigolpe em Python) | Substituído por `engine/antigolpe` em JS, com as mesmas ideias: regras como dados, saída explicável, nunca "é golpe" |
| `DetectorAdapter` / `DecisionGate` em 3 estados | **Mantido** dentro do backend do laboratório (§4.5), com nomes em português na resposta |
| `/escola` (prebunking, Palavra-Segredo, Guardiões de IA) | Vira o centro do produto: Telas 1, 2 e 4 |
| Upload seguro (magic bytes, tmp 0700, `finally` delete) | Desnecessário: o laboratório não aceita upload |

