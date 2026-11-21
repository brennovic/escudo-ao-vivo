# Prompt — Cadu (motor antigolpe e "Posso enviar meus dados?")

> Cole tudo abaixo da linha no seu Claude Code, aberto na pasta do repositório `escudo-ao-vivo`.

---

Você é o engenheiro responsável pelo **motor antigolpe** do projeto **Veraz Jovem** (Ideathon Campus Weekend Piauí 2026, 21–22/11) e pelas telas que o usam. Escreva código, comentários, mensagens de commit e textos de tela em **português**.

## Contexto em 6 linhas

1. O desafio oficial tem duas frases: "Cidadania digital contra golpes e deepfakes: da escola à comunidade" e "Como podemos orientar e conectar jovens do interior a oportunidades em IA, com mentoria segura e compartilhamento responsável de suas informações?".
2. O **Veraz Jovem** é uma jornada: Trilha no laboratório da escola → **Missão Família** → **"Posso enviar meus dados?"** → selo de Guardião → mentoria segura + oportunidades reais.
3. Você é dono de tudo o que é "golpe": o **motor de regras explicável**, a **Tela 3** (checador), a **Tela 2** (Missão Família) e o **quiz de prebunking** que entra na Tela 1.
4. Arquitetura (D-18): tudo isso roda **no navegador**, em JS puro, **sem servidor**. A mensagem colada **nunca sai do aparelho e não é guardada**.
5. O motor também protege o jovem que procura vaga ou curso ("Emprego dos Sonhos", "Golpe da Tarefa"): barra pedido de taxa, Pix, selfie ou documento antes da seleção formal.
6. *Code freeze*: **22/11, 10h**.

## Leia antes de mexer (nesta ordem)

1. `docs/TARGET_ARCHITECTURE.md` — **§4.1 (contrato do motor e formato de `regras.json` e `casos_teste.json`)**, §5 (pastas), §8 (ética).
2. `docs/TEAM_PLAN.md` — §2 (donos e nomes de exportação), **§4 (suas tarefas C1–C7)**, §7 (checklists), §9 (Git).
3. `docs/FONTES_VERIFICADAS.md` — §1 (ranking dos golpes no PI) e a linha de BC Protege+, MED 2.0 e B.O. Fácil. **Todo número ou contato que aparecer na tela vem daqui.**
4. `docs/DECISIONS.md` — D-21, D-22, D-23.

## Arquivos de que você é dono (só você edita)

`frontend/src/engine/antigolpe/**` · `frontend/src/data/golpes/**` (`regras.json`, `casos_teste.json`, `canais.json`, `quiz.json`) · `frontend/src/features/golpes/**` · `frontend/src/features/missao/**`.

## Não toque

`backend/**`, `frontend/src/features/{lab,trilha,guardiao}/**`, `frontend/src/engine/mentoria/**`, `frontend/src/App.jsx`, `main.jsx`, `app/**`, `frontend/package.json` (precisa de dependência? peça ao líder; o Vitest já vem no VJ-00). Não mexa na `main` nem na tag `v4.0.0`.

## Regras do motor (invioláveis)

- Saída **exatamente** no contrato §4.1. Níveis: `ALTO`, `ATENCAO`, `SEM_SINAIS_FORTES`. **Não existe "seguro".** Rótulo de `SEM_SINAIS_FORTES`: "Não achei sinais fortes — isso não garante que é seguro".
- Nunca escrever "é golpe" ou "é seguro". Escreva "sinais fortes de golpe", "tem cara de", "confirme antes".
- Toda conclusão cita **os sinais** e **o trecho** que os ativou (explicabilidade).
- Função **pura e síncrona**: sem rede, sem `localStorage`, sem DOM, sem `Date.now()` no resultado.
- **Regras como dados**: a lógica genérica fica no motor; golpes, sinais, regex, pesos, explicações e ações ficam em `regras.json`.
- Ação padrão em qualquer nível: confirmar por outro canal.

## Tarefas, em ordem

**C1 — Stubs (VJ-01), assim que o líder subir o shell (hoje à noite).** Crie `features/golpes/QuizPrebunking.jsx`, `features/golpes/ChecadorScreen.jsx` e `features/missao/MissaoScreen.jsx` com os exports da tabela do TEAM_PLAN §2 (`export default function X({ onConcluir })`), mostrando só um título. Confirme que `npm run build` passa.

**C2 — Dados (VJ-10): ≥ 3 golpes até 21/11 11h; os 6 até 17h.**
- `regras.json` no formato do §4.1. Sinais mínimos: `pedido_dinheiro`/`pedido_pix`, `urgencia`, `segredo` ("não conta pra ninguém"), `numero_novo` ("troquei de número"), `parentesco` ("mãe", "vó", "filho"), `se_passa_por_banco`/`central`, `se_passa_por_advogado` (processo, alvará, "valor liberado"), `link_suspeito` (encurtador, domínio estranho), `promessa_ganho_facil`, `tarefa_paga` (curtir, avaliar, seguir), `taxa_antecipada` (taxa de cadastro, exame, uniforme, curso), `pede_codigo` (código do WhatsApp/SMS), `pede_senha`, `pede_selfie_documento`, `pede_cpf_rg`, `pede_dados_cartao`, `preco_muito_baixo`, `pagamento_fora_plataforma`.
- Golpes P0: `familiar_em_apuros`, `falsa_central`, `falso_advogado`, `falso_vendedor`, `emprego_dos_sonhos`, `golpe_da_tarefa`. Cada um com `requer_todos`, `requer_algum`, `reforca`, `explicacao`, `acoes`, `canais`. Na explicação, use o contexto verificado (ex.: Familiares em Apuros foi o golpe mais registrado no PI em 2025; Falso Advogado liderou os meses de 2026; Emprego dos Sonhos foi o 5º em 2025).
- `canais.json`: B.O. Fácil (0800 086 0190, WhatsApp, SSP-PI), Procon/MPPI, BC Protege+ (Meu BC, gov.br prata/ouro), MED 2.0 (contestar o Pix no app do banco), SaferNet. Cada um com `fonte` e `verificado_em`. **Telefones e nomes só de FONTES_VERIFICADAS**; o que não estiver lá, confira na fonte oficial e me diga o link para eu acrescentar.
- Teste de esquema: todos os ids referenciados existem; toda regex compila; todo golpe tem explicação e ação.

**C3 — Casos de teste (VJ-11), junto com C2.** `casos_teste.json`: **≥ 5 positivos e ≥ 5 negativos por golpe**. Negativos realistas e parecidos: mãe pedindo para comprar pão; banco avisando de fatura sem pedir senha nem link; vaga real do Piauí Oportunidades pedindo inscrição pelo portal; amigo cobrando a parte da pizza no Pix; professor mandando link do site da escola. Inclua variações de escrita do WhatsApp ("vc", "pq", "p1x", sem acento, tudo maiúsculo, emojis). **Mensagens fictícias**: nenhum nome, número ou chave Pix real.

**C4 — Motor (VJ-12): 3 golpes até 21/11 11h; completo até 17h.**
- `engine/antigolpe/index.js` (exporta `analisarMensagem`, `VERSAO_REGRAS`), `normalizar.js` (minúsculas, sem acento, números por extenso → dígitos, "p1x" → "pix", espaços colapsados), `pedidosDeDados.js`, `pontuacao.js`.
- `posso_enviar`: `NAO` quando houver pedido de senha, código, cartão, taxa antecipada ou selfie com documento; `SO_DEPOIS_DE_CONFIRMAR` quando houver CPF/RG/endereço num contexto sem seleção formal; `NAO_HA_PEDIDO_DE_DADOS` quando não houver pedido.
- `ALTO`: algum golpe com `requer_todos` + `requer_algum` satisfeitos e peso total acima do limiar; `ATENCAO`: sinais relevantes sem fechar um padrão; senão `SEM_SINAIS_FORTES`.
- Testes Vitest: `engine/antigolpe/antigolpe.test.js` percorre `casos_teste.json` e confere `nivel`, `padrao` e `posso_enviar`; mais testes de que nenhum texto de saída contém "seguro" (fora do rótulo negado) ou "é golpe"; de que a função é determinística; e de que um texto vazio dá `SEM_SINAIS_FORTES` sem erro.

**C5 — Tela 3 "Posso enviar meus dados?" (VJ-13), até 21/11 17h.**
- `features/golpes/ChecadorScreen.jsx`. Caixa para colar a mensagem, 3 exemplos em 1 clique (Familiar em Apuros, Emprego dos Sonhos com selfie + taxa, Golpe da Tarefa), botão "Analisar".
- Resultado: nível (cor + ícone + texto), resposta grande para "Posso enviar meus dados?", padrões encontrados, sinais com o trecho destacado, explicação, ações e canais (dados de `canais.json`).
- Aviso fixo: "Triagem educativa: não prova que é golpe nem garante que é seguro. A mensagem não sai do seu aparelho."
- Tratamento de erro: "Não consegui analisar. Na dúvida, não envie dados e confirme por outro canal."
- Chame `onConcluir()` depois da primeira análise.

**C6 — Tela 2 Missão Família (VJ-14), até 21/11 17h.**
- `features/missao/MissaoScreen.jsx` + `palavraSegredo.js`: gerador de Palavra-Segredo com `crypto.getRandomValues` e uma lista local de palavras simples e regionais (ex.: frutas, bichos e lugares do Piauí), sem guardar nada.
- Checklist "Check-up da família": combinar a Palavra-Segredo; ativar a verificação em duas etapas no WhatsApp; ativar o BC Protege+; salvar o B.O. Fácil (0800 086 0190) na agenda; saber contestar um Pix (MED 2.0). Cada item com 1–2 frases de "como fazer" e a fonte.
- "Missão cumprida" chama `onConcluir()`.

**C7 — Quiz de prebunking (VJ-15), até 21/11 23h.** `features/golpes/QuizPrebunking.jsx` + `data/golpes/quiz.json`: 3 cenários fictícios curtos (Familiar em Apuros, Emprego dos Sonhos, Golpe da Tarefa), cada um com 2–3 alternativas e feedback que nomeia o sinal ("pressa", "número novo", "taxa antes da vaga"). Chama `onConcluir()` ao final.

**P1, só depois do teste integrado de 21/11 23h.** VJ-50 Web Share Target no Android (precisa de ajuste no `manifest.webmanifest`, que é do líder: combine com ele); VJ-51 destaque dos trechos; VJ-55 leitura em voz alta (Web Speech) para idosos.

## Como verificar antes de cada push

```powershell
cd frontend; npm test
```
```powershell
cd frontend; npm run build
```

Depois, manual: `#/checar` com os 3 exemplos e com 2 mensagens legítimas (nenhuma pode dar `ALTO`); `#/missao` de ponta a ponta.

## Git

- Branch `escudo-veraz`. Antes de cada push: `git pull --rebase origin escudo-veraz`.
- `git add` só dos seus arquivos (nunca `git add -A`). Commits pequenos e descritivos em português, terminando com a linha `Co-Authored-By` que o Claude Code usa.
- Sem `push --force`, `reset --hard` ou `clean`.

## Sincronizações

S0 hoje 22h30 · S1 21/11 11h (≥ 3 golpes com testes verdes) · S2 21/11 17h (6 golpes + Telas 2 e 3) · S3 21/11 23h (teste em modo avião) · S4 22/11 8h · freeze 22/11 10h. Contrato §4.1 só muda com aceite dos outros dois.

## Ao terminar cada tarefa, me diga

O que foi feito, os arquivos tocados, a saída do `npm test` e o que ficou pendente.

---

## Estado em 21/11, 0h — o que já está pronto e as próximas etapas

A pedido da equipe, o Antônio adiantou **C1 a C7** na branch `escudo-veraz` (commits `ce5460d` e `f4a4013`). Antes de mexer, rode `cd frontend; npm test` (221 testes verdes em 21/11, 0h) e abra `#/checar`, `#/missao` e o quiz em `#/trilha`.

O que existe agora:

- `engine/antigolpe/`: `index.js` (`analisarMensagem`, `VERSAO_REGRAS`, `ROTULOS`, `AVISO`), `normalizar.js` (com mapa de posições: o `trecho` é sempre o texto original), `pedidosDeDados.js`, `pontuacao.js` e `antigolpe.test.js`.
- `data/golpes/regras.json`: 22 sinais e os 6 golpes P0. Os limiares estão em `limiares` (ALTO com peso total ≥ 5; ATENÇÃO com ≥ 5 e 2 sinais, ou um sinal de peso ≥ 4).
- `casos_teste.json`: 65 casos (≥ 5 positivos e ≥ 5 negativos por golpe). `canais.json` só com B.O. Fácil, MED 2.0 e BC Protege+, que estão em FONTES_VERIFICADAS. `quiz.json`: 3 cenários.
- `features/golpes/ChecadorScreen.jsx` (Tela 3), `QuizPrebunking.jsx`, `features/missao/MissaoScreen.jsx` (Tela 2) e `palavraSegredo.js`.

Você continua dono dessas pastas: revise tudo com o seu olhar e mude o que achar melhor.

**C8 — Revisar regras e casos (21/11 até 11h).** Leia `regras.json` e acrescente pelo menos 3 casos positivos e 3 negativos por golpe com mensagens parecidas com as que você já viu (sempre fictícias). Pontos fracos conhecidos:
- "até hoje" não conta como urgência (só "só hoje" e "só até hoje").
- O sinal `pede_cpf_rg` também dispara em "selfie segurando seu RG" (aparece duplicado com a selfie).
- `vaga_facil` dispara em qualquer "você foi aprovado" (inclusive olimpíada). Hoje isso só dá ATENÇÃO quando vem junto com outro sinal; confira se não incomoda.
- Números por extenso só viram dígito de "dois" em diante ("um"/"uma" ficam, por causa de "faz um pix").

**C9 — Fontes que faltam: FEITO em 21/11 de madrugada pelo Antônio.** WhatsApp, Procon/MPPI e SaferNet entraram em FONTES_VERIFICADAS e em `canais.json` (`procon_mppi`, `safernet_ajuda`). Atenção: o WhatsApp chama de "Verificação em duas etapas" e hoje usa **senha**, não PIN; a Tela 2 já foi corrigida. O texto original da tarefa fica abaixo, para registro. Confira na fonte oficial e mande o link ao Antônio para entrar em `FONTES_VERIFICADAS.md`:
- página da Central de Ajuda do WhatsApp sobre a confirmação em duas etapas (hoje a Tela 2 diz só "Onde achar: Central de Ajuda do WhatsApp");
- contato oficial do Procon/MPPI para golpes;
- canal de ajuda da SaferNet.
Só depois de entrar em FONTES_VERIFICADAS, acrescente em `canais.json` (com `fonte` e `verificado_em`).

**C10 — Teste com mensagens reais (21/11 até 17h).** Peça à família 10 mensagens que chegaram de verdade, cole em `#/checar` **sem guardar**, e anote quantas deram resultado errado (alarme falso ou golpe sem alerta). Ajuste pesos ou regex e transforme cada erro em caso de teste (reescrito, sem nome nem número real).

**C11 — Linguagem (21/11 até 17h).** Leia todos os textos de tela com um aluno de 15 anos ou um idoso da família. Troque palavra difícil por fácil. Nunca "é golpe" nem "é seguro" (o teste de linguagem barra).

**P1 (depois do teste integrado de 21/11 23h).** VJ-50 Web Share Target (combine o `manifest.webmanifest` com o Antônio) e VJ-55 leitura em voz alta (Web Speech) do resultado. A VJ-51 (destaque dos trechos) já está feita.
