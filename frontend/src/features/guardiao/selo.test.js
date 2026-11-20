import { describe, expect, it } from "vitest";
import { gerarSelo, seloEmTexto, CONTEXTO_OB3 } from "./selo.js";
import oportunidades from "../../data/oportunidades.json";
import mentoria from "../../data/mentoria.json";

const completo = { etapas: ["trilha", "missao_familia", "checador"], pseudonimo: "Guardião Carnaúba 27" };
const fixo = { agora: new Date("2026-11-21T15:00:00Z"), gerarId: () => "00000000-0000-4000-8000-000000000000" };

describe("selo Guardião (formato Open Badges 3.0, sem assinatura)", () => {
  it("só sai com as 3 etapas e município da lista", () => {
    expect(gerarSelo({ progresso: { ...completo, etapas: ["trilha"] }, municipio: "Teresina", ...fixo })).toBeNull();
    expect(gerarSelo({ progresso: completo, municipio: "Rua das Flores, 123", ...fixo })).toBeNull();
    expect(gerarSelo({ progresso: { ...completo, pseudonimo: "Maria Souza" }, municipio: "Teresina", ...fixo })).toBeNull();
    expect(gerarSelo({ progresso: completo, municipio: "Picos", ...fixo })).not.toBeNull();
  });

  it("tem a forma de uma OpenBadgeCredential e nenhuma assinatura", () => {
    const s = gerarSelo({ progresso: completo, municipio: "Picos", ...fixo });
    expect(s["@context"]).toEqual(CONTEXTO_OB3);
    expect(s.type).toEqual(["VerifiableCredential", "OpenBadgeCredential"]);
    expect(s.id).toBe("urn:uuid:00000000-0000-4000-8000-000000000000");
    expect(s.validFrom).toBe("2026-11-21T15:00:00.000Z");
    expect(s.credentialSubject.type).toEqual(["AchievementSubject"]);
    expect(s.credentialSubject.achievement.type).toEqual(["Achievement"]);
    expect(s.credentialSubject.conquistas).toEqual(["trilha", "missao_familia", "checador"]);
    expect(s.proof).toBeUndefined();
    expect(s.description).toMatch(/sem assinatura/);
  });

  it("o sujeito só tem pseudônimo, município e conquistas (nenhum dado pessoal)", () => {
    const s = gerarSelo({ progresso: completo, municipio: "Picos", ...fixo });
    const chaves = Object.keys(s.credentialSubject).sort();
    expect(chaves).toEqual(["achievement", "conquistas", "id", "municipio", "pseudonimo", "type"]);
    expect(seloEmTexto(s)).not.toMatch(/cpf|telefone|email|e-mail|foto|nascimento/i);
  });
});

describe("dados da Tela 4", () => {
  it("oportunidades seguem o contrato §4.4 e só usam os programas verificados", () => {
    const ids = oportunidades.map((o) => o.id).sort();
    expect(ids).toEqual(["faculdade_pit", "hackers_do_bem", "impa_tech", "onia", "piaui_oportunidades"]);
    for (const o of oportunidades) {
      for (const campo of ["id", "nome", "orgao", "tipo", "publico", "custo", "prazo", "link", "fonte", "verificado_em"]) {
        expect(o[campo], `${o.id}.${campo}`).toBeTruthy();
      }
      expect(o.link).toMatch(/^https:\/\//);
      expect(o.fonte).toMatch(/^https:\/\//);
      expect(o.verificado_em).toBe("2026-11-20");
      // D-26: valores que FONTES_VERIFICADAS manda NÃO usar
      expect(JSON.stringify(o)).not.toMatch(/1\.147|16\+|130 mil|9,3%/);
    }
  });

  it("salas da mentoria: em grupo, professor visível, sem mensagem privada, tudo rotulado exemplo", () => {
    expect(mentoria.salas.length).toBeGreaterThanOrEqual(2);
    for (const sala of mentoria.salas) {
      expect(sala.professor_visivel).toBe(true);
      expect(sala.mensagens_privadas).toBe(false);
      expect(sala.instituicao_ancora).toMatch(/^Exemplo/);
      for (const m of sala.mentores) expect(m.pseudonimo).toMatch(/Exemplo/);
      expect(sala.professor.pseudonimo).toMatch(/Exemplo/);
    }
  });
});
