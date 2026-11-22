// @vitest-environment jsdom
// Trilha Guiada 2.0: mapa de 4 passos, cartões, glossário clicável e Mito ou Verdade.
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import TrilhaScreen from "./TrilhaScreen.jsx";
import { dividirPorTermos } from "./Glossario.jsx";

beforeEach(() => {
  window.scrollTo = vi.fn();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("glossário", () => {
  it("acha os termos sem diferenciar maiúsculas", () => {
    const pedacos = dividirPorTermos("Cuidado com deepfake e Phishing.", { Deepfake: "x", Phishing: "y" });
    expect(pedacos.filter((p) => p.termo).map((p) => p.termo)).toEqual(["Deepfake", "Phishing"]);
  });
});

describe("TrilhaScreen", () => {
  it("mostra o mapa de 4 passos com tempo e o primeiro cartão curto", () => {
    render(<TrilhaScreen onConcluir={() => {}} concluida={false} />);
    const passos = screen.getByRole("navigation", { name: "Mapa da trilha" }).querySelectorAll("li");
    expect(passos).toHaveLength(4);
    expect(passos[0].textContent).toMatch(/2 min/);
    expect(screen.getByRole("heading", { name: "1. Ela aprende com exemplos" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Complete os passos 1 a 3" }).disabled).toBe(true);
  });

  it("mostra o passo atual em uma linha (usada no celular)", () => {
    render(<TrilhaScreen onConcluir={() => {}} concluida={false} />);
    expect(screen.getByText("Passo 1 · Como a IA funciona · ⏱ 2 min")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Mito ou Verdade\?/ }));
    expect(screen.getByText("Passo 2 · Mito ou Verdade? · ⏱ 1 min")).toBeTruthy();
  });

  it("glossário abre balão de 1 linha ao tocar no termo", () => {
    render(<TrilhaScreen onConcluir={() => {}} concluida={false} />);
    for (let i = 0; i < 2; i++) fireEvent.click(screen.getByRole("button", { name: "Próximo cartão →" }));
    const termo = screen.getByRole("button", { name: "Deepfake" });
    fireEvent.click(termo);
    expect(termo.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("status").textContent).toMatch(/montados por IA/);
  });

  it("cartões → antes e depois → verificação certa marca o passo 1", () => {
    render(<TrilhaScreen onConcluir={() => {}} concluida={false} />);
    for (let i = 0; i < 4; i++) fireEvent.click(screen.getByRole("button", { name: "Próximo cartão →" }));
    expect(screen.getByRole("heading", { name: "Antes e depois da IA nos golpes" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Testar o que aprendi →" }));
    fireEvent.click(screen.getByLabelText(/Ligar para o número antigo dele/));
    fireEvent.click(screen.getByRole("button", { name: "Verificar resposta →" }));
    expect(screen.getByText("1 de 4 passos")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Ir para Mito ou Verdade →" }));
    expect(screen.getByRole("heading", { name: /Mito ou Verdade\?/ })).toBeTruthy();
  });

  it("Mito ou Verdade: virar as 3 cartas libera o simulador", () => {
    render(<TrilhaScreen onConcluir={() => {}} concluida={false} />);
    fireEvent.click(screen.getByRole("button", { name: /Mito ou Verdade\?/ }));
    const cartas = screen.getAllByRole("button", { pressed: false }).filter((b) => b.className.includes("mito"));
    expect(cartas).toHaveLength(3);
    cartas.forEach((c) => fireEvent.click(c));
    expect(screen.getAllByText("❌ Mito")).toHaveLength(2);
    expect(screen.getByText("✅ Verdade")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Ir para o Simulador →" }).disabled).toBe(false);
  });

  it("normas legais ficam no acordeão 'Para professores e pais'", () => {
    render(<TrilhaScreen onConcluir={() => {}} concluida={false} />);
    const acordeao = screen.getByText(/Para professores e pais/).closest("details");
    expect(acordeao.open).toBe(false);
    expect(acordeao.textContent).toMatch(/CNE\/CP/);
  });
});
