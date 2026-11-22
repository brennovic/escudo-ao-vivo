import regras from "../../data/golpes/regras.json";
import { filtrarMensagem } from "../../engine/mentoria/index.js";

const ALERTA_GENERICO = "⚠️ Alerta preventivo (Veraz Jovem): circulando uma mensagem suspeita. Confirme por outro canal antes de enviar Pix, código ou documento.";

export function gerarAlertaSeguro(resultado) {
  // Reconstrói o alerta só com IDs e textos do catálogo. Trechos colados
  // podem trazer nomes ou outros dados que um filtro de padrões não reconhece.
  const golpe = regras.golpes.find(({ id }) => id === resultado.padroes[0]?.id);
  const ids = new Set(resultado.sinais.map(({ id }) => id));
  const sinais = regras.sinais.filter(({ id }) => ids.has(id)).map(({ rotulo }) => rotulo);
  const acao = regras.acoes.find(({ id }) => id === "confirmar_outro_canal").texto;
  const tipo = golpe ? `possível golpe de ${golpe.nome}` : "uma mensagem com sinais de possível golpe";
  const texto = `⚠️ Alerta preventivo (Veraz Jovem): circulando ${tipo}. Sinais encontrados: ${sinais.join(", ") || "confirme o contexto do pedido"}. O que fazer: ${acao} Nunca envie Pix, código ou documento sem confirmar por outro canal.`;
  return filtrarMensagem(texto).texto_exibido ?? ALERTA_GENERICO;
}
