// Contraste WCAG dos tokens de cor do tema (AA: 4,5:1 para texto normal).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("./tema.css", import.meta.url), "utf8");
const token = (nome) => css.match(new RegExp(`--${nome}:\\s*(#[0-9a-fA-F]{6})`))[1];
const lum = (h) => {
  const c = [1, 3, 5]
    .map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
    .map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const razao = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);

describe("contraste dos tokens (WCAG AA)", () => {
  it("verde de sucesso passa em branco, no fundo verde-claro e no fundo da página", () => {
    const ok = token("cor-ok");
    for (const fundo of ["#ffffff", token("cor-ok-fundo"), token("cor-fundo")]) {
      expect(razao(ok, fundo), `${ok} em ${fundo}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("texto suave e primária passam no fundo da página", () => {
    expect(razao(token("cor-texto-suave"), token("cor-fundo"))).toBeGreaterThanOrEqual(4.5);
    expect(razao(token("cor-primaria"), "#ffffff")).toBeGreaterThanOrEqual(4.5);
  });
});
