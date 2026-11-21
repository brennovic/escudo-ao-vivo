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

// Filtro por tipo (Q7). "curso" e "cursos" entram no mesmo grupo.
export const FILTROS = [
  { id: "todas", rotulo: "Todas", tipos: null },
  { id: "graduacao", rotulo: "Graduação", tipos: ["graduacao"] },
  { id: "olimpiada", rotulo: "Olimpíadas", tipos: ["olimpiada"] },
  { id: "cursos", rotulo: "Cursos", tipos: ["curso", "cursos"] },
];

export function filtrarOportunidades(lista, filtroId) {
  const filtro = FILTROS.find((f) => f.id === filtroId) ?? FILTROS[0];
  return filtro.tipos ? lista.filter((o) => filtro.tipos.includes(o.tipo)) : lista;
}

export default function Oportunidades() {
  const online = useOnline();
  const [filtro, setFiltro] = useState("todas");
  const visiveis = filtrarOportunidades(oportunidades, filtro);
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
      <div className="oportunidades__filtros" role="group" aria-label="Filtrar oportunidades por tipo">
        {FILTROS.map((f) => {
          const n = filtrarOportunidades(oportunidades, f.id).length;
          return (
            <button
              key={f.id}
              type="button"
              className={`botao ${filtro === f.id ? "botao--primario" : "botao--secundario"}`}
              aria-pressed={filtro === f.id}
              disabled={n === 0}
              onClick={() => setFiltro(f.id)}
            >
              {f.rotulo} <span className="oportunidades__contagem">({n})</span>
            </button>
          );
        })}
      </div>
      <p className="visualmente-oculto" aria-live="polite">{visiveis.length} oportunidades na lista</p>
      <ul className="grade oportunidades__lista">
        {visiveis.map((o) => (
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
