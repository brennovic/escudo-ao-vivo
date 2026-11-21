import { describe, expect, it } from "vitest";
import {
  CHAVE_PREFERENCIAS, aplicarPreferencias, apagarPreferencias, carregarPreferencias, lerDadosDoAparelho,
  salvarPreferencias, sanearPreferencias,
} from "./preferencias.js";

function memoria(inicial = {}) {
  const dados = new Map(Object.entries(inicial));
  return {
    get length() { return dados.size; },
    key: (i) => [...dados.keys()][i] ?? null,
    getItem: (k) => (dados.has(k) ? dados.get(k) : null),
    setItem: (k, v) => dados.set(k, String(v)),
    removeItem: (k) => dados.delete(k),
    dados,
  };
}

describe("preferências de leitura", () => {
  it("saneia valores estranhos para o padrão", () => {
    expect(sanearPreferencias({ letra: 7, contraste: "sim", nome: "Ana" })).toEqual({ letra: 0, contraste: false });
    expect(sanearPreferencias({ letra: 2, contraste: true })).toEqual({ letra: 2, contraste: true });
    expect(sanearPreferencias(null)).toEqual({ letra: 0, contraste: false });
  });

  it("salva só o que reconhece e remove a chave quando volta ao padrão", () => {
    const s = memoria();
    salvarPreferencias({ letra: 1, contraste: true, extra: "x" }, s);
    expect(JSON.parse(s.getItem(CHAVE_PREFERENCIAS))).toEqual({ letra: 1, contraste: true });
    expect(carregarPreferencias(s)).toEqual({ letra: 1, contraste: true });
    salvarPreferencias({ letra: 0, contraste: false }, s);
    expect(s.getItem(CHAVE_PREFERENCIAS)).toBeNull();
  });

  it("não quebra com storage bloqueado ou JSON inválido", () => {
    const quebrado = { getItem: () => { throw new Error("bloqueado"); }, setItem: () => { throw new Error("cheio"); }, removeItem: () => {} };
    expect(carregarPreferencias(quebrado)).toEqual({ letra: 0, contraste: false });
    expect(salvarPreferencias({ letra: 1 }, quebrado)).toBe(false);
    expect(carregarPreferencias(memoria({ [CHAVE_PREFERENCIAS]: "{nao json" }))).toEqual({ letra: 0, contraste: false });
    expect(() => apagarPreferencias(null)).not.toThrow();
  });

  it("aplica e remove os atributos no elemento raiz", () => {
    const raiz = { dataset: {} };
    aplicarPreferencias({ letra: 2, contraste: true }, raiz);
    expect(raiz.dataset).toEqual({ letra: "maior", contraste: "alto" });
    aplicarPreferencias({ letra: 0, contraste: false }, raiz);
    expect(raiz.dataset).toEqual({});
  });

  it("lista só as chaves do Veraz Jovem guardadas no aparelho", () => {
    const s = memoria({ "veraz-jovem:progresso:v1": '{"etapas":["trilha"]}', "outro-site": "x" });
    const dados = lerDadosDoAparelho(s);
    expect(dados.map((d) => d.chave)).toEqual(["veraz-jovem:progresso:v1"]);
    expect(dados[0].valor).toContain('"trilha"');
  });
});
