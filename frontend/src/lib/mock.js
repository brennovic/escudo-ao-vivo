// Veredito falso para ensaiar o pitch sem depender do backend (use ?demo=1 na URL).
const SCENARIOS = {
  analyzing: { status: "analyzing", risk: 0.1, reasons: [] },
  safe:      { status: "safe", risk: 0.08, reasons: [] },
  warning:   { status: "warning", risk: 0.48, reasons: ["Borda da mandíbula mais borrada que o normal"] },
  deepfake:  { status: "deepfake", risk: 0.87,
               reasons: ["Piscadas muito abaixo do normal (1/min)", "Borda da mandíbula borrada", "Pele lisa demais"] },
};

export const DEMO_KEYS = Object.keys(SCENARIOS);
export const mockVerdict = (name) => {
  const scenario = SCENARIOS[name];
  const grid = Array.from({ length: 16 }, (_, y) => Array.from({ length: 16 }, (_, x) =>
    x >= 5 && x < 11 && y >= 4 && y < 12 ? scenario.risk : 0));
  return { type: "result", latency_ms: 42, metrics: { mock: true }, ...scenario,
    heatmap: { grid, signals: {}, regions: [], size: 16, rect: [0, 0, 1, 1],
      method: "simulado_mock", calibrated: false, notice: "Mapa simulado; suspeita não comprova manipulação." } };
};
