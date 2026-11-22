// Filtro de dados pessoais ANTES de mandar texto para a nuvem (Detetive IA).
// Troca CPF, telefone pessoal e senhas/códigos por [OCULTADO]. Mantém o que serve de pista
// sobre o remetente: e-mail, link e CNPJ (dados da empresa, não da vítima).
import { cpfValido, pareceTelefone } from "../../engine/mentoria/detectores.js";

export const OCULTADO = "[OCULTADO]";

const RE_SENHA = /\b(senha|password|pin|c[oó]digo(?: de verifica[cç][aã]o)?)(\s*[:=]?\s*)([^\s,.;]{3,})/gi;
const RE_CPF_MASCARA = /\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g;
const RE_CNPJ = /\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g;
// Telefones: (86) 99876-5412 · 86998765412 · +55 86 99876 5412
const RE_TELEFONE = /(?<![\d/])(?:\+?55[\s.-]?)?\(?\d{2}\)?[\s.-]?9?\d{4}[\s.-]?\d{4}(?![\d/])/g;
const RE_ONZE_DIGITOS = /(?<![\d/.])\d{11}(?![\d/])/g;

/**
 * @returns {{ texto: string, ocultados: number }}
 */
export function mascararPII(entrada) {
  let texto = String(entrada ?? "");
  let ocultados = 0;
  const trocar = () => {
    ocultados += 1;
    return OCULTADO;
  };

  // Protege CNPJs (dado da empresa) enquanto mascara o resto.
  const cnpjs = [];
  texto = texto.replace(RE_CNPJ, (m) => {
    cnpjs.push(m);
    return `\u0000${cnpjs.length - 1}\u0000`;
  });

  texto = texto.replace(RE_SENHA, (_m, rotulo, sep) => {
    ocultados += 1;
    return `${rotulo}${sep || ": "}${OCULTADO}`;
  });
  texto = texto.replace(RE_CPF_MASCARA, trocar);
  texto = texto.replace(RE_ONZE_DIGITOS, (m) => (cpfValido(m) || pareceTelefone(m) ? trocar() : m));
  texto = texto.replace(RE_TELEFONE, (m) => (pareceTelefone(m.replace(/\D/g, "")) ? trocar() : m));

  texto = texto.replace(/\u0000(\d+)\u0000/g, (_m, i) => cnpjs[Number(i)]);
  return { texto, ocultados };
}
