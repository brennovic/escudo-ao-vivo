"""Textos pedagógicos do laboratório didático de IA (Veraz Jovem).

Regras éticas obrigatórias:
- Apenas 3 estados: INDICIOS, SEM_INDICIOS_SUFICIENTES, INCONCLUSIVO.
- Linguagem acessível para um aluno de 15 anos.
- Nunca usar "autêntico", "100%", "seguro", "com certeza", "é golpe" nem declarar
  que o vídeo é "real" ou "falso" como fato.
- Sempre orientar ações práticas fora da tela: confirmar por outro canal e usar
  a Palavra-Segredo da família.
"""
from __future__ import annotations

from dataclasses import dataclass

AVISO_FIXO = "Laboratório didático. Nenhuma IA prova que um vídeo é real ou falso."

ACOES_BASE: tuple[str, ...] = (
    "Desconfie de pedidos urgentes de dinheiro ou dados, mesmo quando o rosto e a voz parecem conhecidos.",
    "Confirme por outro canal: ligue para o número antigo da pessoa ou fale com ela pessoalmente.",
    "Use a Palavra-Segredo combinada com a sua família antes de fazer qualquer transferência ou enviar documentos.",
)


@dataclass(frozen=True)
class TextoPedagogico:
    titulo: str
    mensagem_pedagogica: str
    o_que_fazer: tuple[str, ...]


TEXTOS_POR_ESTADO: dict[str, TextoPedagogico] = {
    "INDICIOS": TextoPedagogico(
        titulo="Indícios de manipulação",
        mensagem_pedagogica=(
            "A IA encontrou padrões visuais parecidos com os de vídeos manipulados que ela estudou "
            "no treino. Isso é um sinal de alerta, não uma prova definitiva: detectores também podem "
            "errar dependendo da câmera, da luz ou da edição do vídeo."
        ),
        o_que_fazer=(
            "Pare antes de responder, clicar em links ou transferir qualquer valor.",
            "Confirme por outro canal: ligue para o número antigo da pessoa ou pergunte a alguém próximo.",
            "Peça a Palavra-Segredo da família para confirmar quem está do outro lado.",
        ),
    ),
    "SEM_INDICIOS_SUFICIENTES": TextoPedagogico(
        titulo="Sem indícios suficientes",
        mensagem_pedagogica=(
            "A IA não encontrou sinais fortes de manipulação nos quadros analisados. "
            "Atenção: isso não garante que o vídeo não foi alterado — técnicas novas e edições bem "
            "feitas podem passar despercebidas por qualquer detector."
        ),
        o_que_fazer=(
            "Não confie só no resultado da IA quando houver pedido de Pix, senha, foto de documento ou pressa.",
            "Confirme por outro canal: ligue para o número que você já conhece ou converse pessoalmente.",
            "Use a Palavra-Segredo da família se alguém pedir ajuda financeira ou dados pessoais.",
        ),
    ),
}


TEXTOS_INCONCLUSIVO: dict[str, TextoPedagogico] = {
    "modelo_indisponivel": TextoPedagogico(
        titulo="Inconclusivo",
        mensagem_pedagogica=(
            "O modelo de IA não está disponível ou não passou na verificação de integridade agora. "
            "Sem o modelo verificado, o laboratório não chuta um palpite — dizer inconclusivo é a "
            "escolha mais honesta."
        ),
        o_que_fazer=ACOES_BASE,
    ),
    "sem_rosto": TextoPedagogico(
        titulo="Inconclusivo",
        mensagem_pedagogica=(
            "A IA não conseguiu localizar um rosto nítido na maioria dos quadros enviados. "
            "Sem enxergar o rosto, o detector não tem pistas suficientes e evita dar um palpite no escuro."
        ),
        o_que_fazer=ACOES_BASE,
    ),
    "rosto_pequeno": TextoPedagogico(
        titulo="Inconclusivo",
        mensagem_pedagogica=(
            "O rosto apareceu pequeno demais na imagem. Quando sobram poucos pixels no rosto, "
            "os detalhes finos desaparecem e a IA não consegue avaliar se houve manipulação."
        ),
        o_que_fazer=ACOES_BASE,
    ),
    "baixa_qualidade": TextoPedagogico(
        titulo="Inconclusivo",
        mensagem_pedagogica=(
            "A imagem perdeu nitidez ou contraste por causa de desfoque, iluminação extrema ou compressão. "
            "Sem esses detalhes, a IA não tem como saber o que aconteceu e o certo é dizer inconclusivo."
        ),
        o_que_fazer=ACOES_BASE,
    ),
    "faixa_de_incerteza": TextoPedagogico(
        titulo="Inconclusivo",
        mensagem_pedagogica=(
            "A pontuação da IA ficou no meio do caminho, perto demais da dúvida. "
            "Quando o modelo não encontra evidência clara para um lado nem para o outro, o correto é "
            "assumir a incerteza em vez de chutar."
        ),
        o_que_fazer=ACOES_BASE,
    ),
    "quadros_discordantes": TextoPedagogico(
        titulo="Inconclusivo",
        mensagem_pedagogica=(
            "A IA deu notas muito diferentes entre quadros do mesmo vídeo. "
            "Essa instabilidade mostra que pequenas mudanças de ângulo, luz ou compressão confundem o modelo."
        ),
        o_que_fazer=ACOES_BASE,
    ),
    "erro_inferencia": TextoPedagogico(
        titulo="Inconclusivo",
        mensagem_pedagogica=(
            "Ocorreu uma falha técnica durante a análise da IA. Em vez de inventar um resultado, "
            "o laboratório interrompeu a avaliação e marcou como inconclusivo."
        ),
        o_que_fazer=ACOES_BASE,
    ),
}


TEXTO_COMPRESSAO_FORTE = TextoPedagogico(
    titulo="Inconclusivo",
    mensagem_pedagogica=(
        "Depois da compressão forte — parecida com a de vídeos reenviados no WhatsApp — a imagem "
        "perdeu os detalhes que a IA usa para comparar texturas. Ela não tem como saber, e o certo "
        "é dizer isso."
    ),
    o_que_fazer=ACOES_BASE,
)


def obter_texto_pedagogico(
    estado: str,
    motivo: str | None = None,
    transformacao: str | None = None,
) -> TextoPedagogico:
    """Retorna título, mensagem pedagógica e ações para o estado e motivo informados."""
    if estado == "INCONCLUSIVO":
        if motivo == "baixa_qualidade" and transformacao == "compressao_forte":
            return TEXTO_COMPRESSAO_FORTE
        if motivo in TEXTOS_INCONCLUSIVO:
            return TEXTOS_INCONCLUSIVO[motivo]
        return TEXTOS_INCONCLUSIVO["erro_inferencia"]

    if estado in TEXTOS_POR_ESTADO:
        return TEXTOS_POR_ESTADO[estado]

    return TEXTOS_INCONCLUSIVO["erro_inferencia"]
