// Detectores de dados pessoais e de convite para conversa privada (contrato §4.2).
// Cada detector recebe uma "visão" do texto (ver normalizar.js) e devolve
// achados { tipo, trecho_mascarado, inicio, fim }. Nenhum achado guarda o dado completo.
import { apagarTrecho } from "./normalizar.js";

const MASCARA = "•";

// ---------------------------------------------------------------- máscaras

/** Mascara os dígitos do meio, mantendo a formatação: "(86) 99876-5412" → "(86) 9••••-••12". */
export function mascararDigitos(trecho, manterInicio, manterFim) {
  const total = (trecho.match(/\d/g) ?? []).length;
  let i = 0;
  return trecho.replace(/\d/g, (d) => {
    const pos = i++;
    return pos < manterInicio || pos >= total - manterFim ? d : MASCARA;
  });
}

function mascararPalavra(palavra, manter = 1) {
  if (!palavra) return "";
  return palavra.slice(0, Math.min(manter, Math.max(0, palavra.length - 1))) + MASCARA.repeat(3);
}

export function mascararEmail(email) {
  const [usuario, dominio = ""] = email.split("@");
  const partes = dominio.split(".");
  const tld = partes.length > 1 ? `.${partes[partes.length - 1]}` : "";
  return `${mascararPalavra(usuario)}@${mascararPalavra(partes[0])}${tld}`;
}

function mascararHost(host) {
  const partes = host.split(".");
  const tld = partes.length > 1 ? partes.pop() : "";
  const resto = partes.join(".");
  const manter = Math.max(1, Math.floor(host.length / 3));
  return `${resto.slice(0, Math.min(manter, resto.length - 1))}${MASCARA.repeat(3)}${tld ? `.${tld}` : ""}`;
}

// ---------------------------------------------------------------- utilidades

function achar(regex, texto, aoAchar) {
  const achados = [];
  let restante = texto;
  for (const m of texto.matchAll(regex)) {
    const inicio = m.index + (m.groups?.pre?.length ?? 0);
    const trecho = m.groups?.alvo ?? m[0];
    const fim = inicio + trecho.length;
    const achado = aoAchar(trecho, m, inicio, fim);
    if (!achado) continue;
    achados.push({ ...achado, inicio, fim });
    restante = apagarTrecho(restante, inicio, fim);
  }
  return { achados, restante };
}

// ---------------------------------------------------------------- CPF

export function cpfValido(digitos) {
  if (!/^\d{11}$/.test(digitos) || /^(\d)\1{10}$/.test(digitos)) return false;
  const dv = (n) => {
    let soma = 0;
    for (let i = 0; i < n; i++) soma += Number(digitos[i]) * (n + 1 - i);
    const r = (soma * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return dv(9) === Number(digitos[9]) && dv(10) === Number(digitos[10]);
}

// ---------------------------------------------------------------- telefone

// DDDs válidos no Brasil (Anatel).
const DDDS = new Set([
  11, 12, 13, 14, 15, 16, 17, 18, 19, 21, 22, 24, 27, 28, 31, 32, 33, 34, 35, 37, 38,
  41, 42, 43, 44, 45, 46, 47, 48, 49, 51, 53, 54, 55, 61, 62, 63, 64, 65, 66, 67, 68, 69,
  71, 73, 74, 75, 77, 79, 81, 82, 83, 84, 85, 86, 87, 88, 89, 91, 92, 93, 94, 95, 96, 97, 98, 99,
]);

/** Números de serviço público (0800, 0300, 4004, 3003) não são dado pessoal. */
function numeroDeServico(d) {
  return /^(0800|0300|0500|0900|4004|4003|3003|3004)/.test(d);
}

export function pareceTelefone(digitos) {
  let d = digitos;
  if (numeroDeServico(d)) return false;
  if ((d.length === 12 || d.length === 13) && d.startsWith("55")) d = d.slice(2);
  if ((d.length === 11 || d.length === 12) && d.startsWith("0")) d = d.slice(1);
  if (d.length === 11) return DDDS.has(Number(d.slice(0, 2))) && d[2] === "9";
  if (d.length === 10) return DDDS.has(Number(d.slice(0, 2))) && /[2-9]/.test(d[2]);
  if (d.length === 9) return d[0] === "9";
  if (d.length === 8) return /[2-9]/.test(d[0]);
  return false;
}

/** "23122026" ou "23.12.2026" é data, não telefone. */
function pareceData(digitos) {
  if (digitos.length !== 8) return false;
  const dia = Number(digitos.slice(0, 2));
  const mes = Number(digitos.slice(2, 4));
  const ano = Number(digitos.slice(4));
  return dia >= 1 && dia <= 31 && mes >= 1 && mes <= 12 && ano >= 1900 && ano <= 2100;
}

const CONTEXTO_TELEFONE = /(zap|whats|wpp|numero|num\b|tel\b|telefone|fone|cel\b|celular|contato|liga|ligar|chama|chamar)[^\d]{0,25}$/;
const CONTEXTO_CPF = /\bcpf\b[^\d]{0,20}$/;
// Sequência de dígitos com até 3 separadores entre eles (espaço, ponto, traço, parênteses, +, _ ou *).
// "/" e "," NÃO entram: separam datas ("23/12"), leis ("15.100/2025") e decimais ("9,5").
const RE_SEQUENCIA = /\+?\(?\d(?:[\s.\-()_*]{0,3}\d)+\)?/g;
const RE_CPF_MASCARA = /^\d{3}\.\d{3}\.\d{3}-\d{2}$/;
const RE_MILHAR = /^\d{1,3}(?:\.\d{3})+$/;
const RE_DINHEIRO_ANTES = /r\$\s*$/;
const RE_DINHEIRO_DEPOIS = /^\s*(?:reais|mil\b|mi\b|milh|bi\b|bilh)/;

/** Telefone e CPF numa visão "paraDigitos" (números por extenso já viraram dígitos). */
export function detectarNumeros(textoDigitos) {
  return achar(RE_SEQUENCIA, textoDigitos, (trecho, _m, inicio, fim) => {
    const limpo = trecho.trim();
    const d = limpo.replace(/\D/g, "");
    if (d.length < 8) return null;
    const antes = textoDigitos.slice(Math.max(0, inicio - 30), inicio);
    const depois = textoDigitos.slice(fim, fim + 12);
    if (RE_DINHEIRO_ANTES.test(antes) || RE_DINHEIRO_DEPOIS.test(depois)) return null;
    if (RE_MILHAR.test(limpo)) return null;

    // CPF: com máscara sempre; sem máscara, se os dígitos verificadores batem ou se "cpf" vem antes.
    const comMascaraDeCpf = RE_CPF_MASCARA.test(limpo);
    const formatoDeTelefone = /[()+]/.test(limpo) || CONTEXTO_TELEFONE.test(antes);
    const cpfSemMascara = d.length === 11 && (CONTEXTO_CPF.test(antes) || (cpfValido(d) && !formatoDeTelefone));
    if (comMascaraDeCpf || cpfSemMascara) {
      return { tipo: "cpf", trecho_mascarado: mascararDigitos(limpo, 0, 2) };
    }
    if (pareceData(d)) return null;
    if (pareceTelefone(d) || (d.length >= 8 && d.length <= 13 && !numeroDeServico(d) && CONTEXTO_TELEFONE.test(antes))) {
      const manterInicio = d.length >= 10 ? d.length - 8 : 1;
      return { tipo: "telefone", trecho_mascarado: mascararDigitos(limpo, manterInicio, 2) };
    }
    return null;
  });
}

// ---------------------------------------------------------------- CEP e endereço

const RE_CEP = /\b\d{5}-\d{3}\b|\bcep\s*:?\s*\d{2}\.?\d{3}-?\d{3}\b/g;

export function detectarCep(textoDigitos) {
  return achar(RE_CEP, textoDigitos, (trecho) => ({
    tipo: "endereco",
    trecho_mascarado: mascararDigitos(trecho, 2, 0),
  }));
}

const LOGRADOURO = "(?:rua|avenida|av\\.?|travessa|tv\\.|rodovia|alameda|praca|conjunto|residencial|loteamento|condominio|estrada|povoado)";
const RE_ENDERECOS = [
  // "Rua das Flores, 123", "Av. Frei Serafim nº 2280", "rua tal 45 bairro…"
  // ("Rua 7 de Setembro" e "a rua tem 2 buracos" passam: o número precisa fechar o endereço.)
  new RegExp(
    `\\b${LOGRADOURO}\\s+[^\\n.!?]{0,40}?(?:\\bn\\s?o\\.?\\s*\\d+|,\\s*\\d+|\\s\\d{1,5}(?=\\s*(?:[,\\-]|$)|\\s+(?:casa|apto|ap|bloco|bairro|cep|perto|em frente|esquina)\\b))`,
    "g",
  ),
  // "quadra 3 casa 12", "qd 5 lote 7"
  /\bq(?:uadra|d)\.?\s*\d+\s*,?\s*(?:casa|lote|lt|bloco|c\.)\s*\d+/g,
  // "moro na rua…", "moro no bairro…", "minha casa fica perto…"
  /\bmor(?:o|a|amos)\s+(?:na|no|em)\s+(?:rua|avenida|av\.?|travessa|quadra|conjunto|residencial|bairro|condominio|loteamento|povoado|assentamento)\b[^\n.!?]{0,30}/g,
  /\bminha casa (?:fica|e)\s+(?:na|no|em|perto|atras|do lado|em frente|ao lado)\b[^\n.!?]{0,30}/g,
  /\b(?:minha casa|meu apto|meu apartamento|meu bloco)\s*(?:e|fica|:)?\s*(?:a|o|n\s?o\.?)?\s*\d+/g,
  // pedir endereço também não pode
  /\bonde (?:voce|vc|tu|ce) mora\b/g,
  /\b(?:qual|me passa|me manda|manda)\s+(?:o\s+)?(?:seu|teu)\s+endereco\b/g,
];

export function detectarEndereco(textoBase) {
  const achados = [];
  let restante = textoBase;
  for (const re of RE_ENDERECOS) {
    const r = achar(re, restante, (trecho) => {
      const primeira = trecho.trim().split(/\s+/)[0];
      return { tipo: "endereco", trecho_mascarado: `${primeira} ${MASCARA.repeat(3)}` };
    });
    achados.push(...r.achados);
    restante = r.restante;
  }
  return { achados, restante };
}

// ---------------------------------------------------------------- e-mail, link, @, chave Pix

const PROVEDORES = "(?:gmail|hotmail|outlook|yahoo|icloud|live|bol|uol|terra|ig|proton|protonmail)";
const RE_EMAIL = new RegExp(
  `[a-z0-9._%+\\-]+@(?:[a-z0-9\\-]+(?:\\.[a-z0-9\\-]+)*\\.[a-z]{2,}|${PROVEDORES}\\b)`,
  "g",
);

export function detectarEmail(textoContato) {
  return achar(RE_EMAIL, textoContato, (trecho, _m, inicio) => {
    // "https://pi.gov.br@golpe.com" é link disfarçado, não e-mail: fica para o detector de links.
    if (/:\/\/\S*$/.test(textoContato.slice(0, inicio))) return null;
    return { tipo: "email", trecho_mascarado: mascararEmail(trecho) };
  });
}

// Chave Pix aleatória = UUID (com ou sem traços).
const RE_PIX = /\b[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}\b/g;

export function detectarChavePix(textoContato) {
  return achar(RE_PIX, textoContato, (trecho) => ({
    tipo: "chave_pix",
    trecho_mascarado: `${trecho.slice(0, 4)}${MASCARA.repeat(4)}…${trecho.slice(-4)}`,
  }));
}

const TLDS = "(?:com|br|net|org|edu|gov|io|me|ly|app|gg|link|xyz|info|site|online|tk|co|tv|club|top|live|shop|store|ai|dev|page|pro|biz|cc|to|us|gl|gd|bio|lat|vip)";
const RE_LINK = new RegExp(
  [
    "\\b(?:https?|hxxps?):\\/\\/[^\\s<>\"']+",
    "\\bwww\\.[^\\s<>\"']+",
    `\\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.)+${TLDS}\\b(?:\\/[^\\s<>"']*)?`,
  ].join("|"),
  "g",
);

export function hostDoLink(link) {
  try {
    const comEsquema = /^[a-z]+:\/\//.test(link) ? link.replace(/^hxxp/, "http") : `http://${link}`;
    return new URL(comEsquema).hostname.replace(/\.$/, "").replace(/^www\./, "");
  } catch {
    return null;
  }
}

export function dominioHomologado(host, dominios) {
  if (!host) return false;
  return dominios.some((d) => host === d || host.endsWith(`.${d}`));
}

export function detectarLinks(textoContato, dominios) {
  return achar(RE_LINK, textoContato, (trecho) => {
    const link = trecho.replace(/[),.;:!?]+$/, "");
    const host = hostDoLink(link);
    if (dominioHomologado(host, dominios)) return null;
    const temCaminho = /\/[^/]/.test(link.replace(/^[a-z]+:\/\//, ""));
    return {
      tipo: "link_nao_homologado",
      trecho_mascarado: `${mascararHost(host ?? link)}${temCaminho ? `/${MASCARA.repeat(3)}` : ""}`,
    };
  });
}

// @usuário de rede social (o texto já está sem e-mails).
const RE_ARROBA = /(?<pre>^|[^a-z0-9._@])(?<alvo>@[a-z0-9._]{2,30})/g;
const RE_PERFIL = /\b(?:insta|instagram|ig|tiktok|tik tok|twitter|face|facebook|discord|telegram|snap|snapchat|kwai|threads)\s*[:=]\s*[a-z0-9._]{3,30}/g;

export function detectarArroba(texto) {
  const a = achar(RE_ARROBA, texto, (trecho) => ({
    tipo: "arroba",
    trecho_mascarado: `@${mascararPalavra(trecho.slice(1))}`,
  }));
  const b = achar(RE_PERFIL, a.restante, (trecho) => {
    const [rede] = trecho.split(/\s*[:=]/);
    return { tipo: "arroba", trecho_mascarado: `${rede}: ${MASCARA.repeat(3)}` };
  });
  return { achados: [...a.achados, ...b.achados], restante: b.restante };
}

// ---------------------------------------------------------------- convite para conversa privada

const CANAL =
  "(?:z+a+p+(?:\\s?z+a+p+)?|w+h?a+t+s+\\w*|wpp|uats\\w*|insta\\w*|ig|direct|dm|pv|privado|priv|inbox|in box|telegram\\w*|tg|face\\w*|messenger|discord|tik ?tok|snap\\w*|kwai|signal)";
const CONTATO =
  "(?:numero|zap|whats\\w*|wpp|contato|insta\\w*|telefone|celular|cel|fone|email|e-mail|face\\w*|tik ?tok|discord|telegram\\w*|snap\\w*)";
const PRIVADO = "(?:pv|privado|priv|inbox|in box|dm|direct|particular|reservado)";

const RE_CONVITES = [
  // "me chama no zap", "te mando no direct", "a gente se fala pelo whats"
  new RegExp(
    `\\b(?:me|te|nos|a gente(?: se)?)\\s+(?:chama\\w*|chame\\w*|add|adiciona\\w*|adicione|segue|siga\\w*|procura|procure|acha|chamo|mando|manda|mande|liga|ligo|fala|falo|falamos|conversa\\w*|chamar)\\b[^.!?\\n]{0,30}?\\b${CANAL}\\b`,
    "g",
  ),
  // "chama no pv", "manda inbox", "vamos conversar em particular", "pelo direct"
  new RegExp(`\\b(?:no|na|pelo|pela|por|via|em|pro|pra)\\s+(?:o\\s+)?${PRIVADO}\\b`, "g"),
  new RegExp(`\\b(?:chama|manda|fala|conversa|chamo|mando|bora|vamos)\\s+(?:no\\s+|na\\s+|um\\s+|uma\\s+)?${PRIVADO}\\b`, "g"),
  // "me liga", "me segue", "me add"
  /\bme (?:liga|ligue|segue|sigam|siga|add|adiciona|adicione)\b/g,
  // "te passo meu número", "te mando meu insta"
  new RegExp(`\\bte (?:passo|mando|dou|envio|passar|mandar)\\s+(?:o\\s+|a\\s+)?(?:meu|minha|o meu)\\s+${CONTATO}`, "g"),
  // "me passa seu zap", "manda teu número"
  new RegExp(`\\b(?:me|nos)?\\s*(?:passa|passe|manda|mande|envia|envie|da|de|fala|diz)\\s+(?:ai\\s+|la\\s+)?(?:o\\s+|a\\s+)?(?:seu|teu|sua|tua)\\s+${CONTATO}`, "g"),
  // "qual seu zap?", "qual é o teu insta"
  new RegExp(`\\bqual\\s+(?:e\\s+|eh\\s+)?(?:o\\s+|a\\s+)?(?:seu|teu|sua|tua)\\s+(?:numero(?!\\s+d[eao]\\b)|zap|whats\\w*|wpp|contato|insta\\w*|telefone|celular|cel|email|e-mail|face\\w*|tik ?tok|discord|telegram\\w*|snap\\w*)`, "g"),
  // "meu zap é", "meu insta:"
  /\bmeu\s+(?:zap|whats\w*|wpp|insta\w*|telegram\w*|tik ?tok|discord|snap\w*|face\w*|contato|numero)\s*(?:e|eh|:|=)(?:\s|$)/g,
  // "add meu insta", "segue meu tiktok"
  /\b(?:add|adiciona|adicione|segue|siga|chama)\s+(?:la\s+|ai\s+)?(?:no\s+|o\s+)?(?:meu|o meu)\s+(?:zap|whats\w*|insta\w*|face\w*|tik ?tok|discord|telegram\w*|snap\w*)/g,
  // segredo e afastamento do professor/família (sinais de aliciamento)
  /\b(?:nao|n)\s+(?:conta|fala|diz|mostra|contar|falar)\s+(?:isso\s+|nada\s+)?(?:pro|pra|para o|para a|para|ao|a)\s+(?:professor\w*|prof|seus pais|sua mae|seu pai|sua familia)\b/g,
  /\b(?:segredo nosso|nosso segredo|so entre (?:nos|a gente)|fica entre (?:nos|a gente)|so nos dois)\b/g,
  /\bapaga (?:essa|esta|as|a|nossa|nossas) (?:conversa|mensage(?:m|ns))\b/g,
  /\bsem (?:o|a) (?:professor\w*|prof)\s+(?:ver|saber|ficar sabendo)\b/g,
  /\b(?:vamos|bora|quer|podemos)\s+(?:se\s+|nos\s+|a gente se\s+)?(?:encontrar|ver|sair)\b[^.!?\n]{0,30}\b(?:so nos dois|sozinh\w*|a sos|escondid\w*)/g,
  /\bte (?:busco|pego)\b/g,
];

// Conselho de proteção não é convite: "nunca mande seu número", "não te passo meu zap".
const NEGACAO_ANTES = /\b(?:nunca|nao|jamais|evite|evitem|ninguem)\s+(?:\w+\s+){0,1}$/;

export function detectarConvite(textoFrases) {
  const achados = [];
  let restante = textoFrases;
  for (const re of RE_CONVITES) {
    const r = achar(re, restante, (trecho, _m, inicio) => {
      const t = trecho.trim();
      const antes = restante.slice(Math.max(0, inicio - 25), inicio + (trecho.length - trecho.trimStart().length));
      if (!/^(?:nao|n)\s/.test(t) && NEGACAO_ANTES.test(antes)) return null;
      return { tipo: "convite_privado", trecho_mascarado: t.length > 40 ? `${t.slice(0, 39)}…` : t };
    });
    achados.push(...r.achados);
    restante = r.restante;
  }
  return { achados, restante };
}
