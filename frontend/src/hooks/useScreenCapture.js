import { useCallback, useEffect, useRef, useState } from "react";

/** Captura de aba/janela via Screen Capture API. O <video> precisa estar sempre no DOM. */
export function useScreenCapture() {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [active, setActive] = useState(false);
  const [error, setError] = useState(null);

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setActive(false);
  }, []);

  const start = useCallback(async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { 
          displaySurface: "browser", 
          width: { ideal: 1280 },
          height: { ideal: 720 },
          frameRate: { ideal: 30 } 
        }, 
        audio: false,
        selfBrowserSurface: "exclude", // não oferece a própria aba do Escudo
        surfaceSwitching: "include",
      });
      // O usuário clicou em "Parar compartilhamento" na barra do Chrome
      stream.getVideoTracks()[0].addEventListener("ended", stop);
      streamRef.current = stream;
      videoRef.current.srcObject = stream;
      await videoRef.current.play();
      setActive(true);
    } catch (e) {
      setError(e.name === "NotAllowedError" ? "Compartilhamento cancelado." : `Falha na captura: ${e.message}`);
    }
  }, [stop]);

  useEffect(() => stop, [stop]);
  return { videoRef, active, error, start, stop };
}
