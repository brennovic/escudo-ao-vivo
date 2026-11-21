import { describe, expect, it } from "vitest";
import { POLITICA_CSP } from "../../vite.config.js";

const diretiva = (nome) => POLITICA_CSP.split(";").map((d) => d.trim()).find((d) => d.startsWith(`${nome} `)) ?? "";

describe("política de segurança de conteúdo (Q5)", () => {
  it("não libera eval de JavaScript nem script inline", () => {
    const script = diretiva("script-src");
    expect(script).toContain("'self'");
    expect(script).toContain("'wasm-unsafe-eval'");
    expect(script.replace("'wasm-unsafe-eval'", "")).not.toMatch(/unsafe-eval|unsafe-inline|\*/);
  });

  it("só conversa com o próprio site e com o laboratório local", () => {
    const fontes = diretiva("connect-src").split(/\s+/).slice(1);
    for (const f of fontes) expect(f).toMatch(/^'self'$|^http:\/\/(?:127\.0\.0\.1|localhost):8000$/);
  });

  it("bloqueia plugins, troca de base e envio de formulário para fora", () => {
    expect(diretiva("object-src")).toBe("object-src 'none'");
    expect(diretiva("base-uri")).toBe("base-uri 'none'");
    expect(diretiva("form-action")).toBe("form-action 'none'");
    expect(diretiva("default-src")).toBe("default-src 'self'");
  });
});
