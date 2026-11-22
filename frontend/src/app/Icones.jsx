// Biblioteca leve de ícones SVG (estilo stroke limpo, sem emojis e sem dependências externas).

function Svg({ size = 18, className = "", children }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className ? `icone-svg ${className}` : "icone-svg"}
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export function IconeEscudo(props) {
  return (
    <Svg {...props}>
      <path d="M12 2 4 5v6c0 5 3.4 9.3 8 11 4.6-1.7 8-6 8-11V5l-8-3Z" />
      <path d="m9 12 2 2 4-4" />
    </Svg>
  );
}

export function IconeChapeu(props) {
  return (
    <Svg {...props}>
      <path d="M22 10 12 5 2 10l10 5 10-5Z" />
      <path d="M6 12v5c0 1.7 2.7 3 6 3s6-1.3 6-3v-5" />
      <path d="M22 10v6" />
    </Svg>
  );
}

export function IconeMedalha(props) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="9" r="5" />
      <path d="M8.5 13.5 7 22l5-2.5L17 22l-1.5-8.5" />
    </Svg>
  );
}

export function IconeTrofeu(props) {
  return (
    <Svg {...props}>
      <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
      <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
      <path d="M6 4h12v6a6 6 0 0 1-12 0V4Z" />
      <path d="M12 16v4" />
      <path d="M8 20h8" />
    </Svg>
  );
}

export function IconeCadeado(props) {
  return (
    <Svg {...props}>
      <rect x="4" y="11" width="16" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </Svg>
  );
}

export function IconeCasa(props) {
  return (
    <Svg {...props}>
      <path d="m3 10 9-7 9 7" />
      <path d="M5 10v10h14V10" />
      <path d="M9 20v-6h6v6" />
    </Svg>
  );
}

export function IconeLupa(props) {
  return (
    <Svg {...props}>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </Svg>
  );
}

export function IconeFrasco(props) {
  return (
    <Svg {...props}>
      <path d="M9 3h6" />
      <path d="M10 3v5.5L5.2 17a2 2 0 0 0 1.7 3h10.2a2 2 0 0 0 1.7-3L14 8.5V3" />
      <path d="M7.5 15h9" />
    </Svg>
  );
}

export function IconeRobo(props) {
  return (
    <Svg {...props}>
      <path d="M12 3v3" />
      <circle cx="12" cy="3" r="1" />
      <rect x="4" y="6" width="16" height="13" rx="3" />
      <circle cx="9" cy="12" r="1" />
      <circle cx="15" cy="12" r="1" />
      <path d="M9 16h6" />
    </Svg>
  );
}

export function IconeLivros(props) {
  return (
    <Svg {...props}>
      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
      <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" />
      <path d="M8 7h8" />
      <path d="M8 11h6" />
    </Svg>
  );
}

export function IconeAlvo(props) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" />
      <circle cx="12" cy="12" r="1.5" />
    </Svg>
  );
}

export function IconeBalanca(props) {
  return (
    <Svg {...props}>
      <path d="M12 3v18" />
      <path d="M5 7h14" />
      <path d="m7 7-3 7h6l-3-7Z" />
      <path d="m17 7-3 7h6l-3-7Z" />
      <path d="M8 21h8" />
    </Svg>
  );
}

export function IconeDuvida(props) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9.2a2.7 2.7 0 0 1 5.1 1c0 1.8-2.6 2.2-2.6 3.8" />
      <path d="M12 17.5h.01" />
    </Svg>
  );
}

export function IconeCelular(props) {
  return (
    <Svg {...props}>
      <rect x="6" y="2" width="12" height="20" rx="2.5" />
      <path d="M11 18h2" />
    </Svg>
  );
}

export function IconeLampada(props) {
  return (
    <Svg {...props}>
      <path d="M9 18h6" />
      <path d="M10 22h4" />
      <path d="M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.2 1 2.3h6c0-1.1.4-1.8 1-2.3A7 7 0 0 0 12 2Z" />
    </Svg>
  );
}

export function IconeCartas(props) {
  return (
    <Svg {...props}>
      <rect x="3" y="5" width="13" height="16" rx="2" />
      <path d="M16 7h3a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-3" />
      <path d="M7.5 11h4" />
      <path d="M7.5 15h4" />
    </Svg>
  );
}

export function IconeCheck(props) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="m8.5 12.2 2.4 2.4 4.8-4.8" />
    </Svg>
  );
}

export function IconeX(props) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="m9 9 6 6" />
      <path d="m15 9-6 6" />
    </Svg>
  );
}

export function IconeAlerta(props) {
  return (
    <Svg {...props}>
      <path d="M12 3 2.5 19.5a1.5 1.5 0 0 0 1.3 2.2h16.4a1.5 1.5 0 0 0 1.3-2.2L12 3Z" />
      <path d="M12 9v5" />
      <path d="M12 17.5h.01" />
    </Svg>
  );
}

export function IconeLixeira(props) {
  return (
    <Svg {...props}>
      <path d="M3 6h18" />
      <path d="M8 6V4h8v2" />
      <path d="M6 6l1 14a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-14" />
      <path d="M10 11v6" />
      <path d="M14 11v6" />
    </Svg>
  );
}

export function IconeProfessor(props) {
  return (
    <Svg {...props}>
      <path d="M17 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2" />
      <circle cx="10" cy="7" r="4" />
      <path d="M21 21v-2a4 4 0 0 0-3-3.8" />
      <path d="M16 3.2a4 4 0 0 1 0 7.6" />
    </Svg>
  );
}

export function IconeVideo(props) {
  return (
    <Svg {...props}>
      <rect x="2" y="5" width="14" height="14" rx="2" />
      <path d="m16 10 6-3v10l-6-3v-4Z" />
    </Svg>
  );
}

export function IconeMicrofone(props) {
  return (
    <Svg {...props}>
      <rect x="9" y="2" width="6" height="12" rx="3" />
      <path d="M5 10a7 7 0 0 0 14 0" />
      <path d="M12 17v4" />
      <path d="M8 21h8" />
    </Svg>
  );
}

export function IconeGlobo(props) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18" />
      <path d="M12 3a14 14 0 0 1 0 18" />
      <path d="M12 3a14 14 0 0 0 0 18" />
    </Svg>
  );
}

export function IconeInfo(props) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 16v-4" />
      <path d="M12 8h.01" />
    </Svg>
  );
}

export function IconeSparkles(props) {
  return (
    <Svg {...props}>
      <path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z" />
      <path d="M19 3v3" />
      <path d="M17.5 4.5h3" />
    </Svg>
  );
}

export function IconeGrafico(props) {
  return (
    <Svg {...props}>
      <path d="M4 20h16" />
      <rect x="6" y="11" width="3" height="9" rx="1" />
      <rect x="11" y="7" width="3" height="13" rx="1" />
      <rect x="16" y="4" width="3" height="16" rx="1" />
    </Svg>
  );
}

export function IconeRaio(props) {
  return (
    <Svg {...props}>
      <path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z" />
    </Svg>
  );
}

export function IconePlay(props) {
  return (
    <Svg {...props}>
      <polygon points="7,4 20,12 7,20" />
    </Svg>
  );
}

export function IconeOlho(props) {
  return (
    <Svg {...props}>
      <path d="M2 12s3.8-7 10-7 10 7 10 7-3.8 7-10 7-10-7-10-7Z" />
      <circle cx="12" cy="12" r="3" />
    </Svg>
  );
}

export function IconeJornal(props) {
  return (
    <Svg {...props}>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M7 8h10" />
      <path d="M7 12h6" />
      <path d="M7 16h10" />
    </Svg>
  );
}

export function IconeGota(props) {
  return (
    <Svg {...props}>
      <path d="M12 2.7 6.5 10a6.5 6.5 0 1 0 11 0L12 2.7Z" />
    </Svg>
  );
}

export function IconeUsuario(props) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 20a8 8 0 0 1 16 0" />
    </Svg>
  );
}

export function IconeChat(props) {
  return (
    <Svg {...props}>
      <path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5c-1.4 0-2.8-.3-4-.9L3 20l1.1-4.6A8.5 8.5 0 1 1 21 11.5Z" />
    </Svg>
  );
}

export function IconeEmail(props) {
  return (
    <Svg {...props}>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m3 7 9 6 9-6" />
    </Svg>
  );
}

export function IconeDownload(props) {
  return (
    <Svg {...props}>
      <path d="M12 3v12" />
      <path d="m7 10 5 5 5-5" />
      <path d="M4 20h16" />
    </Svg>
  );
}

export function IconeMaleta(props) {
  return (
    <Svg {...props}>
      <rect x="3" y="7" width="18" height="13" rx="2" />
      <path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
      <path d="M3 13h18" />
    </Svg>
  );
}

export function IconeLink(props) {
  return (
    <Svg {...props}>
      <path d="M10 13a5 5 0 0 0 7.5.5l2-2a5 5 0 0 0-7-7l-1.5 1.5" />
      <path d="M14 11a5 5 0 0 0-7.5-.5l-2 2a5 5 0 0 0 7 7l1.5-1.5" />
    </Svg>
  );
}

export function IconeRelogio(props) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </Svg>
  );
}

export function IconePin(props) {
  return (
    <Svg {...props}>
      <path d="M12 17v5" />
      <path d="M9 10.8V5l-1-2h8l-1 2v5.8a2 2 0 0 0 .9 1.7l1.1.7V15H7v-1.8l1.1-.7a2 2 0 0 0 .9-1.7Z" />
    </Svg>
  );
}

export function IconeClip(props) {
  return (
    <Svg {...props}>
      <path d="m21.4 11.1-9.2 9.2a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.6 5.6l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5" />
    </Svg>
  );
}

export function IconeCopiar(props) {
  return (
    <Svg {...props}>
      <rect x="9" y="9" width="13" height="13" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </Svg>
  );
}

export function IconePonto({ cor = "currentColor", size = 12 }) {
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} className="icone-svg" aria-hidden="true">
      <circle cx="8" cy="8" r="6" fill={cor} />
    </svg>
  );
}

export function IconeRota({ id, size = 16 }) {
  if (id === "trilha") return <IconeChapeu size={size} />;
  if (id === "missao") return <IconeEscudo size={size} />;
  if (id === "checar") return <IconeLupa size={size} />;
  if (id === "lab") return <IconeFrasco size={size} />;
  if (id === "guardiao") return <IconeMedalha size={size} />;
  return <IconeCasa size={size} />;
}

export function IconeCartaoIA({ id, size = 28 }) {
  if (id === "exemplos") return <IconeLivros size={size} />;
  if (id === "treino") return <IconeAlvo size={size} />;
  if (id === "acerta_e_erra") return <IconeBalanca size={size} />;
  return <IconeDuvida size={size} />;
}
