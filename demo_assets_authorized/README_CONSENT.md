# Termo de Consentimento e Registro de Amostras Autorizadas — Veraz Jovem

> **Regra ética (D-20 / Regulamento 1.3.2):** o laboratório didático de IA do **Veraz Jovem** **não usa câmera ao vivo e não aceita upload**. Ele utiliza exclusivamente amostras audiovisuais curtas de **integrantes adultos da equipe**, mediante consentimento escrito abaixo. **É proibido incluir celebridades, menores de idade ou terceiros.**

Os arquivos de mídia (`.mp4`) ficam **fora do Git** (`.gitignore` ignora `demo_assets_authorized/*`, mantendo apenas este `README_CONSENT.md`).

---

## 1. Catálogo de amostras esperadas

Coloque os arquivos abaixo na pasta `demo_assets_authorized/` no notebook da demonstração. O backend (`GET /api/v1/lab/amostras`) expõe apenas as amostras cujo arquivo exista localmente e serve a mídia em `/lab-media/<arquivo>`.

<!-- CATALOGO_AMOSTRAS_INICIO -->
```json
[
  {
    "id": "brenno_real_01",
    "titulo": "Vídeo real (Brenno, autorizado)",
    "origem": "real",
    "arquivo_nome": "brenno_real_01.mp4",
    "consentimento": "README_CONSENT.md#brenno_real_01"
  },
  {
    "id": "brenno_manipulado_01",
    "titulo": "Vídeo manipulado (Brenno, autorizado)",
    "origem": "manipulado",
    "arquivo_nome": "brenno_manipulado_01.mp4",
    "consentimento": "README_CONSENT.md#brenno_manipulado_01"
  }
]
```
<!-- CATALOGO_AMOSTRAS_FIM -->

---

## 2. Descrição das amostras

### `brenno_real_01`
- **Pessoa retratada (maior de 18 anos):** `[PREENCHER: Nome completo de Brenno — integrante da equipe]`
- **Arquivo local (fora do Git):** `demo_assets_authorized/brenno_real_01.mp4`
- **Especificação recomendada:** 5 a 10 segundos, rosto frontal centralizado, boa iluminação, resolução 720p (sem filtros de beleza).
- **Origem:** Gravação original feita pelo próprio integrante em dispositivo local.

### `brenno_manipulado_01`
- **Pessoa retratada (maior de 18 anos):** `[PREENCHER: Nome completo de Brenno — mesmo integrante]`
- **Arquivo local (fora do Git):** `demo_assets_authorized/brenno_manipulado_01.mp4`
- **Como foi produzida a versão manipulada:** `[PREENCHER: ferramenta local de código aberto utilizada, versão e parâmetros — ex.: troca facial ou reenactment local sem envio a serviços de terceiros e sem uso de rostos de celebridades/terceiros]`

---

## 3. Termo de consentimento escrito (preencher e assinar antes da demo)

Eu, **`[PREENCHER: Nome completo]`**, maior de 18 anos, integrante da equipe do projeto **Veraz Jovem**, declaro para os devidos fins que autorizo, de forma livre, informada e gratuita, o uso da minha imagem nas amostras listadas na Seção 1 (`brenno_real_01` e `brenno_manipulado_01`) sob as seguintes condições:

1. **Finalidade:** uso estritamente **didático e demonstrativo** no laboratório de IA do protótipo **Veraz Jovem**, durante o **Ideathon Campus Weekend Piauí 2026** (21–22/11/2026), para demonstrar como um detector visual funciona e por que ele retorna *inconclusivo* quando a imagem perde qualidade.
2. **Onde pode ser exibido:** localmente no notebook da equipe durante testes, mentorias, avaliação da banca e eventuais capturas estáticas rotuladas no deck de apresentação do evento. **Os arquivos de vídeo não serão versionados no GitHub nem publicados em redes sociais.**
3. **Prazo de vigência:** válido durante o evento e sua fase de avaliação (até 30/12/2026), podendo ser revogado a qualquer momento mediante solicitação simples, com exclusão imediata dos arquivos locais.
4. **Privacidade:** nenhuma amostra é enviada para servidores externos; todo processamento ocorre localmente em `127.0.0.1` e nenhum quadro analisado é gravado em disco.

- **Local e data:** Teresina (PI), `[PREENCHER: 20 ou 21/11/2026]`
- **Assinatura (ou confirmação nominal com data/hora):** `[PREENCHER E ASSINAR]`
