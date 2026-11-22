# Crítica de design — pitch (PDF) e app Veraz Jovem

> Feita em 21/11/2026 com as skills `design:design-critique` (framework: primeira impressão, usabilidade, hierarquia, consistência, acessibilidade) e checagem WCAG de contraste calculada. Base: prévias dos 8 slides de `pitch/slides.html` e o app rodando em 1280 px e 375 px (celular).
> **Veredito: sim, melhora.** Os dois ganhos que mais mexem na nota da banca: (1) slides legíveis no telão; (2) no celular, o aluno chegar ao conteúdo e à ação sem rolar meia tela de cabeçalho.

## A. Pitch (PDF, 8 slides 1600×900)

**Primeira impressão:** capa forte (pergunta concreta + proposta em 1 frase) e slide 2 com números grandes e o insight dos 50% bem destacado. A narrativa segue o modelo de 6 blocos da oficina. O maior risco é a legibilidade das telas reais no telão.

### Usabilidade (leitura pela banca)

| Achado | Gravidade | Recomendação |
|---|---|---|
| Texto dentro das capturas fica com 6–9 px no slide (slides 3, 5 e 7): no telão vira mancha. | 🔴 Crítico | Recortar só o trecho que importa e exibir a captura em escala ≥ 1,0 do tamanho do app (texto ≥ 15 px). |
| Slide 7 tem ~120 palavras na tela para 26 s de fala; a banca lê em vez de ouvir. | 🟡 Moderado | Máximo 3 itens por coluna, até 8 palavras cada; o detalhe vai para a fala. |
| Títulos quebram em 2 linhas em 5 dos 8 slides (empurram o conteúdo para baixo). | 🟡 Moderado | Títulos de 1 linha (h1 44 px, até ~52 caracteres). |
| Slide 3 mostra 3 miniaturas pequenas de telas diferentes; nenhuma se lê. | 🟡 Moderado | Um recorte grande por verbo ou ícone + frase sem captura. |

### Hierarquia visual
- **O olho vai primeiro para:** capa → a pergunta do e-mail ✅; slide 2 → o bloco escuro dos 50% (mais forte que o 7.478). Aceitável, é o insight.
- **Fluxo de leitura:** kicker → título → conteúdo funciona; a etiqueta do critério no canto direito compete com o título quando o título quebra linha.
- **Ênfase:** "TESTE AO VIVO" e "TELA REAL" ajudam a credibilidade ✅.

### Consistência
| Elemento | Problema | Recomendação |
|---|---|---|
| Cores da marca | Deck em azul-petróleo/laranja; app em violeta/azul. As capturas violetas ficam "de outra marca". | Usar os tokens do app no deck (violeta `#4b35d6`, tinta `#141c38`, amarelo `#f7c948`) e o mesmo escudo azul-violeta do app. |
| Logo | Escudo laranja no deck × escudo em gradiente azul-violeta no app. | Mesmo SVG do `App.jsx`. |

### Acessibilidade (contraste calculado)
Todos os textos do deck passam em AA (menor: azul-petróleo no papel, 4,57:1). O "5º" laranja (3,99:1) só passa por ser texto grande (78 px).

### O que funciona
- Separação evidência × hipótese × limite (pedida pelas oficinas e pelo caderno do Ideathon).
- Números verificados com fonte no rodapé; etiqueta do critério de avaliação em cada slide.

## B. App (React, foco no celular 360–375 px)

**Primeira impressão:** visual amigável e coerente (violeta, cartões arredondados, emojis); propósito claro na tela inicial. No celular, porém, a moldura come metade da tela.

### Usabilidade

| Achado | Gravidade | Recomendação |
|---|---|---|
| No celular, faixa do protótipo + topo + barra de etapas ocupam ~430 de 812 px antes do conteúdo (53%). | 🔴 Crítico | Cabeçalho compacto em ≤ 560 px: faixa em 1 linha, topo em 1 linha (avatar sem nome, botões só com ícone), barra de etapas sem rótulos exceto a atual. Meta: conteúdo começa até 300 px. |
| Resposta do Detetive tem ~2.500 px de altura no celular; "O que fazer agora" (a ação) fica depois da tabela, das checagens e do Raio-X. A tabela precisa de rolagem lateral (min-width 560). | 🔴 Crítico | Divulgação progressiva: veredito → resumo → perguntas → O que fazer + alerta; tabela, checagens, Raio-X e fontes num "Ver a investigação". No celular, linhas da tabela viram cartões empilhados. |
| Trilha no celular: os 4 cartões do mapa empilhados empurram a lição para ~700 px. | 🟡 Moderado | Mapa compacto em ≤ 640 px: 4 colunas com número + ícone; nome só no passo atual. |
| Texto "colando com Ctrl+V" aparece no celular. | 🟢 Menor | Em tela de toque: "toque no 📎 para mandar a print". |
| "1 de 3 etapas" ao lado de uma barra com 4 passos confunde. | 🟢 Menor | "1 de 3 etapas para o Selo". |

### Acessibilidade (contraste calculado)
| Par | Razão | Resultado |
|---|---|---|
| Verde `#199455` em branco (progresso do simulador, "Etapa concluída") | 3,88:1 | ❌ falha para texto normal |
| Branco no botão verde `#199455` | 3,88:1 | ❌ falha (texto 16 px) |
| Verde `#199455` em `#e7f8ef` | 3,53:1 | ❌ |
| **Proposta `#137a45`** | 5,39 / 4,89 / 4,95:1 | ✅ AA em branco, verde-claro e fundo |
| Demais pares (texto suave, primária, alerta, atenção, privacidade, chips) | 4,65 a 11,4:1 | ✅ |

Rótulos, alt e nomes de botão: o e2e (`npm run e2e`) já verifica as 6 telas a 360 px e passa 67/67.

### O que funciona
- Linguagem e tom certos para 15 anos; emojis como apoio, não como única informação.
- Estados de carregamento e Plano B offline claros; privacidade explicada na própria tela.
- Alvos de toque ≥ 38–46 px nos botões principais.

## Prioridades
1. **Pitch legível no telão** (plano A).
2. **Detetive escaneável no celular** (plano B, tarefa B4).
3. **Cabeçalho compacto no celular** (plano B, tarefa B2).
4. Verde acessível, mapa da trilha compacto, microtextos (plano B).
