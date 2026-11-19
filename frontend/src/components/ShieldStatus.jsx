import { STATUS } from "../lib/status";
import { DEMO_KEYS } from "../lib/mock";

export default function ShieldStatus({
  status, verdict, active, connected, error, blinkStats, onToggle, demo, onDemo, loadError, modelReady,
}) {
  const s = STATUS[status];
  const risk = Math.round((verdict?.risk ?? 0) * 100);
  const reasons = status === "safe" ? [] : verdict?.reasons ?? [];
  const regionalReasons = verdict?.heatmap?.regions ?? [];

  return (
    <section className="panel" style={{ "--tone": s.color }} aria-live="polite">
      <button className="cta" onClick={onToggle} disabled={!modelReady && !active}>
        {active ? "Desativar Escudo" : modelReady ? "Ativar Escudo" : "Carregando detector…"}
      </button>

      <div className="verdict">
        <h2>{s.label}</h2>
        <p>{s.hint}</p>
      </div>

      <div className="meter" role="meter" aria-valuenow={risk} aria-valuemin={0} aria-valuemax={100} aria-label="Risco">
        <div className="meter__fill" style={{ width: `${risk}%` }} />
      </div>
      <p className="meter__label">Risco estimado{verdict?.scored === false ? " (provisório, não calibrado)" : ""}: {risk}%</p>
      {verdict?.confidence?.provisional && <p className="heatmap-note">Sem modelo calibrado: o risco é uma heurística exploratória e pode gerar falsos alertas. “Analisando” não significa “seguro”.</p>}

      {reasons.length > 0 && (
        <ul className="reasons">{reasons.map((r) => <li key={r}>{r}</li>)}</ul>
      )}

      {regionalReasons.length > 0 && (
        <div className="reasons">
          <strong>Áreas para revisar</strong>
          <ul>{regionalReasons.map((item, i) => <li key={`${item.region}-${i}`}>{item.reason} — {item.region}</li>)}</ul>
        </div>
      )}
      {verdict?.heatmap && <p className="heatmap-note">O mapa destaca sinais visuais que merecem revisão. Compressão, luz e foco também podem causar essas marcas; ele não comprova manipulação.</p>}

      {active && !demo && (
        <p className={`link ${connected ? "link--ok" : "link--down"}`}>
          {connected ? "Servidor de análise conectado" : "Servidor offline, tentando reconectar…"}
        </p>
      )}
      {(error || loadError) && <p className="error">{error || loadError}</p>}

      <details className="telemetry">
        <summary>Telemetria (para calibrar)</summary>
        <pre>{JSON.stringify({ piscadas: blinkStats, backend: verdict?.metrics, latencia_ms: verdict?.latency_ms }, null, 2)}</pre>
      </details>

      {demo && (
        <div className="demo" role="group" aria-label="Modo demonstração">
          <span>Modo demonstração</span>
          {DEMO_KEYS.map((k) => (
            <button key={k} onClick={() => onDemo(k)}>{STATUS[k].label.split(":")[0]}</button>
          ))}
          <button onClick={() => onDemo(null)}>Automático</button>
        </div>
      )}
    </section>
  );
}
