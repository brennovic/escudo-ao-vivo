// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import quiz from "../../data/golpes/quiz.json";
import ChecadorScreen from "./ChecadorScreen.jsx";
import QuizPrebunking from "./QuizPrebunking.jsx";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("apresenta o quarto cenário com áudio simulado, transcrição e feedback antes de concluir", () => {
  const onConcluir = vi.fn();
  render(<QuizPrebunking onConcluir={onConcluir} />);
  for (const c of quiz.cenarios.slice(0, 3)) {
    fireEvent.click(screen.getByRole("button", { name: c.opcoes.find((o) => o.correta).texto }));
    fireEvent.click(screen.getByRole("button", { name: "Próximo cenário" }));
  }
  expect(screen.getByText(/Cenário 4 de 4/)).toBeTruthy();
  expect(screen.getByText("0:14")).toBeTruthy();
  expect(screen.getByText("Transcrição do áudio")).toBeTruthy();
  expect(screen.getByText(quiz.cenarios[3].mensagem)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Ligar e pedir a Palavra-Segredo" }));
  expect(screen.getByRole("status").textContent).toContain("Laboratório de IA");
  expect(onConcluir).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Ver resultado" }));
  expect(onConcluir).toHaveBeenCalledTimes(1);
});

it("gera e copia um alerta a partir do catálogo, sem reproduzir os dados colados", async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal("navigator", Object.assign(Object.create(navigator), { clipboard: { writeText } }));
  render(<ChecadorScreen />);
  const dados = ["Ana Inventada", "(86) 99999-1234", "111.222.333-44", "teste@example.com", "@perfil_teste", "https://example.com/pedido", "7a795a2e-3b07-4138-91ac-a125998b5678"];
  fireEvent.change(screen.getByLabelText("Mensagem recebida"), {
    target: { value: `Oi mãe, troquei de número! Faz um Pix de R$ 400 urgente. Não conta pro pai. ${dados.join(" ")}` },
  });
  fireEvent.click(screen.getByRole("button", { name: "Analisar" }));
  expect(screen.getByText(/A clonagem de voz usa gravações/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Gerar alerta seguro para a família/escola" }));
  const alerta = screen.getByRole("textbox", { name: "Copiar alerta seguro" }).value;
  expect(alerta).toContain("possível golpe de Familiar em Apuros");
  expect(alerta).toContain("Sinais encontrados:");
  for (const dado of dados) expect(alerta).not.toContain(dado);
  fireEvent.click(screen.getByRole("button", { name: "Copiar alerta seguro" }));
  await waitFor(() => expect(writeText).toHaveBeenCalledWith(alerta));
  expect(await screen.findByText("Copiado sem dados pessoais!")).toBeTruthy();
});

it("seleciona o roteiro de duas linhas quando o navegador bloqueia a cópia", async () => {
  const writeText = vi.fn().mockRejectedValue(new Error("Cópia bloqueada"));
  vi.stubGlobal("navigator", Object.assign(Object.create(navigator), { clipboard: { writeText } }));
  render(<ChecadorScreen />);
  fireEvent.click(screen.getByRole("button", { name: "Emprego dos Sonhos" }));
  const roteiro = screen.getByRole("textbox", { name: "Copiar roteiro" });
  expect(roteiro.value.split("\n")).toHaveLength(2);
  fireEvent.click(screen.getByRole("button", { name: "Copiar roteiro" }));
  expect(await screen.findByText(/Texto selecionado/)).toBeTruthy();
  expect(document.activeElement).toBe(roteiro);
  expect(roteiro.selectionEnd).toBe(roteiro.value.length);
});
