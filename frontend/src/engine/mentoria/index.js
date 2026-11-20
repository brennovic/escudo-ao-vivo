// Filtro da sala de mentoria (contrato congelado §4.2 do TARGET_ARCHITECTURE).
//
//   filtrarMensagem(texto, { papel }) → ResultadoFiltro
//
// Mensagem de mentor e de professor é filtrada IGUAL à do aluno. Função pura e síncrona:
// nada vai para a rede, nada é guardado. O trecho devolvido é sempre mascarado.
import mentoria from "../../data/mentoria.json";
import { base, limparInvisiveis, paraContato, paraDigitos, paraFrases, apagarTrecho } from "./normalizar.js";
import {
  detectarArroba, detectarCep, detectarChavePix, detectarConvite, detectarEmail,
  detectarEndereco, detectarLinks, detectarNumeros,
} from "./detectores.js";

export const TIPOS = [
  "telefone", "cpf", "email", "arroba", "chave_pix", "link_nao_homologado", "endereco", "convite_privado",
];
export const PAPEIS = ["aluno", "mentor", "professor"];
export const DOMINIOS_HOMOLOGADOS = mentoria.dominios_homologados;
export const TAMANHO_MAXIMO = 600;

const NOMES = {
  telefone: "telefone",
  cpf: "CPF",
  email: "e-mail",
  arroba: "@ de rede social",
  chave_pix: "chave Pix",
  link_nao_homologado: "link de site fora da lista conferida",
  endereco: "endereço",
  convite_privado: "convite para conversa privada",
};

const MOTIVOS = {
  telefone: "Por segurança, a sala não aceita telefone. Combine tudo aqui, com o professor junto.",
  cpf: "A sala não aceita CPF nem número de documento. Nenhuma mentoria precisa disso numa conversa.",
  email: "A sala não aceita e-mail. Combine tudo aqui, com o professor junto.",
  arroba: "A sala não aceita @ de rede social. A conversa fica aqui, no grupo, com o professor junto.",
  chave_pix: "A sala não aceita chave Pix. Ninguém precisa pagar nada para participar da mentoria.",
  link_nao_homologado: "Esse link não está na lista de sites conferidos pela escola. Peça ao professor para conferir antes.",
  endereco: "A sala não aceita endereço nem pergunta onde alguém mora.",
  convite_privado: "Aqui não existe conversa privada. Aluno, mentor e professor conversam só no grupo.",
};

function juntarNomes(nomes) {
  if (nomes.length <= 1) return nomes.join("");
  return `${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]}`;
}

/** Texto curto explicando o bloqueio (a mesma regra vale para todos os papéis). */
export function motivoParaUsuario(tipos, papel) {
  let motivo;
  if (tipos.length === 1) {
    motivo = MOTIVOS[tipos[0]];
  } else {
    motivo = `Por segurança, a sala não aceita ${juntarNomes(tipos.map((t) => NOMES[t]))}. Combine tudo aqui, com o professor junto.`;
  }
  if (papel === "mentor" || papel === "professor") motivo += " A regra vale também para mentores e professores.";
  return motivo;
}

/** Roda todos os detectores e devolve os achados (sem posição), sem repetição. */
export function detectar(texto, { dominios = DOMINIOS_HOMOLOGADOS } = {}) {
  const tb = base(texto);
  const achados = [];

  // 1) Contatos (e-mail, chave Pix, link) na visão "paraContato"; cada achado é apagado
  //    para os números de um link ou e-mail não virarem telefone depois.
  let tc = paraContato(tb);
  for (const detector of [detectarEmail, detectarChavePix, (t) => detectarLinks(t, dominios)]) {
    const r = detector(tc);
    achados.push(...r.achados);
    tc = r.restante;
  }

  // 2) Números (CEP, telefone, CPF) com números por extenso convertidos.
  let td = paraDigitos(tc);
  for (const detector of [detectarCep, detectarNumeros]) {
    const r = detector(td);
    achados.push(...r.achados);
    td = r.restante;
  }

  // 3) @usuário na visão base (sem "arroba" → "@", para "uma arroba de carne" passar),
  //    tirando antes os e-mails escritos com @ de verdade.
  let tArroba = tb;
  for (const m of tb.matchAll(/[a-z0-9._%+\-]+@[a-z0-9\-]+(?:\.[a-z0-9\-]+)+/g)) {
    tArroba = apagarTrecho(tArroba, m.index, m.index + m[0].length);
  }
  achados.push(...detectarArroba(tArroba).achados);

  // 4) Endereço e convite para conversa privada.
  achados.push(...detectarEndereco(tb).achados);
  achados.push(...detectarConvite(paraFrases(tb)).achados);

  const vistos = new Set();
  return achados
    .map(({ tipo, trecho_mascarado }) => ({ tipo, trecho_mascarado }))
    .filter((a) => {
      const chave = `${a.tipo}|${a.trecho_mascarado}`;
      if (vistos.has(chave)) return false;
      vistos.add(chave);
      return true;
    });
}

/**
 * @param {string} texto mensagem digitada na sala
 * @param {{ papel: "aluno"|"mentor"|"professor", dominios?: string[] }} opcoes
 * @returns {{ permitido: boolean, bloqueios: {tipo: string, trecho_mascarado: string}[],
 *             texto_exibido: string|null, motivo_para_usuario: string|null }}
 */
export function filtrarMensagem(texto, { papel = "aluno", dominios } = {}) {
  const papelValido = PAPEIS.includes(papel) ? papel : "aluno";
  // Para exibir: só tira invisíveis (sem NFKC, para "2ª" e "nº" ficarem como foram escritos).
  const exibivel = limparInvisiveis(texto).replace(/\s+/g, " ").trim();

  if (!exibivel) {
    return { permitido: false, bloqueios: [], texto_exibido: null, motivo_para_usuario: "Escreva uma mensagem antes de enviar." };
  }
  if (exibivel.length > TAMANHO_MAXIMO) {
    return {
      permitido: false, bloqueios: [], texto_exibido: null,
      motivo_para_usuario: `Mensagem longa demais: use até ${TAMANHO_MAXIMO} caracteres.`,
    };
  }

  const bloqueios = detectar(texto, { dominios });
  if (bloqueios.length > 0) {
    const tipos = TIPOS.filter((t) => bloqueios.some((b) => b.tipo === t));
    return {
      permitido: false,
      bloqueios,
      texto_exibido: null,
      motivo_para_usuario: motivoParaUsuario(tipos, papelValido),
    };
  }
  return { permitido: true, bloqueios: [], texto_exibido: exibivel, motivo_para_usuario: null };
}
