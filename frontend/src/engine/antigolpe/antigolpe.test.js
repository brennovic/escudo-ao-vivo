import { describe, expect, it } from "vitest";
import casos from "../../data/golpes/casos_teste.json";
import canaisJson from "../../data/golpes/canais.json";
import quiz from "../../data/golpes/quiz.json";
import regras from "../../data/golpes/regras.json";
import { AVISO, ROTULOS, VERSAO_REGRAS, analisarMensagem } from "./index.js";
import { normalizar, normalizarComMapa, recortar } from "./normalizar.js";

const P0 = ["familiar_em_apuros", "falsa_central", "falso_advogado", "falso_vendedor", "emprego_dos_sonhos", "golpe_da_tarefa"];
const NIVEIS = ["ALTO", "ATENCAO", "SEM_SINAIS_FORTES"];
const RESPOSTAS = ["NAO", "SO_DEPOIS_DE_CONFIRMAR", "NAO_HA_PEDIDO_DE_DADOS"];
const TIPOS_PEDIDO = ["cpf", "rg", "selfie", "senha", "codigo_verificacao", "dados_bancarios", "cartao", "pagamento_taxa", "endereco"];

// Tira as frases negadas permitidas ("não garante que é seguro", "não prova que é golpe").
function semNegacoesPermitidas(texto) {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/(?:nao|nem) (?:garante|garantem) que (?:e|seja) seguro/g, "")
    .replace(/nao prova que (?:e|seja) golpe/g, "");
}

describe("casos_teste.json", () => {
  for (const caso of casos) {
    it(`${caso.id}: ${caso.esperado.nivel}`, () => {
      const r = analisarMensagem(caso.texto);
      expect(r.nivel, JSON.stringify(r.sinais.map((s) => s.id))).toBe(caso.esperado.nivel);
      if (caso.esperado.padrao) expect(r.padroes[0]?.id).toBe(caso.esperado.padrao);
      if (caso.esperado.posso_enviar) expect(r.posso_enviar.resposta).toBe(caso.esperado.posso_enviar);
    });
  }

  it("tem ≥ 5 positivos e ≥ 5 negativos por golpe P0", () => {
    for (const g of P0) {
      expect(casos.filter((c) => c.golpe === g && c.tipo === "positivo").length, g).toBeGreaterThanOrEqual(5);
      expect(casos.filter((c) => c.golpe === g && c.tipo === "negativo").length, g).toBeGreaterThanOrEqual(5);
    }
  });

  it("nenhuma mensagem legítima dá ALTO", () => {
    for (const c of casos.filter((x) => x.tipo === "negativo")) expect(analisarMensagem(c.texto).nivel, c.id).not.toBe("ALTO");
  });

  it("casos são fictícios: sem telefone, CPF ou e-mail", () => {
    for (const c of casos) {
      expect(c.texto, c.id).not.toMatch(/\(?\d{2}\)?\s?9?\d{4}-?\d{4}/);
      expect(c.texto, c.id).not.toMatch(/\d{3}\.\d{3}\.\d{3}-\d{2}/);
      expect(c.texto, c.id).not.toMatch(/\S+@\S+\.\S+/);
    }
  });
});

describe("contrato §4.1", () => {
  const r = analisarMensagem("Oi mãe, troquei de número. Faz um pix de 300 urgente?");

  it("tem todos os campos e tipos certos", () => {
    expect(Object.keys(r).sort()).toEqual(
      ["acoes", "aviso", "canais", "como_ia_e_usada", "explicacao", "nivel", "padroes", "pedidos_de_dados", "posso_enviar", "rotulo", "sinais", "versao_regras"].sort(),
    );
    expect(r.versao_regras).toBe(VERSAO_REGRAS);
    expect(NIVEIS).toContain(r.nivel);
    expect(r.rotulo).toBe(ROTULOS[r.nivel]);
    expect(r.aviso).toBe(AVISO);
    expect(RESPOSTAS).toContain(r.posso_enviar.resposta);
    expect(typeof r.posso_enviar.motivo).toBe("string");
    for (const s of r.sinais) expect(Object.keys(s).sort()).toEqual(["id", "peso", "rotulo", "trecho"]);
    for (const p of r.padroes) expect(Object.keys(p).sort()).toEqual(["forca", "id", "nome", "sinais"]);
    for (const a of r.acoes) expect(Object.keys(a).sort()).toEqual(["id", "texto"]);
  });

  it("toda conclusão cita sinais com o trecho do texto original", () => {
    expect(r.sinais.length).toBeGreaterThan(0);
    for (const s of r.sinais) expect("Oi mãe, troquei de número. Faz um pix de 300 urgente?").toContain(s.trecho);
    expect(r.padroes[0].sinais.length).toBeGreaterThan(0);
  });

  it("a primeira ação é sempre confirmar por outro canal", () => {
    for (const c of casos) expect(analisarMensagem(c.texto).acoes[0].id, c.id).toBe("confirmar_outro_canal");
  });

  it("pedidos_de_dados usa só os tipos do contrato", () => {
    for (const c of casos) for (const p of analisarMensagem(c.texto).pedidos_de_dados) expect(TIPOS_PEDIDO).toContain(p.tipo);
  });

  it("canais citados existem em canais.json", () => {
    const ids = new Set(canaisJson.canais.map((c) => c.id));
    for (const c of casos) for (const id of analisarMensagem(c.texto).canais) expect(ids.has(id), id).toBe(true);
  });

  it("é determinística e não altera a entrada", () => {
    const texto = "Central de segurança: informe a senha do cartão";
    expect(analisarMensagem(texto)).toEqual(analisarMensagem(texto));
    expect(JSON.stringify(analisarMensagem(texto))).not.toMatch(/20\d\d-\d\d-\d\dT/);
  });

  it("texto vazio, nulo ou não-texto dá SEM_SINAIS_FORTES sem erro", () => {
    for (const t of ["", "   ", null, undefined, 42, {}]) {
      const x = analisarMensagem(t);
      expect(x.nivel).toBe("SEM_SINAIS_FORTES");
      expect(x.posso_enviar.resposta).toBe("NAO_HA_PEDIDO_DE_DADOS");
    }
  });

  it("contexto.remetente_novo conta como número novo", () => {
    const x = analisarMensagem("Oi mãe, me faz um pix de 200?", { remetente_novo: true, canal: "whatsapp" });
    expect(x.nivel).toBe("ALTO");
    expect(x.padroes[0].id).toBe("familiar_em_apuros");
  });
});

describe("linguagem (D-21)", () => {
  it('nenhum texto de saída diz "é seguro", "é golpe", "100%" ou "autêntico"', () => {
    for (const c of casos) {
      const txt = semNegacoesPermitidas(JSON.stringify(analisarMensagem(c.texto)));
      expect(txt, c.id).not.toMatch(/\bseguro\b/);
      expect(txt, c.id).not.toMatch(/\be golpe\b/);
      expect(txt, c.id).not.toMatch(/100 ?%/);
      expect(txt, c.id).not.toMatch(/autentic/);
    }
  });

  it("textos de regras, canais e quiz seguem a mesma regra", () => {
    const tudo = semNegacoesPermitidas(JSON.stringify({ regras, canais: canaisJson.canais.map(({ fonte, ...c }) => c), quiz }));
    expect(tudo).not.toMatch(/\bseguro\b/);
    expect(tudo).not.toMatch(/\be golpe\b/);
    expect(tudo).not.toMatch(/100 ?%/);
  });
});

describe("regras.json (esquema)", () => {
  const idsSinais = new Set(regras.sinais.map((s) => s.id));
  const idsAcoes = new Set(regras.acoes.map((a) => a.id));
  const idsCanais = new Set(canaisJson.canais.map((c) => c.id));

  it("toda regex compila e todo sinal tem rótulo e peso", () => {
    for (const s of regras.sinais) {
      expect(s.rotulo, s.id).toBeTruthy();
      expect(s.peso, s.id).toBeGreaterThan(0);
      expect(s.padroes_regex.length, s.id).toBeGreaterThan(0);
      for (const p of s.padroes_regex) expect(() => new RegExp(p, "g"), `${s.id}: ${p}`).not.toThrow();
    }
  });

  it("os 6 golpes P0 existem, com explicação, ações e canais válidos", () => {
    expect(regras.golpes.map((g) => g.id).sort()).toEqual([...P0].sort());
    for (const g of regras.golpes) {
      for (const id of [...g.requer_todos, ...g.requer_algum, ...g.reforca]) expect(idsSinais.has(id), `${g.id}→${id}`).toBe(true);
      expect(g.explicacao.length, g.id).toBeGreaterThan(30);
      expect(g.acoes.length, g.id).toBeGreaterThan(0);
      for (const a of g.acoes) expect(idsAcoes.has(a), `${g.id}→${a}`).toBe(true);
      for (const c of g.canais) expect(idsCanais.has(c), `${g.id}→${c}`).toBe(true);
    }
  });

  it("canais têm fonte oficial e data de verificação", () => {
    for (const c of canaisJson.canais) {
      expect(c.fonte, c.id).toMatch(/^https:\/\//);
      expect(c.verificado_em, c.id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it("quiz tem 4 cenários com exatamente uma alternativa certa", () => {
    expect(quiz.cenarios.map((c) => c.id)).toEqual(["familiar_em_apuros", "emprego_dos_sonhos", "golpe_da_tarefa", "audio_clonado"]);
    for (const c of quiz.cenarios) {
      expect(c.opcoes.filter((o) => o.correta).length, c.id).toBe(1);
      for (const o of c.opcoes) expect(o.feedback.length, `${c.id}/${o.id}`).toBeGreaterThan(10);
    }
  });
});

describe("normalizar", () => {
  it("tira acento, desfaz leetspeak e abreviações", () => {
    expect(normalizar("Faz um P1X pra mim, VC é minha mãe")).toBe("faz um pix pra mim, voce e minha mae");
    expect(normalizar("me manda​ cinco   reais hj")).toBe("me manda 5 reais hoje");
  });

  it("recorta o trecho original mesmo depois das trocas", () => {
    const original = "Oi, faz um P1X urgênte";
    const { texto, mapa } = normalizarComMapa(original);
    const ini = texto.indexOf("pix");
    expect(recortar(original, mapa, ini, ini + 3)).toBe("P1X");
    const u = texto.indexOf("urgente");
    expect(recortar(original, mapa, u, u + 7)).toBe("urgênte");
  });
});

it("propaga a explicação de IA do padrão principal quando identificado", () => {
  for (const golpe of regras.golpes) {
    const caso = casos.find((c) => c.esperado.padrao === golpe.id);
    expect(golpe.como_ia_e_usada).toMatch(/\S/);
    expect(analisarMensagem(caso.texto).como_ia_e_usada).toBe(golpe.como_ia_e_usada);
  }
  expect(analisarMensagem("Oi! Tudo bem?")).not.toHaveProperty("como_ia_e_usada");
});
