// Marca do Veraz Jovem: escudo (proteção) + ✓ em forma de "V" (Veraz, verificado) + faísca (IA, jovem).
// O mesmo desenho está em public/icons/icone.svg (ícone do app) e no pitch.
import { useId } from "react";

export function LogoMarca({ tamanho = 32, titulo }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg
      viewBox="0 0 48 48"
      width={tamanho}
      height={tamanho}
      role={titulo ? "img" : undefined}
      aria-label={titulo}
      aria-hidden={titulo ? undefined : "true"}
      className="logo-marca"
    >
      <defs>
        <linearGradient id={`vj-escudo-${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#1e88ff" />
          <stop offset="1" stopColor="#4b35d6" />
        </linearGradient>
      </defs>
      <path d="M24 4 39 9.5V22c0 10-6.5 18.5-15 22C15.5 40.5 9 32 9 22V9.5Z" fill={`url(#vj-escudo-${id})`} />
      <path d="m16.5 23.5 5.5 6 10.5-13" fill="none" stroke="#ffffff" strokeWidth="4.6" strokeLinecap="round" strokeLinejoin="round" />
      <path
        d="M40 2.5c.8 3.5 2 4.7 5.5 5.5-3.5.8-4.7 2-5.5 5.5-.8-3.5-2-4.7-5.5-5.5 3.5-.8 4.7-2 5.5-5.5Z"
        fill="#f7c948"
        stroke="#ffffff"
        strokeWidth="1.4"
        strokeLinejoin="round"
        paintOrder="stroke"
      />
    </svg>
  );
}

/** Marca + nome: "Veraz" em tinta e "Jovem" em violeta. */
export default function Logo({ tamanho = 32 }) {
  return (
    <span className="logo">
      <LogoMarca tamanho={tamanho} />
      <span className="logo__nome">
        Veraz <span className="logo__jovem">Jovem</span>
      </span>
    </span>
  );
}
