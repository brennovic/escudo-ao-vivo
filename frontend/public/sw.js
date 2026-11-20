// Service worker do Veraz Jovem (VJ-33): a jornada abre sem internet depois da 1ª visita.
// - Guarda o build e public/mediapipe/ (lista em precache.json, gerada no `npm run build`).
// - Só cuida de GET do próprio site. O backend do laboratório (127.0.0.1:8000), os links das
//   oportunidades e pedidos de vídeo com Range vão direto para a rede.
// - Não guarda nada do que o aluno digita: só arquivos do app.
const VERSAO = new URL(self.location.href).searchParams.get("v") || "dev";
const PREFIXO_CACHE = "veraz-jovem-";
const CACHE = `${PREFIXO_CACHE}${VERSAO}`;
const ESSENCIAIS = ["./", "index.html", "manifest.webmanifest"];

self.addEventListener("install", (evento) => {
  evento.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      let lista = [];
      try {
        const resposta = await fetch(`precache.json?v=${VERSAO}`, { cache: "no-store" });
        lista = (await resposta.json()).arquivos ?? [];
      } catch {
        // sem precache.json (ex.: modo dev): guarda só o essencial
      }
      const doApp = [...new Set([...ESSENCIAIS, ...lista.filter((a) => !a.startsWith("mediapipe/"))])];
      await cache.addAll(doApp); // se faltar algo do app, a instalação falha e tenta de novo depois
      // MediaPipe é grande: guarda o que der, sem travar a instalação.
      await Promise.allSettled(lista.filter((a) => a.startsWith("mediapipe/")).map((a) => cache.add(a)));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (evento) => {
  evento.waitUntil(
    (async () => {
      const nomes = await caches.keys();
      await Promise.all(nomes.filter((n) => n.startsWith(PREFIXO_CACHE) && n !== CACHE).map((n) => caches.delete(n)));
      await self.clients.claim();
    })(),
  );
});

async function redePrimeiro(pedido) {
  const cache = await caches.open(CACHE);
  try {
    const controle = new AbortController();
    const prazo = setTimeout(() => controle.abort(), 3000);
    const resposta = await fetch(pedido, { signal: controle.signal });
    clearTimeout(prazo);
    if (resposta.ok) cache.put("index.html", resposta.clone());
    return resposta;
  } catch {
    return (await cache.match("index.html", BUSCA)) || (await cache.match("./", BUSCA)) || Response.error();
  }
}

// ignoreVary: o servidor manda "Vary: Origin" e os <script type="module" crossorigin> pedem
// com cabeçalho Origin; sem isso o arquivo guardado nunca "bate" e a página fica em branco sem rede.
const BUSCA = { ignoreVary: true };

async function cachePrimeiro(pedido) {
  const cache = await caches.open(CACHE);
  const guardada = await cache.match(pedido, BUSCA);
  if (guardada) return guardada;
  const resposta = await fetch(pedido);
  if (resposta.ok && resposta.type === "basic") cache.put(pedido, resposta.clone());
  return resposta;
}

self.addEventListener("fetch", (evento) => {
  const pedido = evento.request;
  if (pedido.method !== "GET") return;
  const url = new URL(pedido.url);
  if (url.origin !== self.location.origin) return;
  if (pedido.headers.has("range")) return;
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/ws") || url.pathname.startsWith("/lab-media/")) return;
  if (pedido.mode === "navigate") {
    evento.respondWith(redePrimeiro(pedido));
    return;
  }
  evento.respondWith(cachePrimeiro(pedido));
});
