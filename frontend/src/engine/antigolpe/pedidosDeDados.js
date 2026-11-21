// Pedidos de dados e resposta para "Posso enviar meus dados?" (VJ-12).
// Recebe os sinais já encontrados; não lê o texto de novo.

// sinal → tipo do contrato §4.1 (pedidos_de_dados[].tipo)
const TIPO_POR_SINAL = {
  pede_senha: "senha",
  pede_codigo: "codigo_verificacao",
  pede_dados_cartao: "cartao",
  pede_selfie_documento: "selfie",
  taxa_antecipada: "pagamento_taxa",
  pede_dados_bancarios: "dados_bancarios",
  pede_endereco: "endereco",
};

// Pedidos que nunca devem ser atendidos por mensagem.
const SEMPRE_NAO = new Set(["senha", "codigo_verificacao", "cartao", "pagamento_taxa", "selfie"]);

const NOME_TIPO = {
  senha: "senha",
  codigo_verificacao: "código de verificação",
  cartao: "dados do cartão",
  selfie: "selfie ou foto de documento",
  pagamento_taxa: "pagamento de taxa antes",
  dados_bancarios: "dados da sua conta no banco",
  endereco: "endereço",
  cpf: "CPF",
  rg: "RG",
};

function juntar(lista) {
  if (lista.length <= 1) return lista.join("");
  return `${lista.slice(0, -1).join(", ")} e ${lista.at(-1)}`;
}

/** Converte sinais em pedidos_de_dados (um por tipo, na ordem em que aparecem). */
export function extrairPedidos(sinais) {
  const pedidos = [];
  const vistos = new Set();
  for (const s of sinais) {
    let tipo = TIPO_POR_SINAL[s.id];
    if (s.id === "pede_cpf_rg") tipo = /\b(?:rg|identidade|cnh)\b/i.test(s.trecho) && !/\bcpf\b/i.test(s.trecho) ? "rg" : "cpf";
    if (!tipo || vistos.has(tipo)) continue;
    vistos.add(tipo);
    pedidos.push({ tipo, trecho: s.trecho });
  }
  return pedidos;
}

/**
 * @param {Array<{tipo:string}>} pedidos
 * @param {"ALTO"|"ATENCAO"|"SEM_SINAIS_FORTES"} nivel
 * @param {boolean} pedeDinheiro
 */
export function decidirPossoEnviar(pedidos, nivel, pedeDinheiro) {
  if (!pedidos.length) {
    if (pedeDinheiro && nivel !== "SEM_SINAIS_FORTES") {
      return {
        resposta: "NAO_HA_PEDIDO_DE_DADOS",
        motivo: "A mensagem não pede seus dados, mas pede dinheiro: não pague antes de confirmar por outro canal.",
      };
    }
    return {
      resposta: "NAO_HA_PEDIDO_DE_DADOS",
      motivo: "Não encontrei pedido de dados pessoais nesta mensagem.",
    };
  }
  const tipos = pedidos.map((p) => p.tipo);
  const graves = tipos.filter((t) => SEMPRE_NAO.has(t));
  if (graves.length) {
    return {
      resposta: "NAO",
      motivo: `A mensagem pede ${juntar(graves.map((t) => NOME_TIPO[t]))}. Ninguém sério pede isso por mensagem.`,
    };
  }
  if (nivel === "ALTO") {
    return {
      resposta: "NAO",
      motivo: `A mensagem pede ${juntar(tipos.map((t) => NOME_TIPO[t]))} junto com sinais fortes de golpe.`,
    };
  }
  return {
    resposta: "SO_DEPOIS_DE_CONFIRMAR",
    motivo: `A mensagem pede ${juntar(tipos.map((t) => NOME_TIPO[t]))}. Só envie depois de confirmar quem pede, por outro canal, e se houver uma seleção ou cadastro oficial.`,
  };
}
