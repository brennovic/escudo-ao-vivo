import { describe, expect, it } from "vitest";
import {
  CHAVE_STORAGE, carregarProgresso, concluirEtapa, gerarPseudonimo, pseudonimoValido,
  salvarProgresso, sanearProgresso, seloLiberado, apagarProgresso,
} from "./progresso";
import { lerRota, rotaVizinha } from "./rotas";

function storageFalso(inicial = {}) {
  const dados = { ...inicial };
  return {
    dados,
    getItem: (k) => (k in dados ? dados[k] : null),
    setItem: (k, v) => { dados[k] = String(v); },
    removeItem: (k) => { delete dados[k]; },
  };
}

const storageQuebrado = {
  getItem() { throw new Error("SecurityError"); },
  setItem() { throw new Error("QuotaExceededError"); },
  removeItem() { throw new Error("SecurityError"); },
};

describe("progresso da jornada", () => {
  it("gera pseudônimo no formato combinado", () => {
    for (let i = 0; i < 50; i++) expect(pseudonimoValido(gerarPseudonimo())).toBe(true);
    expect(gerarPseudonimo(() => 0)).toBe("Guardião Carnaúba 1");
  });

  it("recusa pseudônimo que não foi gerado pelo app (ex.: nome real)", () => {
    expect(pseudonimoValido("Maria da Silva")).toBe(false);
    expect(pseudonimoValido("Guardião Carnaúba 27 (86) 99999-1234")).toBe(false);
    expect(sanearProgresso({ pseudonimo: "Maria da Silva" }).pseudonimo).not.toBe("Maria da Silva");
  });

  it("salva só ids de etapa e pseudônimo, descartando qualquer outro campo", () => {
    const s = storageFalso();
    salvarProgresso(
      { etapas: ["trilha", "inventada"], pseudonimo: "Guardião Buriti 7", nome: "Fulano", cpf: "123", municipio: "Teresina" },
      s,
    );
    expect(JSON.parse(s.dados[CHAVE_STORAGE])).toEqual({ etapas: ["trilha"], pseudonimo: "Guardião Buriti 7" });
  });

  it("carrega o que foi salvo e sobrevive a JSON corrompido", () => {
    const s = storageFalso({ [CHAVE_STORAGE]: JSON.stringify({ etapas: ["checador", "trilha"], pseudonimo: "Guardião Pequi 3" }) });
    expect(carregarProgresso(s)).toEqual({ etapas: ["trilha", "checador"], pseudonimo: "Guardião Pequi 3" });
    const ruim = storageFalso({ [CHAVE_STORAGE]: "{não é json" });
    expect(carregarProgresso(ruim).etapas).toEqual([]);
  });

  it("não quebra sem localStorage (modo privado / bloqueado)", () => {
    expect(carregarProgresso(storageQuebrado).etapas).toEqual([]);
    expect(salvarProgresso({ etapas: [], pseudonimo: "Guardião Ipê 1" }, storageQuebrado)).toBe(false);
    expect(apagarProgresso(storageQuebrado)).toBe(false);
    expect(carregarProgresso(null).etapas).toEqual([]);
  });

  it("concluirEtapa é imutável, ignora id desconhecido e libera o selo com as 3 etapas", () => {
    const p0 = { etapas: [], pseudonimo: "Guardião Caju 9" };
    const p1 = concluirEtapa(p0, "checador");
    expect(p0.etapas).toEqual([]);
    expect(p1.etapas).toEqual(["checador"]);
    expect(concluirEtapa(p1, "hack")).toBe(p1);
    const p3 = concluirEtapa(concluirEtapa(p1, "missao_familia"), "trilha");
    expect(p3.etapas).toEqual(["trilha", "missao_familia", "checador"]);
    expect(seloLiberado(p1)).toBe(false);
    expect(seloLiberado(p3)).toBe(true);
  });
});

describe("rotas por hash", () => {
  it("lê as 4 rotas e cai na tela inicial quando não conhece", () => {
    expect(lerRota("#/trilha")).toBe("trilha");
    expect(lerRota("#/missao")).toBe("missao");
    expect(lerRota("#/checar")).toBe("checar");
    expect(lerRota("#/GUARDIAO")).toBe("guardiao");
    expect(lerRota("#/guardiao?x=1")).toBe("guardiao");
    expect(lerRota("")).toBe("inicio");
    expect(lerRota("#/dm")).toBe("inicio"); // não existe rota de mensagem privada
  });

  it("sabe a etapa anterior e a próxima", () => {
    expect(rotaVizinha("trilha", -1)).toBeNull();
    expect(rotaVizinha("trilha", 1).id).toBe("checar");
    expect(rotaVizinha("guardiao", 1)).toBeNull();
  });
});
