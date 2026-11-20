// Selo Guardião (contrato §4.3): JSON NO FORMATO Open Badges 3.0, SEM assinatura.
// Sujeito = pseudônimo gerado + município escolhido de uma lista. Nada de nome, CPF, foto,
// telefone ou e-mail. Conquistas = ids das etapas concluídas. JS puro (testado no Vitest).
import { ETAPAS, seloLiberado, pseudonimoValido } from "../../app/progresso.js";
import { municipioValido } from "../../app/municipios.js";

export const ROTULO_SEM_ASSINATURA = "formato Open Badges 3.0 — sem assinatura no protótipo";

export const CONTEXTO_OB3 = [
  "https://www.w3.org/ns/credentials/v2",
  "https://purl.imsglobal.org/spec/ob/v3p0/context-3.0.3.json",
];

function uuid() {
  try {
    if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  } catch {
    // segue para o plano B
  }
  const h = () => Math.floor(Math.random() * 0x10000).toString(16).padStart(4, "0");
  return `${h()}${h()}-${h()}-4${h().slice(1)}-${h()}-${h()}${h()}${h()}`;
}

/** "Guardião Carnaúba 27" → "guardiao-carnauba-27" (para o id do sujeito). */
function slug(texto) {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-");
}

/**
 * Gera o selo se as 3 etapas estão feitas e o município é da lista; senão devolve null.
 * @param {{ progresso: {etapas: string[], pseudonimo: string}, municipio: string,
 *           agora?: Date, gerarId?: () => string }} dados
 */
export function gerarSelo({ progresso, municipio, agora = new Date(), gerarId = uuid }) {
  if (!progresso || !seloLiberado(progresso)) return null;
  if (!pseudonimoValido(progresso.pseudonimo) || !municipioValido(municipio)) return null;

  const conquistas = ETAPAS.filter((e) => progresso.etapas.includes(e.id));
  return {
    "@context": CONTEXTO_OB3,
    id: `urn:uuid:${gerarId()}`,
    type: ["VerifiableCredential", "OpenBadgeCredential"],
    name: "Selo Guardião — Veraz Jovem",
    description: `Credencial de demonstração, ${ROTULO_SEM_ASSINATURA}. Não vale como certificado.`,
    issuer: {
      id: "urn:veraz-jovem:prototipo-ideathon",
      type: ["Profile"],
      name: "Veraz Jovem (protótipo do Ideathon Campus Weekend Piauí 2026)",
    },
    validFrom: agora.toISOString(),
    credentialSubject: {
      id: `urn:veraz-jovem:pseudonimo:${slug(progresso.pseudonimo)}`,
      type: ["AchievementSubject"],
      pseudonimo: progresso.pseudonimo,
      municipio,
      conquistas: conquistas.map((e) => e.id),
      achievement: {
        id: "urn:veraz-jovem:conquista:guardiao",
        type: ["Achievement"],
        name: "Guardião Veraz Jovem",
        description: "Concluiu a jornada de cidadania digital contra golpes e deepfakes.",
        criteria: {
          narrative: `Etapas concluídas: ${conquistas.map((e) => e.titulo).join("; ")}.`,
        },
      },
    },
  };
}

export function seloEmTexto(selo) {
  return JSON.stringify(selo, null, 2);
}
