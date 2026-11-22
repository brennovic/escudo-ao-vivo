# Roteiro de fala cronometrado — Veraz Jovem (pitch de até 3 min)

> Refeito em 21/11 a partir do material da organização: oficina "Construindo o Pitch Perfeito" (modelo de 6 blocos em 180 s), oficina "Como tirar sua ideia do papel" (hipótese e teste), abertura do Ideathon (critérios de avaliação) e o caderno de contexto (`mwqjn2lr-32f1ec4dff6a.pdf`, que pede separar evidência, hipótese e limite).
> Números só de [`docs/FONTES_VERIFICADAS.md`](../docs/FONTES_VERIFICADAS.md). Meta da oficina: **terminar perto de 2:55**. Contagem a 130 palavras/min.

| Slide | Bloco da oficina | Quem | Tempo-alvo | Acumulado |
|---|---|---|---:|---:|
| 1. Capa e pergunta | Pessoa e proposta (0:00–0:20) | Antônio | 23 s | 0:23 |
| 2. Problema e evidência | Problema e evidência (0:20–0:50) | Antônio | 31 s | 0:54 |
| 3. Três verbos | Solução em uso | Antônio | 8 s | 1:02 |
| 4. Aprender | Solução em uso | Carlos Eduardo | 16 s | 1:18 |
| 5. Detetive IA | Solução em uso (demonstração) | Carlos Eduardo | 28 s | 1:46 |
| 6. Teste e aprendizado | Teste e aprendizado (1:40–2:10) | Carlos Eduardo | 23 s | 2:09 |
| 7. Viabilidade e proteção | Viabilidade e proteção (2:10–2:35) | Brenno | 26 s | 2:35 |
| 8. Equipe e próximo passo | Equipe e próximo passo (2:35–3:00) | Brenno | 11 s | **≈ 2:46** |

Contagem automática: **359 palavras ≈ 166 s**, com 9 s de folga para as trocas de voz.

Critérios da banca cobertos (etiqueta no canto de cada slide): criatividade e originalidade (3), aplicabilidade (2, 4, 6), elemento futuro (5, 7), barreira de entrada e modelo de negócio (7).

## Falas

### 1. Capa — Antônio (≈ 22 s)

"Chegou um e-mail do RH com vaga de jovem aprendiz, pedindo seu RG e uma taxa de sessenta reais. Como você decide se pode confiar? Somos o Veraz Jovem: ajudamos jovens do Piauí a checar golpes e deepfakes antes de enviar dados, e a levar essa proteção para a família."

### 2. Problema e evidência — Antônio (≈ 32 s)

"Em 2025, o Piauí teve 7.478 boletins de golpes virtuais e 31 milhões de reais de prejuízo. O quinto golpe mais registrado é o Emprego dos Sonhos, que mira quem busca a primeira vaga. E o jovem já está na IA: 65% dos que usam internet já usaram IA generativa. Nosso insight: metade dos pais aprende segurança digital com o filho. O jovem é a porta da família."

### 3. Três verbos — Antônio (≈ 8 s)

"Por isso, uma plataforma com três verbos: aprender na escola, checar na hora e proteger a família."

### 4. Aprender — Carlos Eduardo (≈ 15 s)

"Para aprender, uma trilha de sete minutos, sem textão: cartões curtos, mito ou verdade e um simulador em que o aluno treina com WhatsApp, e-mail falso e áudio clonado antes de o golpe chegar."

### 5. Detetive IA — Carlos Eduardo (≈ 26 s)

"Na hora de checar, o Detetive IA. O aluno manda a print. Ele lê a imagem, consulta o CNPJ, a idade do site, o e-mail e os links, e procura o canal oficial. Se o e-mail não aparece na print, ele pergunta em vez de chutar. Com a pista, em uns vinte segundos: alto risco, com a comparação e as fontes."

### 6. Teste e aprendizado — Carlos Eduardo (≈ 23 s)

"Testamos ao vivo com prints, e o projeto tem 316 testes automáticos, inclusive do modo sem internet. Ainda não testamos com jovens. A hipótese: eles conseguem confirmar uma oferta sem enviar documentos. Vamos testar com dez alunos e seguir se dois em cada três acertarem em até dois minutos."

### 7. Viabilidade e proteção — Brenno (≈ 27 s)

"CPF e telefone são apagados antes de sair do aparelho, nada fica salvo e a mentoria é só em grupo, com professor. Usamos APIs públicas gratuitas, e a checagem rápida funciona sem internet. É gratuito para alunos: quem contrata é o poder público, pelo Marco das Startups, e cooperativas podem patrocinar sem acesso a dado de aluno."

### 8. Equipe e próximo passo — Brenno (≈ 12 s)

"Próximo passo: um piloto numa escola dos polos do PIT. Veraz Jovem: protegendo hoje quem vai construir a IA do Piauí amanhã. Obrigado."

## Deixas e cuidados

- **Trocas de voz:** "...proteger a família." (fim do 3) → Carlos Eduardo. "...até dois minutos." (fim do 6) → Brenno. Quem entra já começa falando.
- **Demo ao vivo (opcional, dentro do slide 5):** só se a rede do evento estiver boa. Deixe `#/checar` aberto com a conversa já respondida (o Detetive leva ~20 s, não dá para esperar ao vivo). Se falhar, o slide 5 já mostra as telas reais do teste.
- **Números:** fale exatamente como está aqui. "31 milhões" é arredondamento de R$ 31,3 mi; não diga "mais de 31". Não use "42,5% das fraudes usam IA" nem "deepfakes cresceram 830%": o caderno do Ideathon diz que esses números não têm metodologia comprovada.
- **Honestidade (pedido das oficinas):** diga "ainda não testamos com jovens" com segurança; a banca valoriza o estágio real da proposta.
- **Se passar de 2:55 no ensaio:** corte primeiro no slide 2 ("E o jovem já está na IA... generativa."), depois no 7 ("e cooperativas podem patrocinar...").
- **Arquivo local:** apresente com `pitch/veraz-jovem.pdf` salvo no computador (a oficina pede slides testados e disponíveis localmente).
- **Regenerar o PDF:** na raiz do repo, `node pitch/ferramentas/render.mjs`. Ele sai com erro se algum slide transbordar, tiver texto menor que 18 px ou mostrar captura pequena demais para o telão. Para refazer as capturas, suba `veraz-backend-8001` e `veraz-dev-detetive` (`.claude/launch.json`) e rode `node pitch/ferramentas/capturas.mjs`.

| Ensaio | Data/hora | Tempo | Observação |
|---|---|---|---|
| 1 | | | |
| 2 | | | |
| 3 | | | |
