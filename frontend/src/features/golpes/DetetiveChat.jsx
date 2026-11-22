// Detetive Veraz: conversa com IA (Gemini + verificadores técnicos) sobre uma print ou mensagem.
// Privacidade: o texto passa pelo filtro de dados pessoais antes de sair do aparelho; a print e a
// conversa ficam só na memória desta tela e somem ao limpar ou sair.
import { useEffect, useId, useRef, useState } from "react";
import { analisarMensagem } from "../../engine/antigolpe/index.js";
import { hrefDaRota } from "../../app/rotas";
import { combina } from "../../app/midia";
import Icone from "../../app/Icone";
import { LIMITE_IMAGEM_BYTES, conversarDetetive, prepararImagem, resumoDoTurno } from "./detetiveApi";
import { mascararPII } from "./pii";

export const VEREDITO_UI = {
  ALTO_RISCO: { icone: "OctagonX", titulo: "Alto risco de golpe", sub: "Muito provável que a mensagem seja falsa.", classe: "alto" },
  ATENCAO: { icone: "TriangleAlert", titulo: "Atenção: confirme antes de agir", sub: "Há sinais que pedem confirmação no canal oficial.", classe: "atencao" },
  COMPATIVEL_OFICIAL: {
    icone: "CircleCheck",
    titulo: "Compatível com canal oficial",
    sub: "Sem sinais fortes de golpe. Mesmo assim, confirme antes de enviar dados.",
    classe: "ok",
  },
  INCONCLUSIVO: { icone: "CircleHelp", titulo: "Inconclusivo", sub: "Faltam informações para decidir. Na dúvida, não envie nada.", classe: "neutro" },
};

const STATUS_UI = {
  alerta: { rotulo: "Não bate", icone: "CircleX" },
  atencao: { rotulo: "Atenção", icone: "TriangleAlert" },
  ok: { rotulo: "Bate", icone: "CircleCheck" },
  info: { rotulo: "Info", icone: "Info" },
};

export const EXEMPLOS_DETETIVE = [
  {
    id: "vaga_email",
    rotulo: "E-mail de vaga com taxa",
    texto:
      "Recebi este e-mail de rh.magazineluiza.vagas@gmail.com: Parabéns! Você foi aprovado para jovem aprendiz sem entrevista. Para garantir a vaga, envie foto do RG e pague a taxa de R$ 60 do uniforme em magazineluiza-vagas.xyz",
  },
  {
    id: "sem_email",
    rotulo: "Print sem o e-mail",
    texto:
      "Chegou um e-mail do \"RH Empresa X\" dizendo que fui selecionado para estágio e pedindo meus documentos. Na print só aparece o nome, não o endereço.",
  },
  {
    id: "link_banco",
    rotulo: "SMS de banco",
    texto: "SMS: Sua conta Nubank foi bloqueada. Regularize agora em nubank-conta-acesso.top/login para não perder seu saldo.",
  },
];

const ETAPAS_CARREGANDO = [
  "Lendo a print e o texto…",
  "Checando domínio (RDAP), e-mail (DNS) e CNPJ…",
  "Pesquisando o canal oficial no Google…",
  "Montando o veredito com as fontes…",
];

let contadorId = 0;
const novoId = () => `t${++contadorId}`;

const MANDAR_PRINT = "Mandar outra print";

function respostasRapidas(pergunta) {
  if (/candidat|inscrev|inscri[cç]/i.test(pergunta)) return ["Sim, me candidatei no site da empresa", "Não, eu não me candidatei"];
  if (/e-?mail|@|endere[cç]o|print/i.test(pergunta)) return [MANDAR_PRINT, "Não consigo ver o endereço"];
  return ["Não sei", MANDAR_PRINT];
}

function hostDe(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

function CopiarAlerta({ texto }) {
  const [estado, setEstado] = useState("");
  async function copiar() {
    try {
      await navigator.clipboard.writeText(texto);
      setEstado("Copiado! Cole no grupo da família.");
    } catch {
      setEstado("Não deu para copiar automaticamente: selecione o texto acima.");
    }
  }
  return (
    <div className="detetive__alerta">
      <blockquote>{texto}</blockquote>
      <button type="button" className="botao botao--secundario" onClick={copiar}>
        <Icone nome="Copy" tamanho={18} /> Copiar alerta protegido (sem dados pessoais)
      </button>
      {estado && <span role="status" className="detetive__copiado">{estado}</span>}
    </div>
  );
}

export function RespostaDetetive({ r, ultima, onResposta, onPedirPrint }) {
  const ui = VEREDITO_UI[r.veredito] ?? VEREDITO_UI.INCONCLUSIVO;
  const precisa = r.status === "precisa_info";
  // Ação primeiro; a investigação (tabela, checagens, Raio-X e fontes) fica num bloco
  // recolhível, aberto por padrão só em tela grande.
  const nChecagens = r.evidencias_tecnicas?.length ?? 0;
  const nFontes = r.fontes?.length ?? 0;
  const temInvestigacao = Boolean(r.comparacao?.length || nChecagens || r.raio_x_ia || nFontes);

  return (
    <div className="detetive__resposta">
      {precisa ? (
        <div className="detetive__banner detetive__banner--pergunta">
          <span aria-hidden="true" className="detetive__banner-icone"><Icone nome="Search" tamanho={26} /></span>
          <div>
            <strong>Preciso de mais uma pista antes do veredito</strong>
            <p>Até agora: {ui.titulo.toLowerCase()}.</p>
          </div>
        </div>
      ) : (
        <div className={`detetive__banner detetive__banner--${ui.classe}`}>
          <span aria-hidden="true" className="detetive__banner-icone"><Icone nome={ui.icone} tamanho={28} /></span>
          <div>
            <strong>{ui.titulo}</strong>
            <p>{ui.sub}</p>
          </div>
        </div>
      )}

      <section className="detetive__bloco">
        <h4><Icone nome="FileText" tamanho={17} /> Resumo do que vi</h4>
        <p>{r.resumo}</p>
      </section>

      {r.perguntas_usuario?.length > 0 && (
        <section className="detetive__bloco detetive__bloco--pergunta">
          <h4><Icone nome="CircleHelp" tamanho={17} /> Me ajuda com isso</h4>
          <ul>
            {r.perguntas_usuario.map((p) => (
              <li key={p}>
                <p>{p}</p>
              </li>
            ))}
          </ul>
          {ultima && (
            <div className="detetive__rapidas">
              {[...new Set(r.perguntas_usuario.flatMap(respostasRapidas))].map((txt) => (
                <button
                  key={txt}
                  type="button"
                  className="checador__chip"
                  onClick={() => (txt === MANDAR_PRINT ? onPedirPrint() : onResposta(txt))}
                >
                  {txt === MANDAR_PRINT && <Icone nome="Paperclip" tamanho={15} />} {txt}
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {!precisa && (
        <section className="detetive__bloco">
          <h4><Icone nome="ListChecks" tamanho={17} /> O que fazer agora</h4>
          <ul className="detetive__acoes">
            {(r.acoes_recomendadas ?? []).map((a) => (
              <li key={a}>{a}</li>
            ))}
            <li>
              <a href={hrefDaRota("missao")}><Icone nome="Users" tamanho={16} /> Fale com seu Círculo de Confiança antes de qualquer passo →</a>
            </li>
          </ul>
          {r.alerta_compartilhavel && <CopiarAlerta texto={r.alerta_compartilhavel} />}
        </section>
      )}

      {temInvestigacao && (
        <details className="detetive__investigacao" open={combina("(min-width: 900px)")}>
          <summary>
            <Icone nome="Search" tamanho={17} /> Ver a investigação: tabela, {nChecagens} checagens e {nFontes} fontes
          </summary>
      {r.comparacao?.length > 0 && (
        <section className="detetive__bloco">
          <div className="detetive__tabela-wrap">
            <table className="detetive__tabela">
              <caption>Na sua mensagem vs. oficial encontrado</caption>
              <thead>
                <tr>
                  <th scope="col">Item</th>
                  <th scope="col">O que veio na mensagem</th>
                  <th scope="col">O que encontramos oficialmente</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {r.comparacao.map((l, i) => {
                  const st = STATUS_UI[l.status] ?? STATUS_UI.info;
                  return (
                    <tr key={`${l.item}-${i}`} className={`detetive__linha--${l.status}`}>
                      <th scope="row">{l.item}</th>
                      <td data-rotulo="Na mensagem">{l.encontrado}</td>
                      <td data-rotulo="Oficial">{l.oficial}</td>
                      <td className="detetive__status" data-rotulo="Status">
                        <Icone nome={st.icone} tamanho={16} /> {st.rotulo}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {r.evidencias_tecnicas?.length > 0 && (
        <section className="detetive__bloco">
          <h4><Icone nome="FlaskConical" tamanho={17} /> Checagens técnicas reais</h4>
          <ul className="detetive__evidencias">
            {r.evidencias_tecnicas.map((e, i) => (
              <li key={`${e.fonte}-${i}`} className={`detetive__evidencia detetive__evidencia--${e.nivel}`}>
                <span className="detetive__selo">{e.fonte}</span>
                {e.item && <code>{e.item}</code>}
                <span>{e.resumo}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {r.raio_x_ia && (
        <section className="detetive__bloco detetive__bloco--raiox">
          <h4><Icone nome="ScanEye" tamanho={17} /> Raio-X da IA</h4>
          <p>{r.raio_x_ia}</p>
        </section>
      )}

      {r.fontes?.length > 0 && (
        <section className="detetive__bloco">
          <h4><Icone nome="Link2" tamanho={17} /> Fontes consultadas</h4>
          <ul className="detetive__fontes">
            {r.fontes.map((f) => (
              <li key={f.url}>
                <a href={f.url} target="_blank" rel="noopener noreferrer">
                  {f.titulo || hostDe(f.url)} ↗
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
        </details>
      )}

      <p className="detetive__rodape">
        {r.modo === "gemini" ? "Investigação com Gemini + Busca Google + verificadores técnicos." : "Modo regras locais + verificadores técnicos (sem IA generativa)."}{" "}
        {r.aviso}
      </p>
      {r.avisos?.length > 0 && (
        <ul className="detetive__avisos">
          {r.avisos.map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function FalhaComPlanoB({ turno, onAbrirRapida }) {
  const local = turno.local;
  return (
    <div className="detetive__falha" role="alert">
      <strong>Não consegui falar com o Detetive online agora.</strong>
      <p>{turno.texto}</p>
      {local && (
        <p>
          A checagem offline do aparelho achou: <strong>{local.rotulo}</strong>. {local.explicacao}
        </p>
      )}
      <button type="button" className="botao botao--secundario" onClick={onAbrirRapida}>
        <Icone nome="Zap" tamanho={17} /> Abrir a Checagem Rápida Offline
      </button>
    </div>
  );
}

export default function DetetiveChat({ onVeredito, onAbrirRapida }) {
  const [turnos, setTurnos] = useState([]);
  const [contexto, setContexto] = useState({});
  const [texto, setTexto] = useState("");
  const [imagem, setImagem] = useState(null);
  const [previa, setPrevia] = useState("");
  const [carregando, setCarregando] = useState(false);
  const [etapa, setEtapa] = useState(0);
  const [aviso, setAviso] = useState("");
  const arquivoRef = useRef(null);
  const fimRef = useRef(null);
  const urlsRef = useRef([]);
  const abortRef = useRef(null);
  const avisou = useRef(false);
  const idTexto = useId();
  const toque = combina("(pointer: coarse)");

  useEffect(() => () => {
    urlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    abortRef.current?.abort();
  }, []);

  useEffect(() => {
    if (!carregando) return undefined;
    setEtapa(0);
    const t = setInterval(() => setEtapa((e) => Math.min(e + 1, ETAPAS_CARREGANDO.length - 1)), 4000);
    return () => clearInterval(t);
  }, [carregando]);

  useEffect(() => {
    fimRef.current?.scrollIntoView?.({ behavior: "smooth", block: "end" });
  }, [turnos, carregando]);

  function anexar(arquivo) {
    if (!arquivo) return;
    if (!/^image\/(png|jpe?g|webp|gif)$/.test(arquivo.type)) {
      setAviso("Envie a print como imagem (PNG, JPG, WEBP ou GIF).");
      return;
    }
    if (arquivo.size > LIMITE_IMAGEM_BYTES) {
      setAviso("Essa imagem passa de 8 MB. Tire uma print menor ou recorte só a mensagem.");
      return;
    }
    setAviso("");
    setImagem(arquivo);
    const url = URL.createObjectURL(arquivo);
    urlsRef.current.push(url);
    setPrevia(url);
  }

  function aoColar(e) {
    const item = [...(e.clipboardData?.items ?? [])].find((i) => i.type.startsWith("image/"));
    if (item) {
      e.preventDefault();
      anexar(item.getAsFile());
    }
  }

  function historicoParaApi(lista) {
    return lista
      .filter((t) => t.papel !== "falha")
      .map((t) =>
        t.papel === "usuario"
          ? { papel: "usuario", texto: `${t.texto}${t.imagemUrl ? " [enviou uma print]" : ""}`.trim() }
          : { papel: "detetive", texto: resumoDoTurno(t.resposta) },
      );
  }

  async function enviar(textoForcado) {
    if (carregando) return;
    const bruto = textoForcado ?? texto;
    const { texto: mascarado, ocultados } = mascararPII(bruto.trim());
    if (!mascarado && !imagem) return;

    const turnoUsuario = { id: novoId(), papel: "usuario", texto: mascarado, imagemUrl: imagem ? previa : "", ocultados };
    const anteriores = turnos;
    setTurnos((t) => [...t, turnoUsuario]);
    setTexto("");
    const imagemEnviada = imagem ? await prepararImagem(imagem) : null;
    setImagem(null);
    setPrevia("");
    setCarregando(true);
    abortRef.current = new AbortController();

    try {
      const r = await conversarDetetive({
        mensagem: mascarado,
        imagem: imagemEnviada,
        historico: historicoParaApi(anteriores),
        contexto,
        signal: abortRef.current.signal,
      });
      setTurnos((t) => [...t, { id: novoId(), papel: "detetive", resposta: r }]);
      setContexto(r.contexto ?? {});
      if (r.status === "veredito" && !avisou.current) {
        avisou.current = true;
        onVeredito?.();
      }
    } catch (erro) {
      if (erro?.name === "AbortError" && !abortRef.current) return;
      let local = null;
      const todoTexto = [...anteriores.filter((t) => t.papel === "usuario").map((t) => t.texto), mascarado].join(" ").trim();
      if (todoTexto) {
        try {
          local = analisarMensagem(todoTexto.slice(0, 2000));
        } catch {
          local = null;
        }
      }
      const motivo = erro?.http
        ? erro.message
        : "O servidor do laboratório (127.0.0.1:8000) não respondeu. Sem internet, use a checagem offline.";
      setTurnos((t) => [...t, { id: novoId(), papel: "falha", texto: motivo, local }]);
    } finally {
      setCarregando(false);
    }
  }

  function limpar() {
    abortRef.current?.abort();
    abortRef.current = null;
    urlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    urlsRef.current = [];
    setTurnos([]);
    setContexto({});
    setTexto("");
    setImagem(null);
    setPrevia("");
    setAviso("");
    setCarregando(false);
  }

  const ultimaDetetive = [...turnos].reverse().find((t) => t.papel === "detetive")?.id;

  return (
    <div className="detetive">
      <div className="detetive__topo">
        <div>
          <h2 className="detetive__titulo titulo-com-icone"><Icone nome="ScanSearch" tamanho={24} /> Detetive Veraz</h2>
          <p className="detetive__sub">
            Mande a print (ou cole o texto) de um e-mail, WhatsApp ou vaga. Eu leio, pesquiso a empresa, o domínio e os links
            em fontes reais e, se faltar algo, pergunto.
          </p>
        </div>
        {turnos.length > 0 && (
          <button type="button" className="botao botao--texto" onClick={limpar}>
            <Icone nome="Eraser" tamanho={17} /> Limpar conversa
          </button>
        )}
      </div>

      <p className="detetive__privacidade" role="note">
        <Icone nome="Lock" tamanho={16} /> Dica de privacidade: risque ou não envie senhas, CPF nem fotos de documentos. CPF e
        telefone digitados viram [OCULTADO] antes de sair do aparelho. Nada fica salvo no servidor.
      </p>

      <div className="detetive__conversa" role="log" aria-live="polite" aria-label="Conversa com o Detetive">
        {turnos.length === 0 && (
          <div className="detetive__vazio">
            <p>
              {toque
                ? "Toque no clipe para mandar a print, ou teste um exemplo:"
                : "Comece mandando uma print pelo clipe, colando com Ctrl+V, ou teste um exemplo:"}
            </p>
            <div className="checador__exemplos-botoes">
              {EXEMPLOS_DETETIVE.map((ex) => (
                <button key={ex.id} type="button" className="checador__chip" onClick={() => enviar(ex.texto)}>
                  {ex.rotulo}
                </button>
              ))}
            </div>
          </div>
        )}

        {turnos.map((t) => {
          if (t.papel === "usuario") {
            return (
              <div key={t.id} className="detetive__balao detetive__balao--usuario">
                {t.imagemUrl && <img src={t.imagemUrl} alt="Print enviada" className="detetive__miniatura" />}
                {t.texto && <p>{t.texto}</p>}
                {t.ocultados > 0 && (
                  <span className="detetive__ocultados"><Icone nome="Lock" tamanho={13} /> {t.ocultados} dado(s) pessoal(is) ocultado(s) antes do envio</span>
                )}
              </div>
            );
          }
          if (t.papel === "falha") {
            return (
              <div key={t.id} className="detetive__balao detetive__balao--detetive">
                <FalhaComPlanoB turno={t} onAbrirRapida={onAbrirRapida} />
              </div>
            );
          }
          return (
            <div key={t.id} className="detetive__balao detetive__balao--detetive">
              <RespostaDetetive
                r={t.resposta}
                ultima={t.id === ultimaDetetive && !carregando}
                onResposta={(txt) => enviar(txt)}
                onPedirPrint={() => arquivoRef.current?.click()}
              />
            </div>
          );
        })}

        {carregando && (
          <div className="detetive__balao detetive__balao--detetive detetive__carregando" role="status">
            <span className="detetive__pontos" aria-hidden="true"><i /><i /><i /></span>
            {ETAPAS_CARREGANDO[etapa]}
          </div>
        )}
        <div ref={fimRef} />
      </div>

      <form
        className="detetive__composer"
        onSubmit={(e) => {
          e.preventDefault();
          enviar();
        }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          anexar(e.dataTransfer?.files?.[0]);
        }}
      >
        {previa && (
          <div className="detetive__previa">
            <img src={previa} alt="Print anexada, ainda não enviada" />
            <button type="button" className="botao botao--texto" onClick={() => { setImagem(null); setPrevia(""); }}>
              <Icone nome="X" tamanho={16} /> Tirar print
            </button>
          </div>
        )}
        {aviso && <p className="aviso-bloco aviso-bloco--atencao" role="alert">{aviso}</p>}
        <div className="detetive__linha-envio">
          <input
            ref={arquivoRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            className="visualmente-oculto"
            tabIndex={-1}
            aria-hidden="true"
            aria-label="Escolher a print"
            onChange={(e) => {
              anexar(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            className="detetive__anexar"
            aria-label="Anexar print"
            title="Anexar print"
            onClick={() => arquivoRef.current?.click()}
          >
            <Icone nome="Paperclip" tamanho={22} />
          </button>
          <label htmlFor={idTexto} className="visualmente-oculto">Mensagem para o Detetive</label>
          <textarea
            id={idTexto}
            rows={2}
            maxLength={3000}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            onPaste={aoColar}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                enviar();
              }
            }}
            placeholder={
              turnos.length
                ? "Responda ao Detetive ou mande outra print…"
                : toque
                  ? "Escreva ou cole o texto da mensagem…"
                  : "Cole o texto ou a print (Ctrl+V) aqui…"
            }
            autoComplete="off"
          />
          <button type="submit" className="botao botao--primario" disabled={carregando || (!texto.trim() && !imagem)}>
            Enviar
          </button>
        </div>
      </form>
    </div>
  );
}
