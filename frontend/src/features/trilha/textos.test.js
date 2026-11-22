// Revisão automática dos textos que vão para a tela (D-21, D-26): nada de "100%",
// "seguro" como garantia, "real"/"autêntico" como veredito ou "detecta deepfake".
import { describe, expect, it } from "vitest";
import microlicao from "../../data/trilha/microlicao.json";
import mentoria from "../../data/mentoria.json";
import oportunidades from "../../data/oportunidades.json";

const PROIBIDAS = [/100\s?%/, /\bseguro\b/i, /\bseguras?\b/i, /\breal\b/i, /\baut[eê]ntic/i, /detecta deepfake/i, /é golpe/i];

function textos(obj) {
  if (typeof obj === "string") return [obj];
  if (Array.isArray(obj)) return obj.flatMap(textos);
  if (obj && typeof obj === "object") {
    // links e fontes são URLs, não texto de tela
    return Object.entries(obj).filter(([k]) => !["link", "fonte"].includes(k)).flatMap(([, v]) => textos(v));
  }
  return [];
}

describe("textos de tela das minhas áreas", () => {
  for (const [nome, dados] of Object.entries({ microlicao, mentoria, oportunidades })) {
    it(`${nome} não usa palavras proibidas`, () => {
      for (const t of textos(dados)) {
        for (const re of PROIBIDAS) expect(t, `"${t}"`).not.toMatch(re);
      }
    });
  }

  it("a microlição tem os 4 cartões combinados e uma verificação com 1 resposta certa", () => {
    expect(microlicao.passos.map((p) => p.id)).toEqual(["exemplos", "treino", "acerta_e_erra", "inconclusivo"]);
    expect(microlicao.verificacao.opcoes.filter((o) => o.correta)).toHaveLength(1);
  });

  it("o mapa tem 4 passos com tempo e os mitos têm explicação", () => {
    expect(microlicao.mapa.map((p) => p.id)).toEqual(["como_funciona", "mito_verdade", "simulador", "teste_real"]);
    for (const p of microlicao.mapa) expect(p.tempo).toMatch(/min/);
    expect(microlicao.mitos).toHaveLength(3);
    for (const m of microlicao.mitos) expect(m.explicacao.startsWith(m.verdade ? "Verdade" : "Mito")).toBe(true);
  });

  it("linguagem curta: no máximo 2 frases por cartão", () => {
    for (const p of microlicao.passos) {
      const frases = p.texto.split(/[.!?](?:\s|$)/).filter((f) => f.trim());
      expect(frases.length, p.id).toBeLessThanOrEqual(2);
    }
  });

  it("normas legais ficam no acordeão para professores, longe dos cartões", () => {
    expect(microlicao.para_professores.normas.join(" ")).toMatch(/CNE\/CP/);
    expect(JSON.stringify(microlicao.passos)).not.toMatch(/CNE|Resolução|pixel/i);
  });
});
