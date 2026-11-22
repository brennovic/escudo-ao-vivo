// Glossário clicável: termos como Deepfake, Phishing e Domínio ficam destacados no texto;
// ao tocar, abre um balão de 1 linha explicando.
import { useId, useState } from "react";

function escaparRegex(t) {
  return t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Divide o texto em pedaços { texto, termo? } (termo = chave do glossário encontrada). */
export function dividirPorTermos(texto, glossario) {
  const termos = Object.keys(glossario ?? {}).sort((a, b) => b.length - a.length);
  if (!texto || termos.length === 0) return [{ texto: texto ?? "" }];
  const re = new RegExp(`(${termos.map(escaparRegex).join("|")})`, "gi");
  const pedacos = [];
  let pos = 0;
  for (const m of texto.matchAll(re)) {
    if (m.index > pos) pedacos.push({ texto: texto.slice(pos, m.index) });
    const termo = termos.find((t) => t.toLowerCase() === m[0].toLowerCase());
    pedacos.push({ texto: m[0], termo });
    pos = m.index + m[0].length;
  }
  if (pos < texto.length) pedacos.push({ texto: texto.slice(pos) });
  return pedacos;
}

export function Termo({ palavra, definicao }) {
  const [aberto, setAberto] = useState(false);
  const id = useId();
  return (
    <span className="termo">
      <button
        type="button"
        className="termo__botao"
        aria-expanded={aberto}
        aria-controls={id}
        onClick={() => setAberto((a) => !a)}
        onBlur={() => setAberto(false)}
        onKeyDown={(e) => e.key === "Escape" && setAberto(false)}
      >
        {palavra}
      </button>
      {aberto && (
        <span id={id} role="status" className="termo__balao">
          <strong>{palavra}:</strong> {definicao}
        </span>
      )}
    </span>
  );
}

export default function TextoComGlossario({ texto, glossario }) {
  return (
    <>
      {dividirPorTermos(texto, glossario).map((p, i) =>
        p.termo ? <Termo key={i} palavra={p.texto} definicao={glossario[p.termo]} /> : <span key={i}>{p.texto}</span>,
      )}
    </>
  );
}
