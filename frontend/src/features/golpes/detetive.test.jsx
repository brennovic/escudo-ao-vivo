// @vitest-environment jsdom
// Detetive IA: filtro de dados pessoais, chat com servidor simulado, pergunta + resposta rápida e plano B offline.
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ChecadorScreen from "./ChecadorScreen.jsx";
import DetetiveChat from "./DetetiveChat.jsx";
import { mascararPII } from "./pii.js";
import QuizPrebunking from "./QuizPrebunking.jsx";

const RESPOSTA_VEREDITO = {
  status: "veredito",
  resumo: "Alguém diz ser do RH da Empresa X e pede taxa de R$ 60.",
  veredito: "ALTO_RISCO",
  perguntas_usuario: [],
  comparacao: [{ item: "E-mail remetente", encontrado: "rh.x@gmail.com", oficial: "@empresax.com.br", status: "alerta" }],
  evidencias_tecnicas: [{ fonte: "RDAP (registro de domínios)", item: "empresax-vagas.xyz", resumo: "Domínio criado há 4 dia(s).", nivel: "alerta" }],
  raio_x_ia: "Golpistas usam IA para escrever textos formais.",
  acoes_recomendadas: ["Não responda"],
  fontes: [{ titulo: "Site oficial", url: "https://empresax.com.br" }],
  alerta_compartilhavel: "Alerta: mensagem falsa em nome da Empresa X.",
  contexto: { empresa_alegada: "Empresa X" },
  modo: "gemini",
  avisos: [],
  aviso: "Análise educativa.",
};

const RESPOSTA_PERGUNTA = {
  ...RESPOSTA_VEREDITO,
  status: "precisa_info",
  veredito: "INCONCLUSIVO",
  perguntas_usuario: ["Você chegou a se candidatar a essa vaga?"],
};

function respostaJson(corpo) {
  return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(corpo) });
}

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("mascararPII", () => {
  it("oculta CPF, telefone e senha, mas mantém e-mail, link e CNPJ", () => {
    const { texto, ocultados } = mascararPII(
      "Meu CPF 529.982.247-25 e zap (86) 99876-5412, senha: abc123. Remetente rh@empresax.com, site empresax.com.br, CNPJ 11.222.333/0001-81",
    );
    expect(texto).not.toMatch(/529\.982|99876|abc123/);
    expect(texto).toMatch(/rh@empresax\.com/);
    expect(texto).toMatch(/empresax\.com\.br/);
    expect(texto).toMatch(/11\.222\.333\/0001-81/);
    expect(ocultados).toBe(3);
  });

  it("não mexe em valores em dinheiro nem em datas", () => {
    expect(mascararPII("Taxa de R$ 60 até 23/12/2026").ocultados).toBe(0);
  });
});

describe("Detetive IA (chat)", () => {
  it("envia o texto já mascarado e mostra veredito, tabela, fontes e alerta", async () => {
    const fetch = vi.fn(() => respostaJson(RESPOSTA_VEREDITO));
    vi.stubGlobal("fetch", fetch);
    const onVeredito = vi.fn();
    render(<DetetiveChat onVeredito={onVeredito} />);

    fireEvent.change(screen.getByLabelText("Mensagem para o Detetive"), {
      target: { value: "Vaga com taxa, meu telefone é (86) 99876-5412" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));

    expect(await screen.findByText("Alto risco de golpe")).toBeTruthy();
    const corpo = fetch.mock.calls[0][1].body;
    expect(corpo.get("mensagem")).toMatch(/\[OCULTADO\]/);
    expect(corpo.get("mensagem")).not.toMatch(/99876/);
    expect(screen.getByText(/1 dado\(s\) pessoal\(is\) ocultado/)).toBeTruthy();
    expect(screen.getByRole("table", { name: /Na sua mensagem vs\. oficial/ })).toBeTruthy();
    expect(screen.getByRole("link", { name: /Site oficial/ }).getAttribute("href")).toBe("https://empresax.com.br");
    expect(screen.getByRole("button", { name: /Copiar alerta protegido/ })).toBeTruthy();
    expect(screen.getByRole("link", { name: /Círculo de Confiança/ }).getAttribute("href")).toBe("#/missao");
    expect(onVeredito).toHaveBeenCalledTimes(1);
  });

  it("quando o Detetive pergunta, a resposta rápida segue a conversa com histórico e contexto", async () => {
    const fetch = vi
      .fn()
      .mockImplementationOnce(() => respostaJson(RESPOSTA_PERGUNTA))
      .mockImplementationOnce(() => respostaJson(RESPOSTA_VEREDITO));
    vi.stubGlobal("fetch", fetch);
    render(<DetetiveChat />);

    fireEvent.change(screen.getByLabelText("Mensagem para o Detetive"), { target: { value: "Recebi um e-mail de vaga" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    expect(await screen.findByText("Você chegou a se candidatar a essa vaga?")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Não, eu não me candidatei" }));
    await screen.findByText("Alto risco de golpe");
    const segundo = fetch.mock.calls[1][1].body;
    expect(segundo.get("mensagem")).toBe("Não, eu não me candidatei");
    const historico = JSON.parse(segundo.get("historico_json"));
    expect(historico.map((h) => h.papel)).toEqual(["usuario", "detetive"]);
    expect(JSON.parse(segundo.get("contexto_json"))).toEqual({ empresa_alegada: "Empresa X" });
  });

  it("sem servidor, mostra o plano B com a checagem offline", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new TypeError("Failed to fetch"))));
    const onAbrirRapida = vi.fn();
    render(<DetetiveChat onAbrirRapida={onAbrirRapida} />);
    fireEvent.change(screen.getByLabelText("Mensagem para o Detetive"), {
      target: { value: "Mãe, troquei de número. Preciso de um Pix de R$ 400 urgente, não conta pro pai." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    expect(await screen.findByText("Não consegui falar com o Detetive online agora.")).toBeTruthy();
    expect(screen.getByText(/A checagem offline do aparelho achou/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Abrir a Checagem Rápida Offline/ }));
    expect(onAbrirRapida).toHaveBeenCalled();
  });

  it("'Limpar conversa' apaga tudo da tela", async () => {
    vi.stubGlobal("fetch", vi.fn(() => respostaJson(RESPOSTA_VEREDITO)));
    render(<DetetiveChat />);
    fireEvent.click(screen.getByRole("button", { name: "E-mail de vaga com taxa" }));
    await screen.findByText("Alto risco de golpe");
    fireEvent.click(screen.getByRole("button", { name: /Limpar conversa/ }));
    expect(screen.queryByText("Alto risco de golpe")).toBeNull();
  });
});

const midia = (casa) => (q) => ({ matches: casa(q), media: q, addEventListener() {}, removeEventListener() {} });

describe("Detetive: leitura em uma tela", () => {
  it("no celular mostra veredito e ações antes da investigação, que vem recolhida", async () => {
    vi.stubGlobal("matchMedia", midia(() => false));
    vi.stubGlobal("fetch", vi.fn(() => respostaJson(RESPOSTA_VEREDITO)));
    render(<DetetiveChat />);
    fireEvent.click(screen.getByRole("button", { name: "E-mail de vaga com taxa" }));
    await screen.findByText("Alto risco de golpe");
    const investigacao = screen.getByText(/Ver a investigação/).closest("details");
    expect(investigacao.open).toBe(false);
    const acoes = screen.getByText("Não responda");
    const tabela = screen.getByRole("table", { hidden: true });
    expect(acoes.compareDocumentPosition(tabela) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText(/1 checagens e 1 fontes/)).toBeTruthy();
  });

  it("na tela grande a investigação já vem aberta", async () => {
    vi.stubGlobal("matchMedia", midia((q) => q.includes("min-width")));
    vi.stubGlobal("fetch", vi.fn(() => respostaJson(RESPOSTA_VEREDITO)));
    render(<DetetiveChat />);
    fireEvent.click(screen.getByRole("button", { name: "E-mail de vaga com taxa" }));
    await screen.findByText("Alto risco de golpe");
    expect(screen.getByText(/Ver a investigação/).closest("details").open).toBe(true);
  });
});

describe("Detetive: textos para tela de toque", () => {
  it("orienta a tocar no clipe em vez de Ctrl+V", () => {
    vi.stubGlobal("matchMedia", midia((q) => q.includes("pointer: coarse")));
    render(<DetetiveChat />);
    expect(screen.getByText(/Toque no clipe para mandar a print/)).toBeTruthy();
    expect(screen.queryByText(/Ctrl\+V/)).toBeNull();
  });
});

describe("Checar Agora (abas)", () => {
  it("troca entre Detetive IA e Checagem Rápida Offline", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("offline"))));
    render(<ChecadorScreen />);
    expect(screen.getByRole("tab", { name: /Detetive IA/ }).getAttribute("aria-selected")).toBe("true");
    fireEvent.click(screen.getByRole("tab", { name: /Checagem Rápida Offline/ }));
    expect(screen.getByLabelText("Mensagem recebida")).toBeTruthy();
  });
});

describe("Simulador 'Você cairia?'", () => {
  it("mostra conversa de WhatsApp, e-mail e áudio e conclui no fim", async () => {
    const onConcluir = vi.fn();
    render(<QuizPrebunking onConcluir={onConcluir} />);
    const corretas = [
      /Ligar para o número antigo do filho/,
      /E-mail de Gmail cobrando taxa/,
      /Desligar e ligar no número antigo da vó/,
      /O saldo é isca/,
    ];
    for (const [i, re] of corretas.entries()) {
      if (i === 1) expect(screen.getByText(/rh\.lojascarnauba\.vagas@gmail\.com/)).toBeTruthy();
      if (i === 2) expect(screen.getByText(/Tô no hospital/)).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: re }));
      expect(screen.getByText("Boa!")).toBeTruthy();
      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: i < 3 ? "Próxima conversa" : "Ver resultado" }));
      });
    }
    await waitFor(() => expect(onConcluir).toHaveBeenCalledTimes(1));
    expect(screen.getByText(/Você acertou 4 de 4/)).toBeTruthy();
  });
});
