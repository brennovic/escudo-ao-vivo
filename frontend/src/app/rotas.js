// Rotas por hash, sem biblioteca:
// #/inicio (tela inicial), #/lab (laboratório dedicado),
// #/trilha, #/missao, #/checar, #/guardiao (jornada) e #/seus-dados (privacidade).

export const ROTAS = [
  { id: "trilha", numero: 1, titulo: "Aprender: Trilha Guiada", curto: "Aprender", icone: "trilha", etapa: "trilha" },
  { id: "missao", numero: 2, titulo: "Proteger: Missão Família", curto: "Proteger", icone: "missao", etapa: "missao_familia" },
];

export const PAGINAS_EXTRAS = [
  { id: "inicio", numero: null, titulo: "Início", curto: "Início", etapa: null },
  { id: "checar", numero: null, titulo: "Checar Agora: Detetive IA", curto: "Detetive IA", etapa: null },
  { id: "lab", numero: null, titulo: "Laboratório Didático de IA", curto: "Laboratório", etapa: null },
  { id: "guardiao", numero: null, titulo: "Selo Guardião", curto: "Selo", etapa: null },
  { id: "seus-dados", numero: null, titulo: "Seus dados", curto: "Seus dados", etapa: null },
];

export const ROTA_INICIAL = "inicio";

const TODAS = [...ROTAS, ...PAGINAS_EXTRAS];

/** "#/missao" → "missao"; qualquer coisa desconhecida → rota inicial. */
export function lerRota(hash) {
  const id = String(hash ?? "").replace(/^#\/?/, "").split(/[/?#]/)[0].toLowerCase();
  return TODAS.some((r) => r.id === id) ? id : ROTA_INICIAL;
}

export function infoDaRota(id) {
  return TODAS.find((r) => r.id === id) ?? PAGINAS_EXTRAS[0];
}

export function ehDaJornada(id) {
  return ROTAS.some((r) => r.id === id);
}

export function hrefDaRota(id) {
  return `#/${id}`;
}

/** Primeira etapa da jornada ainda não feita (se concluir tudo, leva ao Selo Guardião). */
export function proximaRotaPendente(etapasFeitas = []) {
  return ROTAS.find((r) => r.etapa && !etapasFeitas.includes(r.etapa)) ?? infoDaRota("guardiao");
}

export function rotaVizinha(id, passo) {
  const i = ROTAS.findIndex((r) => r.id === id);
  if (i < 0) return null;
  return ROTAS[i + passo] ?? null;
}
