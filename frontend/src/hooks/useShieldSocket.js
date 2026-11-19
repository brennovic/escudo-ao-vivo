import { useCallback, useEffect, useRef, useState } from "react";
import { ACK_TIMEOUT_MS } from "../config";

/**
 * WebSocket com reconexão e "stop-and-wait": só envia um frame novo depois que o
 * anterior foi respondido. Se o Python engasgar, frames velhos são descartados em
 * vez de formar fila (latência sempre baixa, nada trava).
 */
export function useShieldSocket(url, enabled) {
  const wsRef = useRef(null);
  const inFlight = useRef(false);
  const watchdog = useRef(null);
  const seq = useRef(0);
  const [connected, setConnected] = useState(false);
  const [result, setResult] = useState(null);

  useEffect(() => {
    if (!enabled) return;
    let closed = false, retry = 0, timer;

    const connect = () => {
      const ws = new WebSocket(url);
      wsRef.current = ws;
      ws.onopen = () => { retry = 0; setConnected(true); };
      ws.onmessage = (ev) => {
        const msg = JSON.parse(ev.data);
        if (msg.type === "result" || msg.type === "error") {
          inFlight.current = false;
          clearTimeout(watchdog.current);
        }
        if (msg.type === "result") setResult(msg);
      };
      ws.onclose = () => {
        setConnected(false);
        inFlight.current = false;
        if (!closed) timer = setTimeout(connect, Math.min(1000 * 2 ** retry++, 5000));
      };
      ws.onerror = () => ws.close();
    };

    connect();
    return () => {
      closed = true;
      clearTimeout(timer);
      clearTimeout(watchdog.current);
      wsRef.current?.close();
      setConnected(false);
      setResult(null);
    };
  }, [url, enabled]);

  const sendFrame = useCallback((payload) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN || inFlight.current) return false;
    inFlight.current = true;
    ws.send(JSON.stringify({ type: "frame", seq: ++seq.current, ts: Date.now(), ...payload }));
    clearTimeout(watchdog.current);
    watchdog.current = setTimeout(() => { inFlight.current = false; }, ACK_TIMEOUT_MS);
    return true;
  }, []);

  const sendReset = useCallback((reason = "face_change") => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    inFlight.current = false;
    clearTimeout(watchdog.current);
    setResult(null);
    ws.send(JSON.stringify({ type: "reset", reason, ts: Date.now() }));
    return true;
  }, []);

  return { connected, result, sendFrame, sendReset };
}
