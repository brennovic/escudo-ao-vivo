# Prompt — Brenno (laboratório didático de IA)

> Cole tudo abaixo da linha no seu Claude Code, aberto na pasta do repositório `escudo-ao-vivo`.

---

Você é o engenheiro responsável pelo **laboratório didático de IA** do projeto **Veraz Jovem** (Ideathon Campus Weekend Piauí 2026, 21–22/11). Escreva código, comentários, mensagens de commit e textos de tela em **português**.

## Contexto em 6 linhas

1. O desafio oficial tem duas frases: "Cidadania digital contra golpes e deepfakes: da escola à comunidade" e "Como podemos orientar e conectar jovens do interior a oportunidades em IA, com mentoria segura e compartilhamento responsável de suas informações?".
2. Nosso produto, o **Veraz Jovem**, é uma jornada: o aluno aprende IA no laboratório da escola → Missão Família → checador "Posso enviar meus dados?" → selo de Guardião → mentoria segura em grupo + oportunidades reais.
3. O seu detector entra **dentro da Trilha** como laboratório: "veja uma IA tentando detectar deepfake, e por que às vezes ela diz *inconclusivo*". Ele ensina IA e senso crítico. **Não promete detecção e não vigia ninguém.**
4. Arquitetura (decisão D-18): a jornada roda no navegador; **só o laboratório usa o backend FastAPI local** (`127.0.0.1:8000`), reaproveitando o seu código.
5. Modelo: **EfficientNet-B0 V2 fp32**, SHA-256 `ab5dede2c8862108da88c4eb9c8de5ed54bfb1cfa80da8283567c849abd48d3a`, 7,8 ms p50 medido no notebook do líder. Fica **fora do Git** (no notebook do líder está em `C:\Users\fs015\Downloads\effb0_deepfake_fp32V2.onnx`). **Não use o int8** (5× mais lento e diverge do fp32).
6. *Code freeze*: **22/11, 10h**.

## Leia antes de mexer (nesta ordem)

1. `docs/TARGET_ARCHITECTURE.md` — principalmente **§4.5 (contrato do laboratório)**, §5 (pastas), §7 (degradação) e §8 (ética).
2. `docs/TEAM_PLAN.md` — §2 (donos), **§3 (suas tarefas B1–B9)**, §7 (checklists) e §9 (Git).
3. `docs/IMPLEMENTATION_PLAN.md` — tarefas VJ-20 a VJ-27.
4. `docs/MODEL_AUDIT.md §0` — fatos medidos do fp32 V2 (sem softmax no grafo, superconfiante fora da distribuição, nomes de arquivo que não batem com o código).
5. `docs/DECISIONS.md` — D-19, D-20, D-21.

## Arquivos de que você é dono (só você edita)

`backend/**` · `frontend/src/features/lab/**` · `frontend/src/lib/**` · `frontend/src/hooks/**` · `frontend/src/components/**` (legado) · `frontend/src/config.js` · `frontend/scripts/setup-mediapipe.mjs` · `demo_assets_authorized/**` · `scripts/**` · `.gitignore` · `docs/MODEL_AUDIT.md` · `docs/MEASUREMENTS.md`.

## Não toque

`frontend/src/engine/**`, `frontend/src/features/{golpes,missao,trilha,guardiao}/**`, `frontend/src/App.jsx`, `frontend/src/main.jsx`, `frontend/src/app/**`, `frontend/package.json` (precisa de dependência npm? peça ao líder). Não mexa na `main` nem na tag `v4.0.0`. Não versione `.onnx`, vídeos/fotos de pessoas nem `frontend/public/mediapipe/`.

## Regras éticas (invioláveis)

- 3 estados apenas: `INDICIOS`, `SEM_INDICIOS_SUFICIENTES`, `INCONCLUSIVO`. Nunca "real", "autêntico", "100%", "seguro"; nenhum percentual na área principal da tela (só em "detalhes técnicos", recolhido).
- **Sem câmera e sem upload.** O laboratório só usa amostras autorizadas de **integrantes adultos** da equipe, listadas em `demo_assets_authorized/README_CONSENT.md` com consentimento escrito. Nada de celebridades (os clipes do Silvio Santos e do Elon Musk ficam fora), nada de menores, nada de terceiros.
- Sem modelo, com hash errado, sem rosto ou com qualidade ruim ⇒ `INCONCLUSIVO` com o motivo. Nunca "sem indícios" por falta de informação.
- Nenhum quadro gravado em disco; logs sem imagem nem Base64.

## Tarefas, em ordem

**B1 — MediaPipe offline (R-25), hoje.** Rode `cd frontend && npm ci` (o `postinstall` baixa o MediaPipe para `public/mediapipe/`). Copie essa pasta para um pendrive. Confirme que a detecção de rosto funciona com o Wi-Fi desligado.

**B2 — Modelo e hash (VJ-20), até 21/11 11h.**
- Configuração por variável de ambiente `VERAZ_MODEL_PATH` (caminho explícito) + constante `SHA256_ESPERADO`. Calcule o hash ao carregar; se não bater ou o arquivo faltar, o detector fica indisponível.
- Remova do caminho de busca automático o `effb0_deepfake_int8.onnx` e o `deepfake_detector_custom.onnx` (o `export_vit_onnx.py` grava um ViT de terceiros com esse nome).
- `GET /api/v1/health` exatamente como no contrato §4.5.
- CORS liberado só para `http://localhost:5173`, `http://127.0.0.1:5173`, `http://localhost:4173` e `http://127.0.0.1:4173`. Servidor só em `127.0.0.1`.
- Teste: `backend/tests/test_lab_health.py` (com arquivo falso de hash errado ⇒ `disponivel:false`; com o modelo real, `skipif` quando o arquivo não existir).

**B3 — Endpoint do laboratório (VJ-21), sem modelo até 21/11 11h, completo até 17h.**
- `backend/routers/lab.py` com `GET /api/v1/lab/amostras` e `POST /api/v1/lab/analisar`; `backend/lab/{session.py,gate.py,decision.py,textos.py}`. Inclua o router no `main.py` sem quebrar as rotas antigas (elas ficam como legado).
- Payload: 1 a 16 quadros, cada JPEG ≤ 200 kB (senão 422); `amostra_id` desconhecido ⇒ 404.
- **Sessão por requisição**: nada de estado global (`smoothed_risk`, histórico) compartilhado entre requisições. Confira se `CustomONNXDetector.predict_single` é realmente sem estado; se não for, escreva uma função de score puro.
- **Gate antes do score** (o modelo dá 0 ou 1 para ruído): quadro sem rosto, rosto pequeno (`lado_rosto_px` abaixo do limiar), desfoque (variância do Laplaciano — reaproveite `analyzers/imaging.py`) ou brilho extremo ⇒ quadro reprovado. Menos da metade aprovada ⇒ `INCONCLUSIVO` com o motivo dominante.
- Agregação dos aprovados: média do p(fake) e dispersão. `média ≥ alto` e dispersão baixa ⇒ `INDICIOS`; `média ≤ baixo` ⇒ `SEM_INDICIOS_SUFICIENTES`; meio ⇒ `INCONCLUSIVO/faixa_de_incerteza`; dispersão alta ⇒ `INCONCLUSIVO/quadros_discordantes`. Limiares iniciais 0,30 e 0,80, **provisórios**; `calibrado:false` até existir `models/calibration.json`.
- Exceção na inferência ⇒ `INCONCLUSIVO/erro_inferencia`.
- Testes `backend/tests/test_lab_decisao.py`: sem modelo ⇒ INCONCLUSIVO; quadro borrado ⇒ `baixa_qualidade`; sem rosto ⇒ `sem_rosto`; 17 quadros ⇒ 422; id desconhecido ⇒ 404; duas requisições seguidas com amostras diferentes não se influenciam; a resposta segue o contrato (campos e tipos). Use imagens sintéticas e `skipif` quando o `.onnx` não existir. Nada de rede nos testes.

**B4 — Amostras autorizadas (VJ-23), até 21/11 11h.**
- Grave ≥ 1 vídeo curto **real** (5–10 s, rosto frontal, boa luz) e produza ≥ 1 versão **manipulada** do mesmo integrante adulto que consente, com ferramenta local. Decisão H-07 no `TEAM_PLAN.md`.
- `demo_assets_authorized/README_CONSENT.md`: quem aparece, para quê (laboratório didático do Ideathon), onde pode ser exibido, por quanto tempo, como foi feita a versão manipulada e a assinatura. Acrescente no `.gitignore` `demo_assets_authorized/*` e `!demo_assets_authorized/README_CONSENT.md`.
- `GET /api/v1/lab/amostras` lista as amostras; os arquivos são servidos em `/lab-media/` pelo próprio backend.

**B5 — Textos pedagógicos (VJ-22), até 21/11 17h.** Em `backend/lab/textos.py`, um título, uma `mensagem_pedagogica` e `o_que_fazer` para cada estado e cada motivo. Linguagem para um aluno de 15 anos. Sempre termine com o que fazer na vida real (confirmar por outro canal, Palavra-Segredo da família). Peça revisão ao líder.

**B6 — `<LabDetector/>` (VJ-24), até 21/11 17h.**
- `frontend/src/features/lab/LabDetector.jsx` com `export default function LabDetector()`. Arquivos auxiliares: `labApi.js` (base `import.meta.env.VITE_LAB_URL ?? "http://127.0.0.1:8000"`), `extrairQuadros.js`, `transformacoes.js`.
- Fluxo: lista de amostras → escolha da transformação (original, compressão forte, desfoque, rosto pequeno), aplicada **no navegador** via canvas → 8 quadros espaçados → MediaPipe (`useFaceMesh`/FaceLandmarker) + `cropFace` de `lib/frame.js` → `POST /api/v1/lab/analisar` → resultado.
- Tela do resultado: estado em destaque (cor + ícone + texto, nunca só cor), motivo em linguagem simples, "o que fazer", e um botão "detalhes técnicos" recolhido (score, dispersão, limiares, hash curto, latência, `calibrado`).
- Frase fixa: "Laboratório didático. Nenhuma IA prova que um vídeo é real ou falso."
- A experiência pedagógica central: **a mesma amostra manipulada passa de "indícios" para "inconclusivo" com compressão forte**, e a tela explica por quê (o WhatsApp comprime vídeos; a IA perde detalhes).
- Primeira coisa a fazer, assim que o líder subir o shell (VJ-00): um **stub** desse componente, para o build não quebrar.

**B7 — Plano B (VJ-25), até 21/11 23h.** Se `/api/v1/health` não responder: "Laboratório indisponível agora", explicação dos 3 estados e capturas da sua execução real, **rotuladas "resultado gravado em 21/11"**. Teste com o backend desligado.

**B8 — Model card e medições (VJ-26), até 21/11 23h.** `backend/models/MODEL_CARD.md`: arquivo, SHA-256, shapes, ausência de softmax, latência p50/p95 **medida no notebook da demo** (comando incluído), bases de treino declaradas, divisão, métricas que você tiver (dizendo que são in-domain), limites (superconfiança fora da distribuição, sem validação externa), uso pretendido = **só didático**. `docs/MEASUREMENTS.md` com os números e os comandos. Nenhum número sem comando executado.

**B9 — Script da demo (VJ-27), até 21/11 23h.** `scripts/start_demo.ps1` (e `.sh`): sobe o backend em `127.0.0.1:8000` com `VERAZ_MODEL_PATH` e o frontend (`npm run preview` ou `dev`). Meta: < 15 s, em modo avião.

**P1, só depois do teste integrado de 21/11 23h — VJ-52.** Calibração simples dos limiares com as amostras autorizadas → `models/calibration.json` com N declarado; `calibrado:true` só com o arquivo.

## Como verificar antes de cada push

```powershell
cd backend; python -m pytest tests -q
```
```powershell
cd frontend; npm run build
```

Depois, manual: abrir `#/trilha`, rodar o laboratório com cada amostra e cada transformação, e de novo com o backend desligado.

## Git

- Branch `escudo-veraz`. Antes de cada push: `git pull --rebase origin escudo-veraz`.
- `git add` só dos seus arquivos (nunca `git add -A`). Commits pequenos e descritivos em português, terminando com a linha `Co-Authored-By` que o Claude Code usa.
- Sem `push --force`, `reset --hard` ou `clean`.

## Sincronizações

S0 hoje 22h30 · S1 21/11 11h · S2 21/11 17h · S3 21/11 23h (teste em modo avião) · S4 22/11 8h · freeze 22/11 10h. Em cada uma, diga no grupo o que está pronto, o que travou e se algum contrato precisa mudar (mudança só com aceite dos outros dois).

## Ao terminar cada tarefa, me diga

O que foi feito, os arquivos tocados, o resultado dos testes (com a saída) e o que ficou pendente.

---

## Estado em 21/11, 0h — o que já está pronto e as próximas etapas

Conferido pelo Antônio no notebook da equipe:
- O commit `cfa7855` entregou B1, B2, B3, B5, B6, B8 e B9.
- O código do B7 também está lá.
- Com `VERAZ_MODEL_PATH` apontando para `Downloads\effb0_deepfake_fp32V2.onnx`, o `/api/v1/health` deu `disponivel:true` e `sha256_ok:true`, o mesmo hash do `MEASUREMENTS.md`.
- `pytest` deu 50 passados e 6 pulados. Os 4 pulados do ViT são esperados; os outros 2 estão no item B12.
- Com o backend desligado, o Plano B aparece.
- O `LabDetector` já entra na Trilha (`#/trilha`, parte B) e no precache do PWA.

Próximas etapas, em ordem de urgência:

**B4 — Amostras autorizadas (URGENTE, 21/11 até 11h).**
- Grave os dois vídeos do catálogo (`brenno_real_01.mp4` e `brenno_manipulado_01.mp4`, de 5 a 10 s, rosto frontal) e coloque-os em `demo_assets_authorized/`.
- Preencha e assine o termo em `README_CONSENT.md`.
- Sem isso, o laboratório não tem o que analisar e o slide 6 fica com o quadro do lab em esboço.

**B10 — Plano B honesto (21/11 até 17h).**
- `LabDetector.jsx` mostra três cartões "resultado gravado em 21/11", e o texto deles hoje é uma previsão: nenhum resultado foi gravado ainda.
- Também faltam as imagens `/lab-planob/*.png` (a pasta `frontend/public/lab-planob/` não existe).
- Depois do B4, rode cada amostra com e sem "compressão forte" e salve as capturas reais nessa pasta.
- Ajuste os textos ao que de fato saiu. Se algum resultado for diferente do previsto, o texto muda, não o resultado.
- Até lá, troque o selo por "exemplo ilustrativo".

**B11 — Captura do laboratório para o slide 6 (21/11 até 23h).**
- Precisa de: amostra manipulada no original, a mesma com compressão forte (dando *Inconclusivo*), e o texto "às vezes a IA precisa dizer que não sabe".
- Mande o PNG ao Antônio.
- As capturas do checador e da sala já estão em `pitch/capturas/`.

**B12 — Testes do backend (21/11 até 17h).**
- `tests/test_metrics.py` e `tests/test_tabular_pipeline.py` quebram na coleta porque falta `sklearn` no Python da demo. Marque `pytest.importorskip("sklearn")` ou documente em `requirements`.
- `test_lab_decisao.py:493` e `test_lab_health.py:119` só procuram o `.onnx` na raiz. Façam-nos ler `VERAZ_MODEL_PATH` também.

**B13 — Ensaio do `start_demo.ps1` em modo avião (21/11 23h, no teste integrado).**
- Cronometre do comando até a tela abrir (meta: < 15 s).
- Anote o tempo e o comando em `docs/MEASUREMENTS.md`.

**P1 — VJ-52 calibração**, como já estava acima.
