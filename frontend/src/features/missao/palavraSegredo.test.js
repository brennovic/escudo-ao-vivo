import { describe, expect, it } from "vitest";
import { BICHOS, FRUTAS, LUGARES, gerarPalavraSegredo } from "./palavraSegredo.js";

const TODAS = new Set([...FRUTAS, ...BICHOS, ...LUGARES]);

function partes(palavra) {
  // "Sete Cidades" e "Pedro II" têm espaço: acha o par pelas listas
  for (const a of TODAS) if (palavra.startsWith(`${a} `) && TODAS.has(palavra.slice(a.length + 1))) return [a, palavra.slice(a.length + 1)];
  return null;
}

describe("palavraSegredo", () => {
  it("gera duas palavras de listas diferentes", () => {
    for (let i = 0; i < 200; i++) {
      const p = partes(gerarPalavraSegredo());
      expect(p).not.toBeNull();
      const lista = (x) => [FRUTAS, BICHOS, LUGARES].findIndex((l) => l.includes(x));
      expect(lista(p[0])).not.toBe(lista(p[1]));
    }
  });

  it("aceita sorteio injetado (determinístico no teste)", () => {
    expect(gerarPalavraSegredo(() => 0)).toBe("Caju Carcará");
  });

  it("varia entre sorteios", () => {
    const vistas = new Set(Array.from({ length: 50 }, () => gerarPalavraSegredo()));
    expect(vistas.size).toBeGreaterThan(10);
  });
});
