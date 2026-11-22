import { describe, expect, it } from "vitest";
import { ROTAS, ehDaJornada, infoDaRota, lerRota, proximaRotaPendente, rotaVizinha } from "./rotas.js";

describe("rotas extras", () => {
  it("#/seus-dados é reconhecida, mas fica fora da jornada", () => {
    expect(lerRota("#/seus-dados")).toBe("seus-dados");
    expect(ehDaJornada("seus-dados")).toBe(false);
    expect(infoDaRota("seus-dados").titulo).toBe("Seus dados");
    expect(rotaVizinha("seus-dados", 1)).toBeNull();
  });

  it("rota desconhecida cai na tela inicial", () => {
    expect(lerRota("#/admin")).toBe("inicio");
    expect(infoDaRota("nada").id).toBe("inicio");
  });
});

describe("jornada em 3 verbos", () => {
  it("segue Aprender → Checar → Proteger → Selo", () => {
    expect(ROTAS.map((r) => r.curto)).toEqual(["Aprender", "Checar", "Proteger", "Selo"]);
    expect(rotaVizinha("trilha", 1).id).toBe("checar");
  });

  it("'Continuar de onde parei' vai para a primeira etapa pendente", () => {
    expect(proximaRotaPendente([]).id).toBe("trilha");
    expect(proximaRotaPendente(["trilha"]).id).toBe("checar");
    expect(proximaRotaPendente(["trilha", "checador"]).id).toBe("missao");
    expect(proximaRotaPendente(["trilha", "checador", "missao_familia"]).id).toBe("guardiao");
  });
});
