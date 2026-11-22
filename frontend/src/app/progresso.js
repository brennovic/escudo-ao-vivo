// Progresso da jornada do Veraz Jovem (D-23: nenhum dado pessoal guardado).
//
// O que vai para o localStorage: SÓ os ids das etapas concluídas e um pseudônimo GERADO
// pelo próprio app (ex.: "Guardião Carnaúba 27"). Nada de nome, CPF, telefone, e-mail,
// foto ou localização. O município escolhido para o selo fica só na memória da página.
//
// Tudo aqui é JS puro (testável no Vitest, sem DOM). O storage é injetável.

export const CHAVE_STORAGE = "veraz-jovem:progresso:v1";

/** Etapas que valem conquista no selo (ids do contrato §4.3). */
export const ETAPAS = [
  { id: "trilha", rota: "trilha", titulo: "Aprender: Trilha Guiada", curto: "Aprender" },
  { id: "missao_familia", rota: "missao", titulo: "Proteger: Missão Família", curto: "Proteger" },
  { id: "checador", rota: "checar", titulo: "Checar Agora: Detetive IA", curto: "Checar" },
];

export const IDS_ETAPAS = ETAPAS.map((e) => e.id);

// Palavras do Piauí (natureza e cultura), sem nomes de pessoas.
export const PALAVRAS_PSEUDONIMO = [
  "Carnaúba", "Buriti", "Babaçu", "Pequi", "Caju", "Juazeiro", "Ipê", "Mandacaru",
  "Carcará", "Seriema", "Sabiá", "Jandaia", "Cajuína", "Serra", "Delta", "Lagoa",
  "Chapada", "Sertão", "Cocal", "Oiti", "Aroeira", "Umbu", "Mangaba", "Jatobá",
];

const PREFIXO = "Guardião";
const FORMATO_PSEUDONIMO = new RegExp(`^${PREFIXO} (${PALAVRAS_PSEUDONIMO.join("|")}) ([1-9][0-9]?)$`);

function inteiroAleatorio(max) {
  try {
    const c = globalThis.crypto;
    if (c?.getRandomValues) {
      const buf = new Uint32Array(1);
      c.getRandomValues(buf);
      return buf[0] % max;
    }
  } catch {
    // cai para Math.random
  }
  return Math.floor(Math.random() * max);
}

/** Gera um pseudônimo no formato "Guardião <Palavra> <1–99>". */
export function gerarPseudonimo(aleatorio = inteiroAleatorio) {
  const palavra = PALAVRAS_PSEUDONIMO[aleatorio(PALAVRAS_PSEUDONIMO.length) % PALAVRAS_PSEUDONIMO.length];
  const numero = (aleatorio(99) % 99) + 1;
  return `${PREFIXO} ${palavra} ${numero}`;
}

export function pseudonimoValido(texto) {
  return typeof texto === "string" && FORMATO_PSEUDONIMO.test(texto);
}

export function progressoVazio(aleatorio) {
  return { etapas: [], pseudonimo: gerarPseudonimo(aleatorio) };
}

/**
 * Aceita qualquer coisa vinda do storage e devolve só o que é permitido guardar.
 * Campos desconhecidos são descartados; pseudônimo fora do formato é trocado por um gerado.
 */
export function sanearProgresso(bruto, aleatorio) {
  const obj = bruto && typeof bruto === "object" ? bruto : {};
  const etapas = Array.isArray(obj.etapas)
    ? IDS_ETAPAS.filter((id) => obj.etapas.includes(id))
    : [];
  const pseudonimo = pseudonimoValido(obj.pseudonimo) ? obj.pseudonimo : gerarPseudonimo(aleatorio);
  return { etapas, pseudonimo };
}

function storagePadrao() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null; // modo privado, cookies bloqueados etc.
  }
}

export function carregarProgresso(storage = storagePadrao()) {
  try {
    const texto = storage?.getItem(CHAVE_STORAGE);
    if (!texto) return progressoVazio();
    return sanearProgresso(JSON.parse(texto));
  } catch {
    return progressoVazio();
  }
}

/** Salva só { etapas, pseudonimo }. Devolve true se conseguiu. */
export function salvarProgresso(progresso, storage = storagePadrao()) {
  try {
    if (!storage) return false;
    const { etapas, pseudonimo } = sanearProgresso(progresso);
    storage.setItem(CHAVE_STORAGE, JSON.stringify({ etapas, pseudonimo }));
    return true;
  } catch {
    return false;
  }
}

export function apagarProgresso(storage = storagePadrao()) {
  try {
    storage?.removeItem(CHAVE_STORAGE);
    return true;
  } catch {
    return false;
  }
}

/** Devolve um NOVO progresso com a etapa marcada (ids desconhecidos são ignorados). */
export function concluirEtapa(progresso, id) {
  if (!IDS_ETAPAS.includes(id) || progresso.etapas.includes(id)) return progresso;
  return { ...progresso, etapas: IDS_ETAPAS.filter((e) => e === id || progresso.etapas.includes(e)) };
}

export function etapaConcluida(progresso, id) {
  return progresso.etapas.includes(id);
}

/** O selo Guardião sai quando as 3 etapas estão feitas. */
export function seloLiberado(progresso) {
  return IDS_ETAPAS.every((id) => progresso.etapas.includes(id));
}
