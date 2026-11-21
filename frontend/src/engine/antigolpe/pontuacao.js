// Pontuação: decide nível e padrões a partir dos sinais (VJ-12). Lógica genérica;
// golpes, pesos e limiares vêm de regras.json.

/**
 * @param {Array<{id:string, peso:number}>} sinais encontrados (sem repetição)
 * @param {Array} golpes de regras.json
 * @param {{alto:number, atencao:number, peso_sozinho_atencao:number}} limiares
 */
export function pontuar(sinais, golpes, limiares) {
  const ids = new Set(sinais.map((s) => s.id));
  const pesoDe = Object.fromEntries(sinais.map((s) => [s.id, s.peso]));
  const total = sinais.reduce((soma, s) => soma + s.peso, 0);

  const candidatos = [];
  golpes.forEach((g, ordem) => {
    const todos = g.requer_todos.every((id) => ids.has(id));
    const algum = g.requer_algum.length === 0 || g.requer_algum.some((id) => ids.has(id));
    const envolvidos = [...g.requer_todos, ...g.requer_algum, ...g.reforca].filter((id, i, lista) => ids.has(id) && lista.indexOf(id) === i);
    const pontos = envolvidos.reduce((soma, id) => soma + pesoDe[id], 0);
    if (todos && algum) {
      candidatos.push({ golpe: g, forca: total >= limiares.alto ? "forte" : "parcial", sinais: envolvidos, pontos, ordem });
    } else if (g.requer_todos.length && todos && envolvidos.length >= 2 && total >= limiares.atencao) {
      candidatos.push({ golpe: g, forca: "parcial", sinais: envolvidos, pontos, ordem });
    }
  });
  candidatos.sort((a, b) => (a.forca === b.forca ? 0 : a.forca === "forte" ? -1 : 1) || b.pontos - a.pontos || a.ordem - b.ordem);

  let nivel = "SEM_SINAIS_FORTES";
  if (candidatos.some((c) => c.forca === "forte")) nivel = "ALTO";
  else if (
    candidatos.length ||
    (total >= limiares.atencao && sinais.length >= 2) ||
    sinais.some((s) => s.peso >= limiares.peso_sozinho_atencao)
  )
    nivel = "ATENCAO";

  return { nivel, total, padroes: candidatos };
}
