// matchMedia com fallback (jsdom e navegadores antigos não têm).
export function combina(query) {
  try {
    return typeof globalThis.matchMedia === "function" && globalThis.matchMedia(query).matches;
  } catch {
    return false;
  }
}
