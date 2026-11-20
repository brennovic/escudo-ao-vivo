// Normalização do texto antes dos detectores da sala de mentoria.
// Cada função devolve uma "visão" do texto feita para um tipo de detector.
// JS puro, sem DOM e sem rede.

// Caracteres invisíveis usados para esconder dados ("98​765…").
const INVISIVEIS = /[­͏؜ᅟᅠ឴឵᠎​-‏‪-‮⁠-⁤⁪-⁯﻿]/g;
// Emoji de tecla: "9️⃣" → "9".
const TECLA = /️?⃣/g;
const SELETOR_VARIANTE = /[︀-️]/g;

/** Só tira caracteres invisíveis (usado no texto que vai para a tela). */
export function limparInvisiveis(texto) {
  return String(texto ?? "").replace(INVISIVEIS, "");
}

/** NFKC (dígitos de largura total, ①, etc.), sem invisíveis, sem emoji de tecla. */
export function limpar(texto) {
  return String(texto ?? "")
    .normalize("NFKC")
    .replace(TECLA, "")
    .replace(SELETOR_VARIANTE, "")
    .replace(INVISIVEIS, "");
}

/** Minúsculas e sem acentos: "Três" → "tres". Mantém o resto. */
export function base(texto) {
  return limpar(texto)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[‐-―−]/g, "-") // travessões e sinal de menos viram "-"
    .replace(/[º°]/g, "o");
}

/**
 * Visão para contatos (e-mail, link, @, chave Pix):
 * "fulano arroba gmail ponto com" → "fulano@gmail.com"; "bit (.) ly" → "bit.ly".
 */
export function paraContato(textoBase) {
  const TLD = "(?=(?:com|br|net|org|edu|gov|ly|me|io|app|xyz|site|online|info)\\b)";
  return textoBase
    .replace(/\s*[([{]\s*(?:arroba|at|@)\s*[)\]}]\s*/g, "@")
    .replace(/\s*\barroba\b\s*/g, "@")
    .replace(/\s*@\s*/g, "@")
    .replace(/\s*[([{]\s*(?:\.|ponto|dot)\s*[)\]}]\s*/g, ".")
    .replace(new RegExp(`\\s*\\b(?:ponto|dot)\\b\\s*${TLD}`, "g"), ".")
    .replace(new RegExp(`(?<=[a-z0-9])\\s*\\.\\s*${TLD}`, "g"), ".");
}

const NUMEROS_POR_EXTENSO = [
  ["zero", "0"], ["um", "1"], ["uma", "1"], ["dois", "2"], ["duas", "2"], ["tres", "3"],
  ["quatro", "4"], ["cinco", "5"], ["seis", "6"], ["meia", "6"], ["sete", "7"],
  ["oito", "8"], ["nove", "9"],
];
const RE_EXTENSO = new RegExp(`\\b(${NUMEROS_POR_EXTENSO.map(([p]) => p).join("|")})\\b`, "g");
const MAPA_EXTENSO = Object.fromEntries(NUMEROS_POR_EXTENSO);

/**
 * Visão para números: "nove oito seis" → "9 8 6"; "9 8 seis" → "9 8 6";
 * letra no meio de dígitos ("98o7", "9l23") vira dígito.
 */
export function paraDigitos(textoContato) {
  return textoContato
    .replace(RE_EXTENSO, (p) => MAPA_EXTENSO[p])
    .replace(/(?<=\d[\s.\-]?)o(?=[\s.\-]?\d)/g, "0")
    .replace(/(?<=\d[\s.\-]?)[li](?=[\s.\-]?\d)/g, "1");
}

const LEET = { 0: "o", 1: "i", 3: "e", 4: "a", 5: "s", 7: "t", "@": "a", $: "s" };

/**
 * Visão para frases-convite: desfaz "z4p", "p.v", "w h a t s", "zaaaap".
 * Não serve para números (troca dígitos por letras).
 */
export function paraFrases(textoBase) {
  return textoBase
    .replace(/[013457@$]/g, (c) => LEET[c])
    .replace(/(?<=[a-z])[.\-_*·|]+(?=[a-z])/g, "")
    .replace(/\b[a-z](?: [a-z]\b){2,}/g, (m) => m.replace(/ /g, ""))
    .replace(/([a-z])\1{2,}/g, "$1")
    .replace(/\s+/g, " ");
}

/** Troca um trecho por espaços do mesmo tamanho (para o próximo detector não repetir). */
export function apagarTrecho(texto, inicio, fim) {
  return texto.slice(0, inicio) + " ".repeat(fim - inicio) + texto.slice(fim);
}
