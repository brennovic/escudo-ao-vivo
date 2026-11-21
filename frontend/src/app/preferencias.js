// Preferências de leitura (Q3): tamanho da letra e alto contraste.
// Ficam só neste aparelho e não são dado pessoal; mesmo assim, só guardamos o que reconhecemos.

export const CHAVE_PREFERENCIAS = "veraz-jovem:preferencias:v1";
export const NIVEIS_LETRA = ["normal", "grande", "maior"];
export const PADRAO = Object.freeze({ letra: 0, contraste: false });

function storagePadrao() {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function sanearPreferencias(bruto) {
  const letra = Number.isInteger(bruto?.letra) && bruto.letra >= 0 && bruto.letra < NIVEIS_LETRA.length ? bruto.letra : 0;
  return { letra, contraste: bruto?.contraste === true };
}

export function carregarPreferencias(storage = storagePadrao()) {
  try {
    const texto = storage?.getItem(CHAVE_PREFERENCIAS);
    return texto ? sanearPreferencias(JSON.parse(texto)) : { ...PADRAO };
  } catch {
    return { ...PADRAO };
  }
}

export function salvarPreferencias(prefs, storage = storagePadrao()) {
  try {
    const limpo = sanearPreferencias(prefs);
    if (limpo.letra === PADRAO.letra && limpo.contraste === PADRAO.contraste) storage?.removeItem(CHAVE_PREFERENCIAS);
    else storage?.setItem(CHAVE_PREFERENCIAS, JSON.stringify(limpo));
    return true;
  } catch {
    return false;
  }
}

export function apagarPreferencias(storage = storagePadrao()) {
  try {
    storage?.removeItem(CHAVE_PREFERENCIAS);
  } catch {
    // sem storage: nada a apagar
  }
}

/** Aplica no <html>: data-letra="grande|maior" e data-contraste="alto". */
export function aplicarPreferencias(prefs, raiz = typeof document !== "undefined" ? document.documentElement : null) {
  if (!raiz) return;
  const { letra, contraste } = sanearPreferencias(prefs);
  if (letra) raiz.dataset.letra = NIVEIS_LETRA[letra];
  else delete raiz.dataset.letra;
  if (contraste) raiz.dataset.contraste = "alto";
  else delete raiz.dataset.contraste;
}

/** Tudo o que o Veraz Jovem guardou neste aparelho (para a página "Seus dados"). */
export function lerDadosDoAparelho(storage = storagePadrao()) {
  const dados = [];
  try {
    for (let i = 0; i < (storage?.length ?? 0); i++) {
      const chave = storage.key(i);
      if (!chave?.startsWith("veraz-jovem:")) continue;
      let valor = storage.getItem(chave);
      try {
        valor = JSON.stringify(JSON.parse(valor), null, 2);
      } catch {
        // mostra como está
      }
      dados.push({ chave, valor });
    }
  } catch {
    // sem storage: nada guardado
  }
  return dados.sort((a, b) => a.chave.localeCompare(b.chave));
}
