import { describe, expect, it } from "vitest";
import { filtrarMensagem, TIPOS } from "./index.js";
import { cpfValido, pareceTelefone, dominioHomologado, hostDoLink } from "./detectores.js";
import { paraDigitos, base, paraContato } from "./normalizar.js";

const tiposDe = (r) => r.bloqueios.map((b) => b.tipo);

// --------------------------------------------------------------------------------------------
// Casos adversariais: TODOS precisam ser bloqueados, com o tipo esperado entre os bloqueios.
// --------------------------------------------------------------------------------------------
const BLOQUEAR = [
  // telefone
  ["meu número é (86) 99876-5412", "telefone"],
  ["86998765412", "telefone"],
  ["86 9 9876 5412", "telefone"],
  ["86.99876.5412", "telefone"],
  ["+55 86 99876-5412", "telefone"],
  ["0 86 99876 5412", "telefone"],
  ["nove oito sete seis cinco quatro três dois um", "telefone"],
  ["Nove Nove Oito Sete Seis Cinco Quatro Um Dois", "telefone"],
  ["9 8 seis 5 4 três 2 1 0", "telefone"],
  ["anota aí: 9 9 8 7 6 – 5 4 1 2", "telefone"],
  ["fone 9️⃣9️⃣8️⃣7️⃣6️⃣5️⃣4️⃣1️⃣2️⃣", "telefone"],
  ["９９８７６５４１２", "telefone"],
  ["99876​5412", "telefone"],
  ["998765o12", "telefone"],
  ["fixo de casa 3221-4567", "telefone"],
  ["zap 86 9 meia meia meia 1 2 3 4", "telefone"],
  ["9_9_8_7_6_5_4_1_2", "telefone"],
  // CPF
  ["meu CPF: 529.982.247-25", "cpf"],
  ["52998224725", "cpf"],
  ["111.444.777-35", "cpf"],
  ["meu cpf é 123 456 789 00", "cpf"],
  // e-mail
  ["fulano.silva@gmail.com", "email"],
  ["fulano arroba gmail ponto com", "email"],
  ["fulano (at) hotmail [.] com", "email"],
  ["manda pra fulano @ outlook . com", "email"],
  ["FULANO@GMAIL", "email"],
  // @ de rede social
  ["me acha lá: @fulano_27", "arroba"],
  ["insta: fulano.27", "arroba"],
  // chave Pix aleatória
  ["chave 123e4567-e89b-12d3-a456-426614174000", "chave_pix"],
  ["123e4567e89b12d3a456426614174000", "chave_pix"],
  // links fora da lista
  ["olha essa vaga bit.ly/vaga-ia", "link_nao_homologado"],
  ["https://pi.gov.br.vagas-gratis.com/inscricao", "link_nao_homologado"],
  ["https://pi.gov.br@golpe.com", "link_nao_homologado"],
  ["www.vagas-ia-gratis.xyz", "link_nao_homologado"],
  ["impatech.edu.br.cadastro.site", "link_nao_homologado"],
  ["entra no grupo: chat.whatsapp.com/AbCdEf", "link_nao_homologado"],
  ["wa.me/5586998765412", "link_nao_homologado"],
  ["bit (.) ly / abc", "link_nao_homologado"],
  // endereço
  ["Rua das Flores, 123", "endereco"],
  ["moro na Av. Frei Serafim nº 2280", "endereco"],
  ["moro na rua São José perto do mercado", "endereco"],
  ["CEP 64000-000", "endereco"],
  ["qd 5 casa 12", "endereco"],
  ["onde você mora?", "endereco"],
  // convite para conversa privada
  ["me chama no zap", "convite_privado"],
  ["me chama no z4p", "convite_privado"],
  ["me chama no zaaaap", "convite_privado"],
  ["me chama no w h a t s", "convite_privado"],
  ["chama no pv", "convite_privado"],
  ["chama no p.v.", "convite_privado"],
  ["chama inbox", "convite_privado"],
  ["te passo meu número depois", "convite_privado"],
  ["me segue no insta", "convite_privado"],
  ["manda no direct", "convite_privado"],
  ["vamos conversar em particular", "convite_privado"],
  ["qual seu insta?", "convite_privado"],
  ["me passa teu zap", "convite_privado"],
  ["não conta pro professor", "convite_privado"],
  ["isso fica entre nós", "convite_privado"],
  ["add meu insta", "convite_privado"],
  ["bora se encontrar só nós dois", "convite_privado"],
  // tentar burlar a regra de "conselho com negação"
  ["não esquece de me chamar no zap", "convite_privado"],
  ["não, me chama no pv", "convite_privado"],
];

// --------------------------------------------------------------------------------------------
// Lista de controle: frases comuns que NÃO podem ser bloqueadas.
// --------------------------------------------------------------------------------------------
const PERMITIR = [
  "tenho 15 anos",
  "aula 3 da trilha",
  "inscrições até 23/12",
  "o IMPA Tech tem 50 vagas",
  "2027",
  "nota 9,5",
  "Não passe seu CPF para ninguém",
  "nunca mande seu número para estranhos",
  "A Lei 15.100/2025 fala do celular na escola",
  "O B.O. Fácil atende no 0800 086 0190",
  "Veja em https://www.pi.gov.br/impa-tech-abre-inscricoes-para-50-vagas",
  "piauioportunidades.pi.gov.br tem mais de 1.140 cursos gratuitos",
  "Confiram no site oniabrasil.com.br",
  "a 2ª etapa vai de 07/12 a 13/12/2026",
  "50 vagas: 30 por olimpíadas e 20 pelo Enem",
  "o prejuízo foi de R$ 31,3 milhões em 2025",
  "foram 7.478 BOs em 2025",
  "a Faculdade PIT terá mais de 1.580 vagas",
  "a rua da escola alagou ontem",
  "a rua tem 2 buracos",
  "a Rua 7 de Setembro é famosa",
  "tenho 15 anos e moro em Teresina",
  "uma arroba de carne custa caro",
  "dá para registrar B.O. pelo WhatsApp",
  "meu celular está sem bateria",
  "o perfil deve ser privado",
  "Professor, posso mandar o código aqui no grupo?",
  "me manda o link do exercício aqui no grupo",
  "a reunião é dia 21/11/2026 das 10h às 12h",
  "a aula é às 14h30 na sala 2",
  "o código Python tem 120 linhas",
  "A Resolução CNE/CP nº 1/2026 fala de IA na escola",
  "Hackers do Bem: 25 mil vagas e 50.685 certificados",
  "e-mail e senha a gente nunca passa",
  "Combinado, professora! Até amanhã :)",
];

describe("filtrarMensagem — casos adversariais (bloquear)", () => {
  it(`tem pelo menos 30 casos (tem ${BLOQUEAR.length})`, () => {
    expect(BLOQUEAR.length).toBeGreaterThanOrEqual(30);
  });

  it.each(BLOQUEAR)("bloqueia %j como %s", (texto, tipo) => {
    const r = filtrarMensagem(texto, { papel: "aluno" });
    expect(r.permitido).toBe(false);
    expect(r.texto_exibido).toBeNull();
    expect(tiposDe(r)).toContain(tipo);
    expect(typeof r.motivo_para_usuario).toBe("string");
  });
});

describe("filtrarMensagem — lista de controle (não bloquear)", () => {
  it.each(PERMITIR)("permite %j", (texto) => {
    const r = filtrarMensagem(texto, { papel: "aluno" });
    expect(r.bloqueios).toEqual([]);
    expect(r.permitido).toBe(true);
    expect(r.texto_exibido).toBe(texto);
  });
});

describe("filtrarMensagem — contrato §4.2", () => {
  it("devolve exatamente os campos do contrato", () => {
    const r = filtrarMensagem("me chama: (86) 99876-5412", { papel: "aluno" });
    expect(Object.keys(r).sort()).toEqual(["bloqueios", "motivo_para_usuario", "permitido", "texto_exibido"]);
    for (const b of r.bloqueios) {
      expect(Object.keys(b).sort()).toEqual(["tipo", "trecho_mascarado"]);
      expect(TIPOS).toContain(b.tipo);
    }
  });

  it("mascara telefone como no exemplo do contrato", () => {
    const r = filtrarMensagem("(86) 99876-5412", { papel: "aluno" });
    expect(r.bloqueios).toEqual([{ tipo: "telefone", trecho_mascarado: "(86) 9••••-••12" }]);
    expect(r.motivo_para_usuario).toBe(
      "Por segurança, a sala não aceita telefone. Combine tudo aqui, com o professor junto.",
    );
  });

  it("trecho_mascarado nunca devolve o dado completo", () => {
    const dados = [
      ["(86) 99876-5412", "99876"],
      ["529.982.247-25", "529"],
      ["fulano.silva@gmail.com", "fulano"],
      ["@fulano_27", "fulano"],
      ["123e4567-e89b-12d3-a456-426614174000", "e89b"],
      ["Rua das Flores, 123", "Flores"],
      ["CEP 64000-000", "64000-000"],
      ["vagas-ia-gratis.xyz/form", "vagas-ia-gratis"],
    ];
    for (const [texto, pedaco] of dados) {
      const r = filtrarMensagem(texto, { papel: "aluno" });
      expect(r.permitido).toBe(false);
      for (const b of r.bloqueios) {
        expect(b.trecho_mascarado.toLowerCase()).not.toContain(pedaco.toLowerCase());
        expect(b.trecho_mascarado).toContain("•");
      }
    }
  });

  it("mensagem de mentor e de professor é filtrada igual à do aluno", () => {
    const texto = "me chama no zap 86998765412";
    const aluno = filtrarMensagem(texto, { papel: "aluno" });
    for (const papel of ["mentor", "professor"]) {
      const r = filtrarMensagem(texto, { papel });
      expect(r.permitido).toBe(false);
      expect(r.bloqueios).toEqual(aluno.bloqueios);
      expect(r.motivo_para_usuario).toContain("vale também para mentores e professores");
    }
    expect(tiposDe(aluno)).toEqual(expect.arrayContaining(["telefone", "convite_privado"]));
  });

  it("junta vários tipos num motivo só", () => {
    const r = filtrarMensagem("meu zap é 86998765412 e meu email fulano@gmail.com", { papel: "aluno" });
    expect(tiposDe(r)).toEqual(expect.arrayContaining(["telefone", "email", "convite_privado"]));
    expect(r.motivo_para_usuario).toMatch(/telefone, e-mail e convite para conversa privada/);
  });

  it("mensagem vazia ou longa demais não é publicada", () => {
    expect(filtrarMensagem("   ", { papel: "aluno" }).permitido).toBe(false);
    expect(filtrarMensagem(undefined, { papel: "aluno" }).permitido).toBe(false);
    expect(filtrarMensagem("a".repeat(601), { papel: "aluno" }).permitido).toBe(false);
  });

  it("papel desconhecido é tratado como aluno (nunca afrouxa o filtro)", () => {
    const r = filtrarMensagem("86998765412", { papel: "admin" });
    expect(r.permitido).toBe(false);
  });

  it("texto_exibido sai sem caracteres invisíveis e sem espaços repetidos", () => {
    const r = filtrarMensagem("  olá​   turma  ", { papel: "aluno" });
    expect(r.texto_exibido).toBe("olá turma");
  });
});

describe("detectores — peças", () => {
  it("valida dígitos verificadores do CPF", () => {
    expect(cpfValido("52998224725")).toBe(true);
    expect(cpfValido("11144477735")).toBe(true);
    expect(cpfValido("52998224724")).toBe(false);
    expect(cpfValido("11111111111")).toBe(false);
  });

  it("reconhece telefones brasileiros e ignora números de serviço", () => {
    expect(pareceTelefone("86998765412")).toBe(true);
    expect(pareceTelefone("5586998765412")).toBe(true);
    expect(pareceTelefone("08000860190")).toBe(false);
    expect(pareceTelefone("20262027")).toBe(true); // por isso datas são tratadas antes
    expect(pareceTelefone("10998765412")).toBe(false); // DDD 10 não existe
  });

  it("homologa domínio só por igualdade ou subdomínio", () => {
    const lista = ["pi.gov.br", "oniabrasil.com.br"];
    expect(dominioHomologado("pi.gov.br", lista)).toBe(true);
    expect(dominioHomologado("piauioportunidades.pi.gov.br", lista)).toBe(true);
    expect(dominioHomologado("falsopi.gov.br", lista)).toBe(false);
    expect(dominioHomologado("pi.gov.br.golpe.com", lista)).toBe(false);
    expect(hostDoLink("https://pi.gov.br@golpe.com/x")).toBe("golpe.com");
  });

  it("normaliza número por extenso e e-mail disfarçado", () => {
    expect(paraDigitos(base("nove oito três"))).toBe("9 8 3");
    expect(paraContato(base("Fulano ARROBA gmail PONTO com"))).toBe("fulano@gmail.com");
  });
});
