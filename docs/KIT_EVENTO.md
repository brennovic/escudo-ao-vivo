# Kit do evento — Veraz Jovem (21 e 22/11)

> Para deixar aberto no celular durante o Ideathon. Tudo aqui vem do TEAM_PLAN (§1, §7, §8), do regulamento e do que já está no repositório. Preencha os espaços na hora.

## Sábado, 21/11

### 13h50: abertura (pergunta H-13, Antônio pergunta)

| # | Pergunta à organização | Resposta |
|---|---|---|
| 1 | A banca espera as duas frases do desafio integradas numa só solução? | |
| 2 | Podemos usar código feito antes do evento por um integrante (o detector do laboratório)? | |
| 3 | O pitch é só com o PDF, ou pode haver demo ao vivo no celular? | |
| 4 | "Barreira de entrada": quanto **menor** a barreira de implementação, melhor a nota? | |

Depois, copie as respostas para `docs/TEAM_PLAN.md` §8 ("Respostas da organização"). Duas respostas mudam o roteiro:
- **3:** sem demo ao vivo, tire a deixa de demo do `pitch/ROTEIRO_FALA.md`.
- **2:** se não puder usar o detector, o laboratório vira só o Plano B rotulado.

### Tarde: mentorias (E5)

Mostre o slide 5 (a jornada) e o protótipo no celular. Pergunte e anote:

| Pergunta | O que o mentor disse | O que muda |
|---|---|---|
| As duas frases do desafio estão amarradas, ou parece um projeto colado no outro? | | |
| O modelo de negócio (contrato público de solução inovadora + patrocínio sem dados) convence? O que falta? | | |
| Qual a maior barreira para uma escola do interior usar isso amanhã? | | |
| (Se sobrar tempo) Qual slide você cortaria? | | |

Ajuste `docs/SLIDES_CONTEUDO.md` e o roteiro **no mesmo dia**. Número novo só entra se estiver em `docs/FONTES_VERIFICADAS.md`.

### 17h: S2

Pronto quando: as 4 telas têm conteúdo real e o feedback dos mentores está anotado. O laboratório com modelo depende das amostras do Brenno (B4).

### 23h: teste integrado em modo avião (S3)

No notebook da demo, **nesta ordem**:

1. **Atualizar e testar** (com internet ainda):
   ```powershell
   git pull --rebase origin escudo-veraz
   cd frontend; npm install; npm test
   ```
2. **Roteiro automático** (sobe o build e confere 55 itens, inclusive sem rede):
   ```powershell
   npm run e2e
   ```
   Tem que terminar com `55 de 55 verificações passaram`. Se algo falhar, a linha com ✗ diz o quê.
3. **Modo avião ligado.** Subir a demo e cronometrar (meta: menos de 15 s):
   ```powershell
   cd ..; .\scripts\start_demo.ps1
   ```
4. **Conferir à mão** o que o roteiro automático não cobre:
   - [ ] `http://127.0.0.1:8000/api/v1/health` mostra `"disponivel": true` e `"sha256_ok": true`.
   - [ ] Trilha → laboratório: amostra original, amostra manipulada e compressão forte (deve dar *Inconclusivo*). **Tirar a captura para o slide 6 (B11).**
   - [ ] Desligar o backend (Ctrl+C) e recarregar a Trilha: o Plano B aparece, rotulado.
   - [ ] Abrir o app no celular pelo Wi-Fi do notebook (Plano C, abaixo).
5. **O que o `npm run e2e` já confere**:
   - os 3 exemplos do checador e uma mensagem legítima;
   - a Missão Família;
   - o selo, e telefone e CPF barrados na sala;
   - as telas abrindo sem rede;
   - que nada pessoal fica guardado;
   - acessibilidade básica e console sem erros.

**Se algo quebrar:** cada um corrige **só o próprio arquivo**, roda `npm test` e `npm run e2e` de novo e só então faz commit. Nada de `push --force`, `reset --hard` ou `clean`.

### Plano C: demo no celular pelo Wi-Fi do notebook

Se o projetor ou o notebook der problema, qualquer celular da equipe abre o protótipo pela rede do notebook.

1. **Gerar o build e servir para a rede:**
   ```powershell
   cd frontend; npm run demo:rede
   ```
2. **Abrir no celular** o endereço da linha `Network: … Wi-Fi` que o comando mostra (algo como `http://192.168.1.6:4173`). As linhas "Ethernet" e "vEthernet (WSL)" são redes virtuais: não use. Celular e notebook precisam estar no mesmo Wi-Fi, ou o celular no roteador do notebook.
3. **Manter o celular na rede do notebook.** Por endereço de rede (`http://192.168…`), o navegador não ativa o modo sem internet: o service worker só funciona com HTTPS ou em `localhost`. No celular, então, o app depende da rede do notebook.
4. **No celular, o laboratório mostra o Plano B:** o navegador bloqueia que um site da rede acesse o servidor do laboratório, que só roda no notebook. É o comportamento esperado; use a captura do slide 6. Testado em 21/11: checador, Missão e sala funcionam pelo Wi-Fi.
5. **Se o Windows perguntar** sobre o firewall para o Node.js, permita **só em rede privada**.

## Domingo, 22/11

| Hora | O quê | Quem |
|---|---|---|
| 8h | **S4**: correções do S3, revisão de textos (nenhum "seguro", "real", "100%", "é golpe") e 1º ensaio cronometrado | todos |
| 10h | **Code freeze**: depois daqui, só bug bloqueante, com aviso no grupo | todos |
| até 11h30 | Submeter o PDF na GRITE (prazo final: **13h**) | Antônio |
| depois das 13h | Pitch de até 3 min | quem foi combinado na H-12 |

### Checklist da submissão (E9)

- [ ] `pitch/veraz-jovem.pdf` aberto e conferido página por página (10 slides, menos de 10 MB).
- [ ] Slide 6: as três capturas são reais; o quadro do laboratório só fica como esboço se o B11 não tiver saído.
- [ ] Nomes da equipe na capa: Antônio Felipe, Brenno Victor e Carlos Eduardo.
- [ ] Nenhum número fora de `docs/FONTES_VERIFICADAS.md`.
- [ ] Comprovante da submissão salvo (captura de tela com data e hora) e enviado no grupo.

**Resumo pronto para colar**, se a plataforma pedir descrição:

> Veraz Jovem é uma jornada de cidadania digital para jovens do interior do Piauí. Na escola, o aluno aprende como uma IA funciona e por que ela às vezes precisa dizer "inconclusivo". Em casa, faz com a família uma missão contra golpes. Antes de mandar dados para uma vaga, usa um checador que explica os sinais de golpe. No fim, ganha um selo e entra em mentoria segura em grupo, com professor, sem mensagem privada, rumo a oportunidades públicas conferidas. Funciona sem internet e não coleta dados pessoais.

### Na hora do pitch

- Celular com brilho no máximo, modo avião e o app aberto em `#/checar` (se a demo ao vivo for permitida).
- `pitch/ROTEIRO_FALA.md` aberto em outro aparelho, com o tempo de cada slide.
- `pitch/PERGUNTAS_BANCA.md` lido pelos três antes de entrar.
