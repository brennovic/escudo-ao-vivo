import { useState } from "react";
import { STATUS } from "../lib/status";
import { DEMO_KEYS } from "../lib/mock";

export default function ShieldStatus({
  status, verdict, active, connected, error, blinkStats, onToggle, demo, onDemo, loadError, modelReady,
}) {
  const [copied, setCopied] = useState(false);
  const s = STATUS[status];
  const risk = Math.round((verdict?.risk ?? 0) * 100);
  const reasons = status === "safe" ? [] : verdict?.reasons ?? [];
  const regionalReasons = verdict?.heatmap?.regions ?? [];

  const getTelemetryPayload = () => ({
    timestamp: new Date().toISOString(),
    status: verdict?.status ?? status,
    risk: verdict?.risk ?? 0,
    latency_ms: verdict?.latency_ms,
    seq: verdict?.seq,
    reasons: verdict?.reasons ?? [],
    piscadas: blinkStats,
    backend: verdict?.metrics ?? {},
    heatmap_regions: verdict?.heatmap?.regions ?? [],
  });

  const handleCopyTelemetry = async () => {
    const payload = JSON.stringify(getTelemetryPayload(), null, 2);
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(payload);
      } else {
        const textArea = document.createElement("textarea");
        textArea.value = payload;
        textArea.style.position = "fixed";
        textArea.style.left = "-9999px";
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        document.execCommand("copy");
        document.body.removeChild(textArea);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error("Falha ao copiar telemetria:", err);
    }
  };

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

      <div className="telemetry-section">
        <div className="telemetry-bar">
          <button
            type="button"
            className={`copy-telemetry-btn ${copied ? "copied" : ""}`}
            onClick={handleCopyTelemetry}
            title="Copiar dados completos de telemetria em JSON com um clique"
          >
            {copied ? (
              <>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
                <span>Telemetria copiada!</span>
              </>
            ) : (
              <>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                  <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                </svg>
                <span>Copiar Telemetria</span>
              </>
            )}
          </button>
        </div>

        <details className="telemetry">
          <summary>Ver JSON da telemetria</summary>
          <pre>{JSON.stringify(getTelemetryPayload(), null, 2)}</pre>
        </details>
      </div>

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
