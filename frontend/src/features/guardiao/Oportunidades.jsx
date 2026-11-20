// Oportunidades conferidas (D-27): só programas públicos/gratuitos verificados em
// FONTES_VERIFICADAS §4, com link, fonte e data de verificação. Sem logotipos de terceiros.
import { useEffect, useState } from "react";
import oportunidades from "../../data/oportunidades.json";

const NOME_TIPO = { graduacao: "Graduação", olimpiada: "Olimpíada", curso: "Curso", cursos: "Cursos" };

export function dataBr(iso) {
  const [a, m, d] = iso.split("-");
  return `${d}/${m}/${a}`;
}

function useOnline() {
  const [online, setOnline] = useState(() => (typeof navigator === "undefined" ? true : navigator.onLine));
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); };
  }, []);
  return online;
}

export default function Oportunidades() {
  const online = useOnline();
  return (
    <div className="oportunidades">
      <p>
        Programas públicos ou gratuitos, conferidos pela equipe na fonte original. Antes de se inscrever, confira
        as regras no site oficial — e lembre: nenhum programa sério pede Pix ou taxa para garantir vaga.
      </p>
      {!online && (
        <p className="aviso-bloco aviso-bloco--atencao" role="status">
          Sem internet agora: as informações abaixo aparecem, mas os links só abrem quando houver conexão.
        </p>
      )}
      <ul className="grade oportunidades__lista">
        {oportunidades.map((o) => (
          <li key={o.id} className="cartao oportunidade">
            <p className="oportunidade__tipo">{NOME_TIPO[o.tipo] ?? o.tipo}</p>
            <h3>{o.nome}</h3>
            <p className="oportunidade__orgao">{o.orgao}</p>
            {o.destaque && <p>{o.destaque}</p>}
            <dl className="oportunidade__dados">
              <dt>Para quem</dt><dd>{o.publico}</dd>
              <dt>Custo</dt><dd>{o.custo}</dd>
              <dt>Prazo</dt><dd>{o.prazo}</dd>
            </dl>
            <p className="oportunidade__verificado">Verificado em {dataBr(o.verificado_em)}</p>
            <p className="oportunidade__links">
              <a className="botao botao--secundario" href={o.link} target="_blank" rel="noopener noreferrer">
                Abrir página oficial<span className="visualmente-oculto"> de {o.nome} (abre em nova aba)</span> ↗
              </a>
              {o.fonte !== o.link && (
                <a href={o.fonte} target="_blank" rel="noopener noreferrer">
                  Fonte da informação<span className="visualmente-oculto"> sobre {o.nome}</span>
                </a>
              )}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
