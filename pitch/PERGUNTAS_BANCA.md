# Perguntas prováveis da banca — e respostas curtas

> Preparação do E8. Todo número aqui está em [`docs/FONTES_VERIFICADAS.md`](../docs/FONTES_VERIFICADAS.md). Respostas em até 30 s. A regra de ouro: **dizer com honestidade o que é protótipo**; banca respeita mais "isso ainda não fizemos" do que uma promessa que não se sustenta.

## Criatividade

**1. Já existem checadores de golpe. O que é novo?**
O que é novo é a jornada, não o checador sozinho. O jovem aprende IA na escola, leva a proteção para casa (Missão Família) e só depois chega às oportunidades, com mentoria segura. A porta é o jovem porque metade dos responsáveis recorre ao próprio filho para aprender segurança na internet: 50% contra 25% que recorrem ao governo (TIC Kids Online 2025).

**2. Por que o laboratório não "detecta deepfake"?**
Porque nenhuma IA prova que um vídeo é original ou manipulado, e ensinar isso é o objetivo. O desempenho declarado do nosso modelo vale **só para os dados do próprio autor**, sem validação externa; o model card diz isso e pede para não citar a porcentagem como desempenho em campo. Por isso a tela tem três respostas, e uma delas é "inconclusivo". O aluno aprende a confirmar por outro canal.

## Aplicabilidade

**3. Funciona no interior, com internet ruim?**
Sim. Depois da primeira visita, o app abre sem rede (PWA). O roteiro automático desliga a rede e recarrega as 4 telas. O checador e o filtro da sala rodam no próprio aparelho. O laboratório roda no computador da escola, sem internet.

**4. E se o checador errar?**
Ele é uma triagem educativa e diz isso na tela. Tem 65 casos de teste, com mensagens legítimas muito parecidas (mãe pedindo pão, banco avisando da fatura, vaga do Piauí Oportunidades), e nenhuma delas dá alerta forte. Qualquer resultado termina em "confirme por outro canal". As regras ficam em um arquivo de dados: dá para corrigir sem mexer no código.

**5. Quem cuida da mentoria?**
O professor da turma. A sala é só em grupo, o professor vê tudo e não existe mensagem privada (nem tela, nem dado). Telefone, CPF, e-mail, @ e convite para conversa privada são barrados antes de publicar, para alunos e também para mentores. O aluno pode denunciar uma mensagem, que fica oculta até o professor revisar no painel dele.

## Modelo de negócio

**6. Quem paga?**
O poder público, pelo Contrato Público para Solução Inovadora do Marco das Startups (LC 182/2021): teste de até R$ 1,6 milhão por até 12 + 12 meses. Se der certo, o fornecimento sai sem nova licitação. Cooperativas que querem menos fraude podem patrocinar, sem acesso a nenhum dado de aluno. O valor por escola ainda é uma **estimativa nossa**, a validar no piloto.

**7. Por que o estado compraria?**
Porque já investe nisso: mais de 130 mil estudantes tiveram aulas de IA em 2025 (Seduc-PI), e a Faculdade PIT abre 14 polos no interior a partir de 2027. Ao mesmo tempo, o estado teve 7.478 boletins de golpe digital em 2025. O Veraz liga as duas coisas.

## Barreira de entrada (barreiras de implementação)

**8. E a LGPD e o ECA Digital, com adolescentes?**
A resposta mais simples é não coletar. A jornada não pede nome, CPF, telefone, e-mail nem foto. O aparelho guarda só as etapas concluídas e um pseudônimo sorteado, e a página "Seus dados" mostra isso ao vivo. O ECA Digital (Lei 15.211/2025), em vigor desde 17/03/2026, proíbe perfilamento para publicidade. Nós não temos anúncio nem perfil.

**9. Celular é proibido na escola. Como faz?**
A Lei 15.100/2025 permite o uso para fins pedagógicos, com orientação do professor. A Trilha acontece no laboratório de informática, com o professor. A Missão Família e o checador são feitos em casa.

**10. Mentor adulto desconhecido não é um risco?**
É, e por isso o desenho é só em grupo, com professor visível e filtro igual para todos. As instituições que atuam com crianças e adolescentes e recebem recursos públicos já precisam de certidões de antecedentes de **todos os colaboradores**, atualizadas a cada 6 meses (Lei 14.811/2024, art. 59-A do ECA). Os mentores entrariam pela instituição parceira. No protótipo, salas e mentores são fictícios e aparecem rotulados como exemplo.

## Elemento futuro

**11. Como isso cresce?**
- As regras antigolpe são dados, então dá para levar o mesmo motor a um bot de WhatsApp.
- No Android, o app pode passar a receber uma mensagem compartilhada direto de outro app.
- Para idosos, o resultado pode ser lido em voz alta.
- A IA continua rodando no aparelho ou na escola, sem mandar dados para fora.

**12. O que está pronto e o que é protótipo?**
- **Pronto e testado:**
  - as 4 telas;
  - checador e filtro da sala no aparelho;
  - modo sem internet;
  - selo no formato Open Badges 3.0, ainda sem assinatura digital, e a tela diz isso;
  - 245 testes automáticos e um roteiro ponta a ponta com 55 verificações.
- **Fictício:** mentores, salas e mensagens da mentoria.
- **Depende de amostras autorizadas:** o laboratório só usa vídeos de um integrante adulto da equipe, com termo assinado.
