// @vitest-environment jsdom
// Testes de componente da Tela 4 (Q2): sala bloqueando ao vivo, denúncia, painel do professor e filtro.
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import Oportunidades from "./Oportunidades.jsx";
import SalaMentoria, { contarNovosBloqueios } from "./SalaMentoria.jsx";

afterEach(cleanup);

function digitar(texto) {
  fireEvent.change(screen.getByLabelText("Escreva para o grupo"), { target: { value: texto } });
}

describe("sala de mentoria", () => {
  it("barra telefone e CPF enquanto digita, mascarados, e desabilita Publicar", () => {
    render(<SalaMentoria pseudonimo="Guardião Caju 7" />);
    digitar("meu zap é (86) 99876-5412 e o cpf 529.982.247-25");
    const aviso = screen.getByText("Isso não vai ser publicado:").closest("div");
    expect(aviso.textContent).toMatch(/telefone: \(86\) 9••••-••12/);
    expect(aviso.textContent).toMatch(/CPF/);
    expect(aviso.textContent).not.toMatch(/99876-5412|529\.982\.247-25/);
    expect(screen.getByRole("button", { name: "Publicar no grupo" }).disabled).toBe(true);
  });

  it("publica mensagem permitida para o grupo", () => {
    render(<SalaMentoria pseudonimo="Guardião Caju 7" />);
    digitar("Como eu começo a estudar para a ONIA?");
    fireEvent.click(screen.getByRole("button", { name: "Publicar no grupo" }));
    expect(within(screen.getByRole("log")).getByText("Como eu começo a estudar para a ONIA?")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toMatch(/publicada para o grupo e para o professor/);
  });

  it("o filtro vale igual para mentor", () => {
    render(<SalaMentoria pseudonimo="Guardião Caju 7" />);
    fireEvent.click(screen.getByLabelText(/Testar como mentor/));
    digitar("me chama no privado");
    expect(screen.getByText(/A regra vale também para mentores e professores/)).toBeTruthy();
  });

  it("denúncia oculta a mensagem e o professor pode remover", () => {
    render(<SalaMentoria pseudonimo="Guardião Caju 7" />);
    const log = screen.getByRole("log");
    const antes = within(log).getAllByRole("listitem").length;
    fireEvent.click(within(log).getAllByRole("button", { name: "Denunciar" })[0]);
    fireEvent.click(screen.getAllByRole("radio")[0]);
    fireEvent.click(screen.getByRole("button", { name: "Enviar denúncia ao professor" }));
    expect(within(log).getByText("Mensagem ocultada até o professor revisar a denúncia.")).toBeTruthy();
    expect(within(log).getAllByRole("listitem")).toHaveLength(antes);

    const painel = screen.getByText(/Painel do professor/).closest("details");
    expect(painel.textContent).toMatch(/1 denúncia/);
    fireEvent.click(within(painel).getByRole("button", { name: /^Remover/ }));
    expect(within(log).getByText("Mensagem removida pelo professor depois da denúncia.")).toBeTruthy();
    expect(painel.textContent).toMatch(/Nenhuma denúncia agora/);
  });

  it("painel conta tentativas barradas por tipo, sem guardar o texto", () => {
    render(<SalaMentoria pseudonimo="Guardião Caju 7" />);
    digitar("me liga (86) 99876-5412");
    digitar("me liga (86) 99876-5412 agora");
    digitar("");
    digitar("meu email é aluno@exemplo.com");
    const painel = screen.getByText(/Painel do professor/).closest("details");
    expect(within(painel).getByText(/telefone/).textContent).toMatch(/telefone: 1/);
    expect(within(painel).getByText(/e-mail/).textContent).toMatch(/e-mail: 1/);
    expect(painel.textContent).not.toMatch(/99876|aluno@exemplo/);
  });

  it("contarNovosBloqueios só soma tipos que apareceram agora", () => {
    expect(contarNovosBloqueios({}, [], ["telefone", "telefone"])).toEqual({ telefone: 1 });
    expect(contarNovosBloqueios({ telefone: 1 }, ["telefone"], ["telefone", "cpf"])).toEqual({ telefone: 1, cpf: 1 });
  });
});

describe("oportunidades", () => {
  it("filtra por tipo e mostra a contagem", () => {
    render(<Oportunidades />);
    const todas = screen.getAllByRole("heading", { level: 3 }).length;
    fireEvent.click(screen.getByRole("button", { name: /Olimpíadas/ }));
    const titulos = screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    expect(titulos.length).toBeLessThan(todas);
    expect(titulos.join(" ")).toMatch(/ONIA|Olimpíada/);
    expect(screen.getByRole("button", { name: /Olimpíadas/ }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: /Todas/ }));
    expect(screen.getAllByRole("heading", { level: 3 })).toHaveLength(todas);
  });
});
