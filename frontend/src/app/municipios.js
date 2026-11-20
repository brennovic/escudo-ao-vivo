// Lista curta de municípios do Piauí para o selo (o aluno escolhe; não digita localização).
// Inclui os 14 municípios das novas unidades da Faculdade PIT (FONTES_VERIFICADAS §4).
const LISTA = [
  "Água Branca", "Altos", "Amarante", "Baixa Grande do Ribeiro", "Barras", "Batalha", "Bom Jesus",
  "Campo Maior", "Canto do Buriti", "Castelo do Piauí", "Cocal", "Corrente", "Curimatá",
  "Elesbão Veloso", "Esperantina", "Floriano", "Guadalupe", "José de Freitas", "Luís Correia",
  "Miguel Alves", "Oeiras", "Parnaíba", "Paulistana", "Pedro II", "Picos", "Piracuruca", "Piripiri",
  "São Raimundo Nonato", "Simões", "Simplício Mendes", "Teresina", "União", "Uruçuí", "Valença do Piauí",
];

export const OUTRO_MUNICIPIO = "Outro município do Piauí";
export const MUNICIPIOS = [...LISTA.sort((a, b) => a.localeCompare(b, "pt-BR")), OUTRO_MUNICIPIO];

export function municipioValido(nome) {
  return MUNICIPIOS.includes(nome);
}
