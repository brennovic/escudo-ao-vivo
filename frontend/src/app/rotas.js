// Rotas por hash, sem biblioteca: #/trilha, #/missao, #/checar, #/guardiao.

export const ROTAS = [
  { id: "trilha", numero: 1, titulo: "Trilha no laboratório", curto: "Trilha", etapa: "trilha" },
  { id: "missao", numero: 2, titulo: "Missão Família", curto: "Missão", etapa: "missao_familia" },
  { id: "checar", numero: 3, titulo: "Posso enviar meus dados?", curto: "Checar", etapa: "checador" },
  { id: "guardiao", numero: 4, titulo: "Guardião", curto: "Guardião", etapa: null },
];

export const ROTA_INICIAL = "trilha";

/** "#/missao" → "missao"; qualquer coisa desconhecida → rota inicial. */
export function lerRota(hash) {
  const id = String(hash ?? "").replace(/^#\/?/, "").split(/[/?#]/)[0].toLowerCase();
  return ROTAS.some((r) => r.id === id) ? id : ROTA_INICIAL;
}

export function hrefDaRota(id) {
  return `#/${id}`;
}

export function rotaVizinha(id, passo) {
  const i = ROTAS.findIndex((r) => r.id === id);
  return ROTAS[i + passo] ?? null;
}
