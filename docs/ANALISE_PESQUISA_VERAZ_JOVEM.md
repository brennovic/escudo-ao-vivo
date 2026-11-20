# Análise da Pesquisa "Veraz Jovem" (Gemini Deep Research)

> 20/11/2026 · Pesquisa completa: [`Estratégia Ideathon Campus Weekend Piauí.md`](../Estratégia%20Ideathon%20Campus%20Weekend%20Piauí.md) (raiz do repositório).
> Contexto: o Cadu apontou que a proposta não respondia à pergunta oficial do desafio ("orientar e conectar jovens do interior a oportunidades em IA, com mentoria segura e compartilhamento responsável de suas informações"). A pesquisa foi feita para resolver esse ponto.

## Veredito

Três análises independentes chegam à mesma conclusão: a do Claude, a do Gemini e a do Cadu. **O centro do projeto deve ser o jovem do interior entrando no mundo da IA com segurança.** A proteção contra golpes é o primeiro trabalho prático dele, e o detector de deepfake sai da vitrine. A direção "Veraz Jovem" é boa, mas o escopo proposto pela pesquisa é grande demais para o prazo, e vários números precisam ser conferidos antes de ir para o slide.

## O que a pesquisa acerta

1. **Uma história que responde às duas frases**: aprende IA na escola → protege a família de golpes → ganha uma credencial pelo que fez → desbloqueia mentoria segura e oportunidades reais.
2. **Lei 15.100/2025 (celulares restritos na escola)**: a parte escolar precisa rodar no laboratório de informática; o celular fica para a missão em casa.
3. **Somar ao que o governo já tem, sem competir**: ser a ponte segura até PIT, Piauí Oportunidades, Hackers do Bem e ONIA, em vez de criar "mais uma plataforma de vagas".
4. **Mentoria segura demonstrável**: só em grupo, sem mensagem privada entre mentor e aluno, mentor ligado a uma instituição, filtro que bloqueia telefone/CPF no chat.
5. **"Posso enviar meus dados?"**: o motor antigolpe também protege o jovem quando ele busca vaga ou curso (Emprego dos Sonhos, Golpe da Tarefa).

## Onde desconfiar

- **A matriz de notas (12/25 contra 23/25) é opinião do modelo**, não medição.
- **Fatos a conferir na fonte antes de citar**: Resolução CNE nº 1/2026; ANPD e o reconhecimento facial no Paraná; lei municipal de Teresina sobre celulares; "130 mil alunos / 28% com PC"; "14 polos do PIT"; IMPA Tech em Teresina; SoberanIA (30B); preços da Meta e do Google. **Regra: nenhum número entra no slide sem abrir o link da fonte.**
- **Demo de cheapfakes com base offline de "checagens reais"**: só é honesta se o vídeo da demo for de fato o objeto daquela checagem. Sem isso, fica como alerta e checklist no motor antigolpe, e a automação vai para o roadmap.
- **"Open Badges 3.0" sem assinatura é só um JSON**: mostrar como "formato padrão", não como credencial verificável.
- **Escopo**: login escolar, painel dos pais, compartilhamento direto do WhatsApp, cheapfakes, badges, mentoria e mapa de oportunidades, tudo em menos de 20 horas com 3 pessoas, é otimista demais.

## Recomendação: "Veraz Jovem" enxuto

### Protótipo P0 (app web offline, possivelmente sem backend)

| Tela | O que mostra | Responde a |
|---|---|---|
| 1. Trilha no laboratório | 1 microlição + quiz de prebunking (Familiar em Apuros, Emprego dos Sonhos) | IA na escola + título do desafio |
| 2. Missão Família | Gerador de Palavra-Segredo + checklist (2FA no WhatsApp, BC Protege+, BO Fácil) | "Da escola à comunidade" |
| 3. "Posso enviar meus dados?" | Cola a mensagem e recebe o padrão de golpe, o motivo e o que fazer agora | Golpes + compartilhamento responsável |
| 4. Guardião → oportunidades | Selo Guardião Nível 1 + sala de mentoria em grupo com filtro de telefone/CPF + lista curada de oportunidades reais com links conferidos | Jovens + IA + mentoria segura |

**P1:** compartilhar direto do WhatsApp para o app no Android (Web Share Target), exportação do selo em formato Open Badge, extração de quadros de vídeo para o jovem pesquisar.
**Roadmap:** bot de WhatsApp opt-in, IA rodando no próprio celular, orientador vocacional no SoberanIA, C2PA.

### O que acontece com o trabalho atual

- O **detector ao vivo sai do pitch**: não responde à pergunta, não tem validação de campo e trata dados biométricos de terceiros.
- Proposta para o modelo do Brenno: **laboratório didático** na trilha ("veja uma IA tentando detectar deepfake, e por que às vezes ela diz *inconclusivo*") como P1, ou 1 linha no roadmap.
- **Reaproveita-se** a base React/Vite e o plano do motor antigolpe. Backend de vídeo, C2PA e upload ficam congelados (o estado original está na tag `v4.0.0`).

## Decisões para a equipe

1. Adotamos o Veraz Jovem enxuto (4 telas)? Nome: "Escudo Veraz" ou "Veraz Jovem"?
2. O detector do Brenno vira laboratório didático (P1) ou fica só no roadmap?
3. Quem confere as fontes dos números dos slides?
4. App 100% no navegador (mais simples e offline) ou mantemos o FastAPI?
5. Divisão: 1 constrói as 4 telas · 1 escreve o conteúdo (lição, quiz, regras de golpes, oportunidades com links) · 1 cuida do pitch e da validação com os mentores no sábado.
