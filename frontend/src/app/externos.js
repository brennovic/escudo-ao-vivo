// Componentes de outras áreas (Brenno e Cadu), carregados só se o arquivo existir.
//
// O import.meta.glob é resolvido no build: se o arquivo ainda não foi criado pelo dono,
// a chave simplesmente não aparece e o shell mostra "em construção" — o build não quebra.
// Nomes e exports combinados no TEAM_PLAN §2 (export default em todos).
import { lazy } from "react";

const MODULOS = import.meta.glob([
  "../features/lab/LabDetector.jsx",
  "../features/golpes/QuizPrebunking.jsx",
  "../features/golpes/ChecadorScreen.jsx",
  "../features/missao/MissaoScreen.jsx",
]);

function carregar(caminho) {
  const importar = MODULOS[caminho];
  return importar ? lazy(importar) : null;
}

export const EXTERNOS = {
  LabDetector: { componente: carregar("../features/lab/LabDetector.jsx"), nome: "Laboratório de IA", dono: "Brenno" },
  QuizPrebunking: { componente: carregar("../features/golpes/QuizPrebunking.jsx"), nome: "Simulador de golpes", dono: "Cadu" },
  ChecadorScreen: { componente: carregar("../features/golpes/ChecadorScreen.jsx"), nome: "Checar Agora (Detetive IA)", dono: "Cadu" },
  MissaoScreen: { componente: carregar("../features/missao/MissaoScreen.jsx"), nome: "Missão Família", dono: "Cadu" },
};
