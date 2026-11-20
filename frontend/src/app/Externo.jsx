import { Component, Suspense } from "react";
import { EXTERNOS } from "./externos";

/** Se um componente de outra área quebrar, o resto da jornada continua de pé. */
class LimiteDeErro extends Component {
  constructor(props) {
    super(props);
    this.state = { erro: null };
  }
  static getDerivedStateFromError(erro) {
    return { erro };
  }
  componentDidCatch(erro) {
    console.error(`[Veraz Jovem] ${this.props.nome} falhou:`, erro);
  }
  render() {
    if (this.state.erro) {
      return (
        <div className="aviso-bloco aviso-bloco--erro" role="alert">
          <strong>{this.props.nome} não abriu agora.</strong>
          <p>As outras etapas continuam funcionando. Avise o professor e siga para a próxima.</p>
        </div>
      );
    }
    return this.props.children;
  }
}

function EmConstrucao({ nome, dono, onConcluir }) {
  return (
    <div className="aviso-bloco aviso-bloco--construcao">
      <strong>{nome}: em construção</strong>
      <p>Esta parte está sendo feita agora pela equipe ({dono}) e entra aqui assim que ficar pronta.</p>
      {onConcluir && (
        <button type="button" className="botao botao--secundario" onClick={onConcluir}>
          Marcar etapa como feita (teste do protótipo)
        </button>
      )}
    </div>
  );
}

/**
 * <Externo id="LabDetector" props={{...}} />
 * Mostra o componente do colega se o arquivo existir; senão, "em construção".
 */
export default function Externo({ id, props = {} }) {
  const info = EXTERNOS[id];
  if (!info) return null;
  const { componente: Comp, nome, dono } = info;
  if (!Comp) return <EmConstrucao nome={nome} dono={dono} onConcluir={props.onConcluir} />;
  return (
    <LimiteDeErro nome={nome}>
      <Suspense fallback={<p className="carregando">Carregando {nome}…</p>}>
        <Comp {...props} />
      </Suspense>
    </LimiteDeErro>
  );
}
