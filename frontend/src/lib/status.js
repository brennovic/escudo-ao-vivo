// Cores: verde = seguro, âmbar = atenção, vermelho = deepfake.
export const STATUS = {
  idle:      { label: "Escudo desligado",             hint: "Compartilhe a aba da videochamada para começar.",  color: "#5B6B70", mesh: "#5CE1E6" },
  searching: { label: "Procurando um rosto na tela",   hint: "Deixe o rosto da outra pessoa visível na chamada.", color: "#5B6B70", mesh: "#5CE1E6" },
  analyzing: { label: "Analisando",                    hint: "Coletando sinais nos primeiros segundos.",        color: "#2F6F9F", mesh: "#5CE1E6" },
  safe:      { label: "Sem sinais de manipulação",     hint: "Nada suspeito até agora.",                        color: "#12A150", mesh: "#3DDC97" },
  warning:   { label: "Atenção: sinais suspeitos",     hint: "Não faça pagamentos nem passe dados agora.",      color: "#D98A00", mesh: "#FFB84D" },
  deepfake:  { label: "Possível deepfake detectado",   hint: "Encerre a chamada e confirme por outro canal.",   color: "#D6283B", mesh: "#FF4D5E" },
};
