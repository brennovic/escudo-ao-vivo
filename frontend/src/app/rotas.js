// Rotas por hash, sem biblioteca:
// #/inicio (tela inicial), #/lab (laboratório dedicado),
// #/trilha, #/missao, #/checar, #/guardiao (jornada) e #/seus-dados (privacidade).

export const ROTAS = [
  { id: "trilha", numero: 1, titulo: "Trilha no laboratório", curto: "Trilha", etapa: "trilha" },
  { id: "missao", numero: 2, titulo: "Missão Família", curto: "Missão", etapa: "missao_familia" },
  { id: "checar", numero: 3, titulo: "Posso enviar meus dados?", curto: "Checar", etapa: "checador" },
  { id: "guardiao", numero: 4, titulo: "Guardião", curto: "Guardião", etapa: null },
];

export const PAGINAS_EXTRAS = [
  { id: "inicio", numero: null, titulo: "Início", curto: "Início", etapa: null },
  { id: "lab", numero: null, titulo: "Laboratório Didático de IA", curto: "Laboratório", etapa: null },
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

export function rotaVizinha(id, passo) {
  const i = ROTAS.findIndex((r) => r.id === id);
  if (i < 0) return null;
  return ROTAS[i + passo] ?? null;
}
