// Sala de mentoria EM GRUPO (D-24). Não existe mensagem privada: nem componente, nem rota, nem dado.
// Toda mensagem — de aluno, mentor ou professor — passa por filtrarMensagem antes de aparecer.
// A sala da demo vive só na memória da página; nada vai para a rede.
import { useId, useMemo, useState } from "react";
import mentoria from "../../data/mentoria.json";
import { filtrarMensagem, TAMANHO_MAXIMO } from "../../engine/mentoria/index.js";

const NOME_PAPEL = { aluno: "aluno", mentor: "mentor · exemplo", professor: "professor · acompanha a sala" };
const NOME_TIPO = {
  telefone: "telefone", cpf: "CPF", email: "e-mail", arroba: "@ de rede social", chave_pix: "chave Pix",
  link_nao_homologado: "link fora da lista", endereco: "endereço", convite_privado: "convite para conversa privada",
};

let contador = 0;
const novoId = () => `local-${Date.now().toString(36)}-${(contador++).toString(36)}`;

function Mensagem({ mensagem, onDenunciar }) {
  const [abrindo, setAbrindo] = useState(false);
  const [motivo, setMotivo] = useState("");
  const idGrupo = useId();
  const { autor } = mensagem;

  if (mensagem.status === "denunciada") {
    return (
      <li className="msg msg--denunciada">
        <p className="msg__texto">Mensagem ocultada até o professor revisar a denúncia.</p>
      </li>
    );
  }

  return (
    <li className={`msg msg--${autor.papel}${mensagem.minha ? " msg--minha" : ""}`}>
      <p className="msg__autor">
        <strong>{autor.pseudonimo}</strong> <span className="msg__papel">{NOME_PAPEL[autor.papel]}</span>
      </p>
      <p className="msg__texto">{mensagem.texto}</p>
      {!mensagem.minha && !abrindo && (
        <button type="button" className="botao botao--texto msg__denunciar" onClick={() => setAbrindo(true)}>
          Denunciar
        </button>
      )}
      {abrindo && (
        <form
          className="denuncia"
          onSubmit={(e) => {
            e.preventDefault();
            if (motivo) onDenunciar(mensagem.id, motivo);
          }}
        >
          <fieldset>
            <legend>Por que você quer denunciar?</legend>
            {mentoria.motivos_denuncia.map((m) => (
              <label key={m.id} className="denuncia__opcao">
                <input type="radio" name={idGrupo} value={m.id} checked={motivo === m.id} onChange={() => setMotivo(m.id)} />
                {m.texto}
              </label>
            ))}
          </fieldset>
          <div className="denuncia__acoes">
            <button type="submit" className="botao botao--perigo" disabled={!motivo}>Enviar denúncia ao professor</button>
            <button type="button" className="botao botao--texto" onClick={() => setAbrindo(false)}>Cancelar</button>
          </div>
        </form>
      )}
    </li>
  );
}

export default function SalaMentoria({ pseudonimo }) {
  const [salaId, setSalaId] = useState(mentoria.salas[0].id);
  const [mensagens, setMensagens] = useState(() =>
    Object.fromEntries(mentoria.salas.map((s) => [s.id, s.mensagens])),
  );
  const [texto, setTexto] = useState("");
  const [comoMentor, setComoMentor] = useState(false);
  const [aviso, setAviso] = useState(null);
  const idCampo = useId();
  const idAviso = useId();

  const sala = mentoria.salas.find((s) => s.id === salaId);
  const papel = comoMentor ? "mentor" : "aluno";
  const autor = comoMentor ? { pseudonimo: sala.mentores[0].pseudonimo, papel: "mentor" } : { pseudonimo, papel: "aluno" };

  // Checagem ao vivo enquanto digita: o aviso aparece ANTES de enviar.
  const aoVivo = useMemo(() => (texto.trim() ? filtrarMensagem(texto, { papel }) : null), [texto, papel]);
  const bloqueadoAoVivo = aoVivo && !aoVivo.permitido && aoVivo.bloqueios.length > 0;

  const enviar = (e) => {
    e.preventDefault();
    const r = filtrarMensagem(texto, { papel });
    if (!r.permitido) {
      setAviso({ tipo: "erro", texto: r.motivo_para_usuario, bloqueios: r.bloqueios });
      return;
    }
    setMensagens((atual) => ({
      ...atual,
      [salaId]: [...atual[salaId], { id: novoId(), autor, texto: r.texto_exibido, status: "publicada", minha: true }],
    }));
    setTexto("");
    setAviso({ tipo: "ok", texto: "Mensagem publicada para o grupo e para o professor." });
  };

  const denunciar = (id, motivo) => {
    setMensagens((atual) => ({
      ...atual,
      [salaId]: atual[salaId].map((m) => (m.id === id ? { ...m, status: "denunciada", motivo_denuncia: motivo } : m)),
    }));
    setAviso({ tipo: "ok", texto: "Denúncia registrada para o professor. Obrigado por proteger a turma." });
  };

  return (
    <div className="sala">
      <div className="sala__abas" role="group" aria-label="Escolha a sala">
        {mentoria.salas.map((s) => (
          <button
            key={s.id}
            type="button"
            className={`botao ${s.id === salaId ? "botao--primario" : "botao--secundario"}`}
            aria-pressed={s.id === salaId}
            onClick={() => { setSalaId(s.id); setAviso(null); }}
          >
            {s.tema}
          </button>
        ))}
      </div>

      <div className="sala__cabecalho">
        <h3>{sala.tema} <span className="selo-etiqueta">exemplo</span></h3>
        <p className="sala__ancora">{sala.instituicao_ancora}</p>
        <ul className="sala__pessoas" aria-label="Quem está na sala">
          <li><strong>{sala.professor.pseudonimo}</strong> — professor visível, lê tudo</li>
          {sala.mentores.map((m) => (
            <li key={m.pseudonimo}><strong>{m.pseudonimo}</strong> — {m.descricao}</li>
          ))}
          <li><strong>{pseudonimo}</strong> — você</li>
        </ul>
        <p className="aviso-bloco aviso-bloco--atencao">
          <strong>Não existe mensagem privada aqui.</strong> Tudo o que alguém escreve aparece para o grupo e
          para o professor. Telefone, CPF, e-mail, @, endereço, chave Pix e links de fora são barrados — de
          alunos e de mentores.
        </p>
      </div>

      <ol className="sala__mensagens" role="log" aria-live="polite" aria-label={`Mensagens da sala ${sala.tema}`}>
        {mensagens[salaId].map((m) => (
          <Mensagem key={m.id} mensagem={m} onDenunciar={denunciar} />
        ))}
      </ol>

      <form className="sala__escrever" onSubmit={enviar}>
        <div className="campo">
          <label htmlFor={idCampo}>Escreva para o grupo</label>
          <textarea
            id={idCampo}
            rows={3}
            maxLength={TAMANHO_MAXIMO}
            value={texto}
            onChange={(e) => { setTexto(e.target.value); setAviso(null); }}
            aria-describedby={idAviso}
            aria-invalid={bloqueadoAoVivo || undefined}
            placeholder="Ex.: Como eu começo a estudar para a ONIA?"
            autoComplete="off"
          />
        </div>
        <div id={idAviso} aria-live="polite">
          {bloqueadoAoVivo && (
            <div className="aviso-bloco aviso-bloco--erro">
              <strong>Isso não vai ser publicado:</strong>
              <ul className="sala__bloqueios">
                {aoVivo.bloqueios.map((b, i) => (
                  <li key={i}>{NOME_TIPO[b.tipo]}: <code>{b.trecho_mascarado}</code></li>
                ))}
              </ul>
              <p>{aoVivo.motivo_para_usuario}</p>
            </div>
          )}
          {aviso && !bloqueadoAoVivo && (
            <p className={`aviso-bloco aviso-bloco--${aviso.tipo}`} role={aviso.tipo === "erro" ? "alert" : "status"}>
              {aviso.texto}
            </p>
          )}
        </div>
        <div className="sala__acoes">
          <button type="submit" className="botao botao--primario" disabled={!texto.trim() || bloqueadoAoVivo}>
            Publicar no grupo
          </button>
          <label className="sala__papel">
            <input type="checkbox" checked={comoMentor} onChange={(e) => setComoMentor(e.target.checked)} />
            Testar como mentor (exemplo): o filtro vale igual
          </label>
        </div>
      </form>
    </div>
  );
}
