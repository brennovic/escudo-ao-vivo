import { describe, expect, it } from "vitest";
import { ehDaJornada, infoDaRota, lerRota, rotaVizinha } from "./rotas.js";

describe("rotas extras", () => {
  it("#/seus-dados é reconhecida, mas fica fora da jornada", () => {
    expect(lerRota("#/seus-dados")).toBe("seus-dados");
    expect(ehDaJornada("seus-dados")).toBe(false);
    expect(infoDaRota("seus-dados").titulo).toBe("Seus dados");
    expect(rotaVizinha("seus-dados", 1)).toBeNull();
  });

  it("rota desconhecida cai na Trilha", () => {
    expect(lerRota("#/admin")).toBe("trilha");
    expect(infoDaRota("nada").id).toBe("trilha");
  });
});
