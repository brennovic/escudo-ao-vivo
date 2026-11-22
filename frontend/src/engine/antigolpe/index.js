// Motor antigolpe do Veraz Jovem (VJ-12), contrato TARGET_ARCHITECTURE §4.1.
// Função pura e síncrona: sem rede, sem localStorage, sem DOM e sem data/hora no resultado.
// A mensagem colada não sai do aparelho e não é guardada.
import regras from "../../data/golpes/regras.json";
import { normalizarComMapa, recortar } from "./normalizar.js";
import { decidirPossoEnviar, extrairPedidos } from "./pedidosDeDados.js";
import { pontuar } from "./pontuacao.js";

export const VERSAO_REGRAS = regras.versao;

export const ROTULOS = {
  ALTO: "Sinais fortes de golpe",
  ATENCAO: "Atenção: confirme antes",
  SEM_SINAIS_FORTES: "Não achei sinais fortes — isso não garante que é seguro",
};

export const AVISO = "Triagem educativa: não prova que é golpe nem garante que é seguro.";

// "nunca peça sua senha", "não precisa mandar pix": o sinal negado não conta.
const NEGACAO_ANTES = /\b(?:nunca|nao|jamais|ninguem|nenhum|nenhuma|sem)\b(?: \S+){0,2} ?$/;

const SINAIS = regras.sinais.map((s) => ({ ...s, regex: s.padroes_regex.map((p) => new RegExp(p, "g")) }));
const ACOES = Object.fromEntries(regras.acoes.map((a) => [a.id, a]));
const NOME_SINAL = Object.fromEntries(regras.sinais.map((s) => [s.id, s.rotulo.toLowerCase()]));

function primeiraOcorrencia(texto, sinal) {
  let melhor = null;
  for (const re of sinal.regex) {
    for (const m of texto.matchAll(re)) {
      if (!m[0]) continue;
      const antes = texto.slice(Math.max(0, m.index - 30), m.index);
      if (NEGACAO_ANTES.test(antes)) continue;
      if (!melhor || m.index < melhor.ini) melhor = { ini: m.index, fim: m.index + m[0].length };
      break;
    }
  }
  return melhor;
}

function detectarSinais(original, contexto) {
  const { texto, mapa } = normalizarComMapa(original);
  const achados = [];
  for (const sinal of SINAIS) {
    const oc = primeiraOcorrencia(texto, sinal);
    if (oc) achados.push({ id: sinal.id, rotulo: sinal.rotulo, trecho: recortar(original, mapa, oc.ini, oc.fim), peso: sinal.peso, _pos: oc.ini });
  }
  if (contexto?.remetente_novo === true && !achados.some((s) => s.id === "numero_novo")) {
    const s = SINAIS.find((x) => x.id === "numero_novo");
    achados.push({ id: s.id, rotulo: s.rotulo, trecho: "(número que não está na sua agenda)", peso: s.peso, _pos: Infinity });
  }
  achados.sort((a, b) => a._pos - b._pos);
  return achados.map(({ _pos, ...s }) => s);
}

function juntar(lista) {
  if (lista.length <= 1) return lista.join("");
  return `${lista.slice(0, -1).join(", ")} e ${lista.at(-1)}`;
}

function montarAcoes(ids) {
  const unicos = ["confirmar_outro_canal", ...ids].filter((id, i, l) => ACOES[id] && l.indexOf(id) === i);
  return unicos.map((id) => ({ id, texto: ACOES[id].texto }));
}

/**
 * Analisa uma mensagem colada pelo usuário.
 * @param {string} texto
 * @param {{canal?: string, remetente_novo?: boolean}} [contexto]
 */
export function analisarMensagem(texto, contexto = {}) {
  const original = typeof texto === "string" ? texto : "";
  const sinais = detectarSinais(original, contexto);
  const { nivel, padroes } = pontuar(sinais, regras.golpes, regras.limiares);
  const pedidos = extrairPedidos(sinais);
  const pedeDinheiro = sinais.some((s) => s.id === "pedido_dinheiro" || s.id === "taxa_antecipada");
  const posso = decidirPossoEnviar(pedidos, nivel, pedeDinheiro);

  const principal = padroes[0]?.golpe;
  let explicacao;
  let acoes;
  let canais;
  if (nivel === "ALTO" && principal) {
    explicacao = principal.explicacao;
    acoes = montarAcoes(principal.acoes);
    canais = [...principal.canais];
  } else if (nivel === "ATENCAO") {
    const nomes = sinais.slice(0, 3).map((s) => NOME_SINAL[s.id]);
    const lembra = principal ? ` Lembra o padrão ${principal.nome}, mas não fecha.` : "";
    explicacao = `Encontrei sinais que pedem cuidado: ${juntar(nomes)}.${lembra} Confirme antes de responder.`;
    acoes = montarAcoes(principal ? principal.acoes : ["nao_pagar_antes", "nao_passar_codigo"]);
    canais = principal ? [...principal.canais] : ["bo_facil"];
  } else {
    explicacao = "Não achei sinais fortes nesta mensagem. Golpes novos podem passar sem alerta: na dúvida, confirme por outro canal.";
    acoes = montarAcoes([]);
    canais = [];
  }

  return {
    versao_regras: VERSAO_REGRAS,
    nivel,
    rotulo: ROTULOS[nivel],
    padroes: padroes.map((p) => ({ id: p.golpe.id, nome: p.golpe.nome, forca: p.forca, sinais: p.sinais })),
    sinais,
    pedidos_de_dados: pedidos,
    posso_enviar: posso,
    explicacao,
    ...(principal?.como_ia_e_usada ? { como_ia_e_usada: principal.como_ia_e_usada } : {}),
    acoes,
    canais,
    aviso: AVISO,
  };
}
