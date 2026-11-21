# Plano de qualidade — rodada de 21/11 (madrugada)

> Prompt que o Claude Code escreveu para si mesmo antes de executar, a pedido do Antônio: "levante tudo o que dá para adiantar e deixar mais completo, com qualidade". Fica no repositório para a equipe ver o que foi feito e por quê.

## Contexto

- Branch `escudo-veraz`, depois do push `56b129a`.
- As 4 telas funcionam ponta a ponta e o PWA abre sem rede.
- O motor antigolpe tem 65 casos.
- 221 testes verdes.
- Code freeze: 22/11, 10h.

## Restrições

- **Áreas de cada um:** só mexer nas áreas do Antônio (TEAM_PLAN §2). Brenno e Cadu já têm as próximas tarefas deles (B4, B10–B13; C8–C11). Não tocar em `features/lab`, `features/golpes`, `features/missao`, `engine/antigolpe`, `data/golpes` nem em `backend/`.
- **Ética:**
  - nenhum dado pessoal guardado;
  - mentoria só em grupo;
  - salas e mentores rotulados "exemplo";
  - números só de FONTES_VERIFICADAS;
  - nunca usar "seguro", "100%", "real" ou "autêntico" como garantia.
- **Verificação:** tudo verificável por teste (`npm test`) ou por roteiro automático, e conferido no navegador a 360 px.

## Lacunas encontradas e o que fazer (em ordem de valor para a banca e para a demo)

| # | Lacuna | Critério do edital | Entrega |
|---|---|---|---|
| Q1 | O teste integrado (E7) é manual. Uma falha às 23h só aparece se alguém clicar em tudo | Aplicabilidade | `frontend/e2e/jornada.mjs` + `npm run e2e`. Sobe o build num `vite preview`, abre um Chrome headless e percorre as 4 etapas: Trilha (microlição + quiz), Missão, Checador com os 3 exemplos, selo e sala bloqueando telefone e CPF. Depois **desliga a rede** e recarrega as 4 rotas. Também confere: sem rolagem lateral a 360 px, um `<h1>` por tela, imagens com `alt`, campos com rótulo e console sem erro |
| Q2 | Faltam testes de componente: os testes atuais cobrem só a lógica | Qualidade | Vitest com `jsdom` + Testing Library, só nos arquivos do Antônio. Casos: o shell navega pelas rotas e move o foco ao `<h1>`; a sala bloqueia telefone **enquanto digita** e desabilita "Publicar"; a denúncia oculta a mensagem; o selo só aparece com as 3 etapas; "Apagar meu progresso" limpa |
| Q3 | Idosos e quem enxerga pouco: a Missão Família é feita *com a família* | Criatividade / inclusão | Controles no topo: **tamanho da letra** (3 níveis) e **alto contraste**. A preferência fica no aparelho (não é dado pessoal), lida com `try/catch` e saneada |
| Q4 | Falta uma página que explique os dados em linguagem simples. A banca vai perguntar sobre LGPD e ECA Digital | Barreira de entrada | Rota `#/seus-dados`, fora da jornada, com link no rodapé. Explica o que fica no aparelho (lista real, lida do `localStorage`), o que nunca é pedido, o que não sai do aparelho e como apagar. Base legal só com o que está em FONTES_VERIFICADAS (ECA Digital, Lei 15.211/2025) |
| Q5 | Não há política de segurança de conteúdo | Qualidade / segurança | CSP por `<meta>` **só no build**: `default-src 'self'`; `connect-src 'self' http://127.0.0.1:8000`; `img-src 'self' data: blob: http://127.0.0.1:8000`; `media-src 'self' blob: http://127.0.0.1:8000`; `script-src 'self' 'wasm-unsafe-eval'`; `style-src 'self' 'unsafe-inline'`; `worker-src 'self' blob:`; `object-src 'none'`; `base-uri 'none'`; `form-action 'none'`. Mais `referrer no-referrer`. Testar o laboratório e o modo sem rede depois |
| Q6 | A "mentoria segura" só mostra o lado do aluno. Falta mostrar quem modera | Aplicabilidade | **Painel do professor (exemplo)** na Tela 4: denúncias da sessão (motivo, sala, mensagem oculta) com "Manter oculta" ou "Restaurar", e contagem de tentativas bloqueadas por tipo, **sem guardar o conteúdo bloqueado**. Tudo em memória |
| Q7 | Oportunidades sem filtro | Aplicabilidade | Filtro por tipo (graduação, olimpíada, cursos) com botões acessíveis (`aria-pressed`) |
| Q8 | O pitch tem os slides, mas não o roteiro cronometrado nem a preparação de perguntas (E8) | Todos | `pitch/ROTEIRO_FALA.md`: fala por slide, palavras e segundos (meta de 165 a 175 s), quem fala (H-12) e a deixa da demo. `pitch/PERGUNTAS_BANCA.md`: 12 perguntas prováveis agrupadas pelos 5 critérios, com respostas curtas citando só FONTES_VERIFICADAS e dizendo com honestidade o que é protótipo |

## Ordem de execução e verificação

1. **Plano:** este documento.
2. **Shell:** Q3 + Q4, testados no navegador.
3. **Build:** Q5. Testar o build com o laboratório ligado (`/api/v1/health`) e sem rede.
4. **Tela 4:** Q6 + Q7.
5. **Testes:** Q2 + Q1. `npm test` e `npm run e2e` verdes, com a saída copiada no relatório.
6. **Pitch:** Q8.
7. **Fechamento:**
   - `npm test`, `npm run build` e `npm run e2e`;
   - commits pequenos em português;
   - perguntar antes do push (curl 404 + `git pull --rebase`).

## Fora deste plano (dono diferente ou depende de alguém)

- Vídeos autorizados e captura do laboratório: Brenno (B4, B11).
- Fontes do WhatsApp, Procon e SaferNet: Cadu (C9).
- Respostas da organização (H-13) e mentorias: Antônio, no evento (E5).

## Resultado (21/11, madrugada)

| # | Commit | Verificação |
|---|---|---|
| Q3 + Q4 | e7d69ac | Letra e contraste continuam valendo depois de recarregar.  lista exatamente as chaves guardadas. Testado a 360 px |
| Q5 | d2ecec2 | Preview com o laboratório ligado:  responde, o WASM do MediaPipe instancia e as 5 rotas abrem sem nenhuma violação da CSP |
| Q2 + Q6 + Q7 | 59af4a0 | 14 testes de componente novos. Painel e filtro conferidos a 360 px |
| Q1 | 98e1226 | : 55 de 55. Uma cópia com erro proposital acusou 2 falhas, então o roteiro pega regressão |
| Q8 | fecd39d | Roteiro com 375 palavras (≈ 173 s). Nenhum número fora de FONTES_VERIFICADAS |

Fechamento:
- Unknown command: "test"


Did you mean this?
  npm test # Test a package
To see a list of supported npm commands, run:
  npm help: 12 arquivos, **245 testes verdes**.
- : **55 de 55**.
- Backend: **50 passados, 6 pulados** (com ).
