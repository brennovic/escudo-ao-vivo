import { describe, expect, it } from "vitest";
import { analisarMensagem } from "../../engine/antigolpe/index.js";
import { EXEMPLOS, TITULO_ALTO_SEM_DADOS, destacar } from "./ChecadorScreen.jsx";

describe("Tela 3: exemplos de 1 clique", () => {
  const esperado = { familiar: "familiar_em_apuros", emprego: "emprego_dos_sonhos", tarefa: "golpe_da_tarefa" };
  for (const ex of EXEMPLOS) {
    it(`${ex.rotulo} dá ALTO com o padrão certo`, () => {
      const r = analisarMensagem(ex.texto);
      expect(r.nivel).toBe("ALTO");
      expect(r.padroes[0].id).toBe(esperado[ex.id]);
    });
  }

  it("Familiar em Apuros é alto risco sem pedido de dados (título próprio na tela)", () => {
    const r = analisarMensagem(EXEMPLOS[0].texto);
    expect(r.nivel).toBe("ALTO");
    expect(r.posso_enviar.resposta).toBe("NAO_HA_PEDIDO_DE_DADOS");
    expect(TITULO_ALTO_SEM_DADOS.titulo).toMatch(/não envie nada/);
  });

  it("Emprego dos Sonhos responde NÃO para enviar dados", () => {
    expect(analisarMensagem(EXEMPLOS[1].texto).posso_enviar.resposta).toBe("NAO");
  });
});

describe("destacar", () => {
  it("marca os trechos e junta os que se sobrepõem", () => {
    const pedacos = destacar("faz um pix urgente agora", ["pix urgente", "urgente", "não existe"]);
    expect(pedacos).toEqual([
      { texto: "faz um ", marcado: false },
      { texto: "pix urgente", marcado: true },
      { texto: " agora", marcado: false },
    ]);
  });

  it("sem trechos devolve o texto inteiro", () => {
    expect(destacar("oi", [])).toEqual([{ texto: "oi", marcado: false }]);
  });
});
