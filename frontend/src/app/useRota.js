import { useEffect, useState } from "react";
import { lerRota } from "./rotas";

/** Rota atual a partir do hash da URL; atualiza no evento hashchange. */
export function useRota() {
  const [rota, setRota] = useState(() => lerRota(window.location.hash));
  useEffect(() => {
    const aoMudar = () => setRota(lerRota(window.location.hash));
    window.addEventListener("hashchange", aoMudar);
    return () => window.removeEventListener("hashchange", aoMudar);
  }, []);
  return rota;
}
