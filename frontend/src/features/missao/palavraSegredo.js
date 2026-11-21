// Gerador de Palavra-Segredo da família (VJ-14). Nada é guardado: a palavra só aparece na tela
// para a família combinar pessoalmente.

export const FRUTAS = ["Caju", "Cajá", "Buriti", "Bacuri", "Pequi", "Murici", "Umbu", "Mangaba", "Jenipapo", "Pitomba", "Seriguela", "Goiaba"];
export const BICHOS = ["Carcará", "Seriema", "Tatu", "Preá", "Tamanduá", "Cotia", "Jumento", "Sabiá", "Galo-de-campina", "Asa-branca", "Mocó", "Teiú"];
export const LUGARES = ["Parnaíba", "Oeiras", "Picos", "Floriano", "Delta", "Sete Cidades", "Capivara", "Poti", "Pedro II", "Cocal", "Piracuruca", "Amarante"];

function aleatorioSeguro(max) {
  const v = new Uint32Array(1);
  globalThis.crypto.getRandomValues(v);
  return v[0] % max;
}

/**
 * Sorteia duas palavras de listas diferentes (ex.: "Caju Carcará").
 * @param {(max:number)=>number} [aleatorio] injetável para teste; por padrão usa crypto.getRandomValues
 */
export function gerarPalavraSegredo(aleatorio = aleatorioSeguro) {
  const listas = [FRUTAS, BICHOS, LUGARES];
  const primeira = aleatorio(listas.length);
  const segunda = (primeira + 1 + aleatorio(listas.length - 1)) % listas.length;
  const a = listas[primeira][aleatorio(listas[primeira].length)];
  const b = listas[segunda][aleatorio(listas[segunda].length)];
  return `${a} ${b}`;
}
