// Tela 1 — Trilha de Aprendizagem (focada apenas em Microlição + Quiz, sem misturar o Laboratório).
import { useId, useState } from "react";
import licao from "../../data/trilha/microlicao.json";
import { hrefDaRota } from "../../app/rotas";
import Externo from "../../app/Externo";
import "./trilha.css";

function MascoteRoboIA() {
  return (
    <svg viewBox="0 0 240 160" width="220" height="146" aria-hidden="true">
      <defs>
        <linearGradient id="chipGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#1e90ff" />
          <stop offset="100%" stopColor="#354ce6" />
        </linearGradient>
      </defs>
      <ellipse cx="130" cy="86" rx="95" ry="56" fill="#eceeff" />
      <rect x="44" y="42" width="64" height="64" rx="14" fill="url(#chipGrad)" />
      <text x="76" y="84" textAnchor="middle" fill="#fff" fontSize="28" fontWeight="800" fontFamily="Segoe UI, sans-serif">IA</text>
      <path d="M58 30v10M76 30v10M94 30v10M58 108v10M76 108v10M94 108v10" stroke="#45b7ff" strokeWidth="4" strokeLinecap="round" />
      <path d="M24 58l10 4M22 74h12M24 90l10-4" stroke="#f7c948" strokeWidth="4" strokeLinecap="round" />
      <line x1="170" y1="20" x2="170" y2="38" stroke="#2c63f0" strokeWidth="4" strokeLinecap="round" />
      <circle cx="170" cy="18" r="6" fill="#2c63f0" />
      <rect x="128" y="38" width="84" height="68" rx="24" fill="#ffffff" stroke="#c8d2f0" strokeWidth="3" />
      <rect x="140" y="50" width="60" height="40" rx="14" fill="#131c44" />
      <path d="M153 72c2-6 10-6 12 0M175 72c2-6 10-6 12 0" fill="none" stroke="#45e3ff" strokeWidth="4" strokeLinecap="round" />
      <path d="M164 81q6 5 12 0" fill="none" stroke="#45e3ff" strokeWidth="3" strokeLinecap="round" />
      <rect x="136" y="110" width="68" height="36" rx="18" fill="#ffffff" stroke="#c8d2f0" strokeWidth="3" />
      <circle cx="170" cy="128" r="7" fill="#4632d6" />
    </svg>
  );
}

function Microlicao({ onEntendeu, entendeu, onIrParaQuiz }) {
  const [passo, setPasso] = useState(0);
  const [escolha, setEscolha] = useState(null);
  const [confirmado, setConfirmado] = useState(false);
  const idGrupo = useId();

  const total = licao.passos.length;
  const atual = licao.passos[passo];
  const naVerificacao = passo >= total;
  const opcao = licao.verificacao.opcoes.find((o) => o.id === escolha);

  const verificar = () => {
    if (!opcao) return;
    setConfirmado(true);
    if (opcao.correta) onEntendeu();
  };

  return (
    <section className="micro-card" aria-labelledby="parte-licao">
      <div className="micro-progresso-trilho" aria-hidden="true">
        {licao.passos.map((p, i) => (
          <span key={p.id} className={i <= passo ? "micro-ponto micro-ponto--feito" : "micro-ponto"} />
        ))}
        <span className={naVerificacao ? "micro-ponto micro-ponto--feito" : "micro-ponto"} />
      </div>

      <div className="micro-hero">
        <div>
          <span className="micro-pill">
            <span aria-hidden="true">📖</span>{" "}
            {naVerificacao ? "Microlição · Verificação" : `Microlição · Parte ${passo + 1} de ${total}`}
          </span>
          <h2 id="parte-licao" className="micro-titulo">
            {naVerificacao ? licao.titulo : atual.titulo}
          </h2>
          <p className="micro-texto">
            {naVerificacao
              ? "Uma IA aprende com muitos exemplos, como fotos, textos e vídeos — e pode errar quando a imagem perde qualidade."
              : atual.texto}
          </p>
        </div>
        <div className="micro-ilustracao">
          <MascoteRoboIA />
        </div>
      </div>

      <div className="micro-lembrete">
        <span className="micro-lembrete__ico" aria-hidden="true">💡</span>
        <div>
          <strong>Lembre-se:</strong>
          <span>
            {naVerificacao
              ? "A IA não pensa como nós, ela encontra padrões nos dados!"
              : atual.lembrete}
          </span>
        </div>
      </div>

      {naVerificacao && (
        <fieldset className="micro-verificacao">
          <legend>
            <span aria-hidden="true">❓</span> {licao.verificacao.pergunta}
          </legend>
          <div className="micro-opcoes-grid">
            {licao.verificacao.opcoes.map((o) => {
              const marcada = escolha === o.id;
              const classe =
                confirmado && marcada ? (o.correta ? " opcao--certa" : " opcao--errada") : "";
              return (
                <label key={o.id} className={`opcao${classe}`}>
                  <input
                    type="radio"
                    name={idGrupo}
                    value={o.id}
                    checked={marcada}
                    onChange={() => {
                      setEscolha(o.id);
                      setConfirmado(false);
                    }}
                  />
                  <span>{o.texto}</span>
                </label>
              );
            })}
          </div>

          {confirmado && opcao && (
            <p className={`aviso-bloco ${opcao.correta ? "aviso-bloco--ok" : "aviso-bloco--erro"}`} role="status">
              {opcao.feedback}
            </p>
          )}
        </fieldset>
      )}

      <div className="micro-acoes">
        {passo > 0 && (
          <button
            type="button"
            className="botao botao--secundario"
            onClick={() => setPasso((p) => p - 1)}
          >
            ← Voltar
          </button>
        )}

        {!naVerificacao ? (
          <button
            type="button"
            className="botao botao--roxo"
            onClick={() => setPasso((p) => p + 1)}
          >
            {passo === total - 1 ? "Ir para a verificação →" : "Continuar →"}
          </button>
        ) : entendeu ? (
          <button type="button" className="botao botao--roxo" onClick={onIrParaQuiz}>
            Ir para o Quiz dos Golpes →
          </button>
        ) : (
          <button
            type="button"
            className="botao botao--roxo"
            disabled={!escolha}
            onClick={verificar}
          >
            Verificar Resposta →
          </button>
        )}
      </div>
    </section>
  );
}

export default function TrilhaScreen({ onConcluir, concluida }) {
  const [aba, setAba] = useState("microlicao"); // microlicao | quiz
  const [entendeu, setEntendeu] = useState(concluida);
  const [quizFeito, setQuizFeito] = useState(concluida);

  return (
    <div className="trilha">
      {/* 2 abas limpas: só aprendizado (o Laboratório agora tem sua tela própria #/lab!) */}
      <div className="trilha-abas trilha-abas--duas" role="tablist" aria-label="Atividades da Trilha">
        <button
          type="button"
          role="tab"
          aria-selected={aba === "microlicao"}
          className={`trilha-aba${aba === "microlicao" ? " ativa" : ""}`}
          onClick={() => setAba("microlicao")}
        >
          <span aria-hidden="true">📖</span>
          <span>1. Microlição: Como uma IA aprende</span>
          {entendeu && <span className="trilha-aba__check">✓</span>}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={aba === "quiz"}
          className={`trilha-aba${aba === "quiz" ? " ativa" : ""}`}
          onClick={() => setAba("quiz")}
        >
          <span aria-hidden="true">🎮</span>
          <span>2. Quiz dos Golpes do Piauí</span>
          {quizFeito && <span className="trilha-aba__check">✓</span>}
        </button>
      </div>

      {aba === "microlicao" ? (
        <Microlicao
          entendeu={entendeu}
          onEntendeu={() => setEntendeu(true)}
          onIrParaQuiz={() => setAba("quiz")}
        />
      ) : (
        <section className="trilha-quiz-card" aria-labelledby="parte-quiz">
          <div className="trilha-quiz-topo">
            <div>
              <h2 id="parte-quiz" style={{ margin: 0 }}>Quiz: golpes que mais aparecem no Piauí</h2>
              <p style={{ margin: "4px 0 0", color: "var(--cor-texto-suave)", fontSize: "0.9rem" }}>
                3 cenários rápidos com feedback explicado.
              </p>
            </div>
            {quizFeito && <span className="selo-etiqueta">✓ Quiz concluído</span>}
          </div>
          <Externo id="QuizPrebunking" props={{ onConcluir: () => setQuizFeito(true) }} />
        </section>
      )}

      <section className="cartao trilha__fim" aria-labelledby="fim-trilha">
        <h2 id="fim-trilha" className="visualmente-oculto">Fechar a Trilha</h2>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 14 }}>
          <ul className="trilha__checklist">
            <li className={entendeu ? "feito" : undefined}>{entendeu ? "✓" : "○"} Microlição</li>
            <li className={quizFeito ? "feito" : undefined}>{quizFeito ? "✓" : "○"} Quiz dos golpes</li>
          </ul>
          <a className="botao botao--texto" href={hrefDaRota("lab")}>
            🧪 Testar na prática no Laboratório de IA →
          </a>
        </div>

        {concluida ? (
          <span style={{ color: "var(--cor-ok)", fontWeight: 800 }}>✓ Trilha concluída</span>
        ) : (
          <button
            type="button"
            className="botao botao--verde"
            disabled={!entendeu}
            onClick={onConcluir}
          >
            {entendeu ? "Concluir a Trilha ✓" : "Complete a Microlição para concluir"}
          </button>
        )}
      </section>
    </div>
  );
}
