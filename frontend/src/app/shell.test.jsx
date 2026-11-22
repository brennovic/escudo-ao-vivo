// @vitest-environment jsdom
// Testes de componente do shell (Q2): navegação por hash, foco no título, selo e "Apagar".
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "../App.jsx";
import { CHAVE_STORAGE } from "./progresso.js";

async function irPara(rota) {
  await act(async () => {
    window.location.hash = `#/${rota}`;
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  });
}

beforeEach(() => {
  localStorage.clear();
  window.location.hash = "#/trilha";
  // O laboratório tenta falar com 127.0.0.1:8000: aqui ele fica "indisponível" (Plano B).
  vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("sem servidor no teste"))));
  window.scrollTo = vi.fn();
  // jsdom não tem canvas; o laboratório só precisa saber que não há.
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("shell", () => {
  it("abre na Trilha com faixa de protótipo e 4 etapas", () => {
    render(<App />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveProperty("textContent", "Aprender: Trilha Guiada");
    expect(screen.getByRole("navigation", { name: "Mapa da trilha" }).querySelectorAll("li")).toHaveLength(4);
    expect(screen.getByRole("note").textContent).toMatch(/Protótipo do Ideathon/);
    const etapas = screen.getByRole("navigation", { name: "Etapas da jornada" }).querySelectorAll("li");
    expect(etapas).toHaveLength(4);
  });

  it("troca de tela pelo hash e leva o foco ao título", async () => {
    render(<App />);
    await irPara("seus-dados");
    const h1 = screen.getByRole("heading", { level: 1 });
    expect(h1.textContent).toBe("Seus dados");
    expect(document.activeElement).toBe(h1);
    expect(document.title).toBe("Seus dados · Veraz Jovem");
    expect(screen.queryByRole("navigation", { name: "Navegar entre etapas" })).toBeNull();
  });

  it("carrega as telas do Cadu pelo import.meta.glob", async () => {
    render(<App />);
    await irPara("checar");
    expect(await screen.findByLabelText("Mensagem para o Detetive")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: /Checagem Rápida Offline/ }));
    expect(await screen.findByLabelText("Mensagem recebida")).toBeTruthy();
    await irPara("missao");
    expect(await screen.findByRole("button", { name: "Missão cumprida" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "2. Círculo de Confiança" })).toBeTruthy();
  });

  it("a tela inicial mostra 'Continuar de onde parei' para a próxima etapa pendente", async () => {
    localStorage.setItem(CHAVE_STORAGE, JSON.stringify({ etapas: ["trilha"], pseudonimo: "Guardião Caju 7" }));
    render(<App />);
    await irPara("inicio");
    const botao = screen.getByRole("link", { name: /Continuar de onde parei/ });
    expect(botao.getAttribute("href")).toBe("#/checar");
    expect(screen.getByText(/1 de 3 etapas para o Selo/)).toBeTruthy();
  });

  it("sem as 3 etapas, o Guardião mostra como conseguir o selo", async () => {
    render(<App />);
    await irPara("guardiao");
    expect(screen.getByRole("heading", { name: "Como conseguir o selo Guardião" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Sala de mentoria em grupo" })).toBeNull();
  });

  it("com as 3 etapas, libera selo, sala e oportunidades", async () => {
    localStorage.setItem(CHAVE_STORAGE, JSON.stringify({ etapas: ["trilha", "missao_familia", "checador"], pseudonimo: "Guardião Caju 7" }));
    render(<App />);
    await irPara("guardiao");
    expect(screen.getByRole("heading", { name: "Seu selo Guardião" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Sala de mentoria em grupo" })).toBeTruthy();
    expect(screen.getByText("Jornada completa: o selo Guardião está liberado.")).toBeTruthy();
  });

  it("guarda só etapas e pseudônimo, e 'Apagar' limpa tudo", async () => {
    localStorage.setItem(CHAVE_STORAGE, JSON.stringify({ etapas: ["trilha"], pseudonimo: "Guardião Caju 7", nome: "Ana" }));
    vi.spyOn(window, "confirm").mockReturnValue(true);
    render(<App />);
    await waitFor(() => expect(JSON.parse(localStorage.getItem(CHAVE_STORAGE))).toEqual({ etapas: ["trilha"], pseudonimo: "Guardião Caju 7" }));
    fireEvent.click(screen.getByRole("button", { name: "Apagar meu progresso" }));
    await waitFor(() => expect(JSON.parse(localStorage.getItem(CHAVE_STORAGE)).etapas).toEqual([]));
    expect(window.location.hash).toBe("#/inicio");
  });

  it("letra maior e alto contraste valem na hora e ficam no aparelho", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: /Tamanho da letra/ }));
    fireEvent.click(screen.getByRole("button", { name: "Alto contraste" }));
    expect(document.documentElement.dataset.letra).toBe("grande");
    expect(document.documentElement.dataset.contraste).toBe("alto");
    expect(screen.getByRole("button", { name: "Alto contraste" }).getAttribute("aria-pressed")).toBe("true");
    expect(JSON.parse(localStorage.getItem("veraz-jovem:preferencias:v1"))).toEqual({ letra: 1, contraste: true });
  });
});
