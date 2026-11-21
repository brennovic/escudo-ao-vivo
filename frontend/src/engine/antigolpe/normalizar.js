// Normalização do texto para o motor antigolpe (VJ-12).
// O motor procura sinais no texto normalizado, mas mostra ao usuário o trecho ORIGINAL:
// por isso cada caractere normalizado guarda de onde veio (mapa de posições).

const INVISIVEIS = /[­͏؜ᅟᅠ឴឵᠎​-‏‪-‮⁠-⁤︎️﻿]/;
const ACENTOS = /[̀-ͯ]/g;
const LETRA = /[a-z]/;

// Leetspeak só entre letras ("p1x" → "pix"); "R$ 50" e "100%" ficam como estão.
const LEET = { 0: "o", 1: "i", 3: "e", 4: "a", 5: "s", 7: "t", "@": "a", $: "s", "!": "i" };

// Abreviações comuns no WhatsApp.
const ABREVIACOES = {
  vc: "voce",
  vcs: "voces",
  pq: "porque",
  q: "que",
  n: "nao",
  hj: "hoje",
  tb: "tambem",
  tbm: "tambem",
  msg: "mensagem",
  cel: "celular",
  zap: "whatsapp",
  wpp: "whatsapp",
  whats: "whatsapp",
  pfv: "por favor",
  pfvr: "por favor",
  agr: "agora",
  dps: "depois",
  td: "tudo",
  eh: "e",
  to: "estou",
  ta: "esta",
};

// Números por extenso → dígitos ("um/uma" ficam: "faz um pix" precisa continuar legível).
const NUMEROS = {
  dois: "2",
  duas: "2",
  tres: "3",
  quatro: "4",
  cinco: "5",
  seis: "6",
  sete: "7",
  oito: "8",
  nove: "9",
  dez: "10",
  vinte: "20",
  trinta: "30",
  cinquenta: "50",
  cem: "100",
  duzentos: "200",
  trezentos: "300",
  quinhentos: "500",
  mil: "1000",
};

function substituir(texto, mapa, regex, troca) {
  let saida = "";
  const novoMapa = [];
  let ultimo = 0;
  for (const m of texto.matchAll(regex)) {
    const ini = m.index;
    const fim = ini + m[0].length;
    for (let k = ultimo; k < ini; k++) {
      saida += texto[k];
      novoMapa.push(mapa[k]);
    }
    const nova = troca(m[0]);
    const origem = [mapa[ini][0], mapa[fim - 1][1]];
    for (let k = 0; k < nova.length; k++) {
      saida += nova[k];
      novoMapa.push(origem);
    }
    ultimo = fim;
  }
  for (let k = ultimo; k < texto.length; k++) {
    saida += texto[k];
    novoMapa.push(mapa[k]);
  }
  return { texto: saida, mapa: novoMapa };
}

/**
 * Minúsculas, sem acento, sem caracteres invisíveis, leetspeak desfeito, abreviações
 * expandidas, números por extenso em dígitos e espaços colapsados.
 * @returns {{ texto: string, mapa: Array<[number, number]> }} mapa[i] = [início, fim) no original
 */
export function normalizarComMapa(original) {
  const bruto = typeof original === "string" ? original : "";
  let texto = "";
  let mapa = [];
  let pos = 0;
  for (const ch of bruto) {
    const ini = pos;
    pos += ch.length;
    if (INVISIVEIS.test(ch)) continue;
    const n = ch.normalize("NFKC").normalize("NFD").replace(ACENTOS, "").toLowerCase();
    for (let k = 0; k < n.length; k++) {
      texto += n[k];
      mapa.push([ini, pos]);
    }
  }

  // leetspeak entre letras
  const chars = texto.split("");
  for (let k = 1; k < chars.length - 1; k++) {
    const troca = LEET[chars[k]];
    if (troca && LETRA.test(chars[k - 1]) && LETRA.test(chars[k + 1])) chars[k] = troca;
  }
  texto = chars.join("");

  // espaços colapsados (quebras de linha viram ". " para não juntar frases)
  ({ texto, mapa } = substituir(texto, mapa, /\s*\n\s*/g, () => ". "));
  ({ texto, mapa } = substituir(texto, mapa, /\s+/g, () => " "));

  const abrev = new RegExp(`\\b(?:${Object.keys(ABREVIACOES).join("|")})\\b`, "g");
  ({ texto, mapa } = substituir(texto, mapa, abrev, (p) => ABREVIACOES[p]));
  const nums = new RegExp(`\\b(?:${Object.keys(NUMEROS).join("|")})\\b`, "g");
  ({ texto, mapa } = substituir(texto, mapa, nums, (p) => NUMEROS[p]));

  // tira espaço do começo e do fim sem perder o mapa
  let ini = 0;
  let fim = texto.length;
  while (ini < fim && texto[ini] === " ") ini++;
  while (fim > ini && texto[fim - 1] === " ") fim--;
  return { texto: texto.slice(ini, fim), mapa: mapa.slice(ini, fim) };
}

export function normalizar(original) {
  return normalizarComMapa(original).texto;
}

const PALAVRA = /[\p{L}\p{N}]/u;
const TAMANHO_MAXIMO_TRECHO = 90;

/** Recorta do texto original o trecho que corresponde a [ini, fim) do texto normalizado. */
export function recortar(original, mapa, ini, fim) {
  if (!mapa.length || fim <= ini) return "";
  let a = mapa[ini][0];
  let b = mapa[fim - 1][1];
  while (a > 0 && PALAVRA.test(original[a - 1])) a--;
  while (b < original.length && PALAVRA.test(original[b])) b++;
  let trecho = original.slice(a, b).replace(/\s+/g, " ").trim();
  if (trecho.length > TAMANHO_MAXIMO_TRECHO) trecho = `${trecho.slice(0, TAMANHO_MAXIMO_TRECHO - 1).trimEnd()}…`;
  return trecho;
}
