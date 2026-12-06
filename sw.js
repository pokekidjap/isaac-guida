/* Service worker: rende la guida utilizzabile senza internet.
   Al primo avvio salva sul telefono tutti i file dell'app; poi li legge da lì.
   VERSIONE e FILE sono scritti da tools/costruisci.py: quando un file cambia, cambia la
   versione e il telefono scarica la nuova copia alla prima apertura con internet. */
const VERSIONE = "3277cd75f80a";
const FILE = ["./", "index.html", "manifest.webmanifest", "css/app.css", "js/app.js", "data/carte.json", "data/glossario.json", "data/meta.json", "data/obiettivi.json", "data/oggetti.json", "data/personaggi.json", "data/pillole.json", "data/sfide.json", "data/trinket.json", "icone/apple-touch-icon.png", "icone/icona-192.png", "icone/icona-512.png", "icone/icona-maskable-512.png", "icone/icona.svg"];

const CACHE = "isaac-guida-" + VERSIONE;

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(FILE.map((f) => new Request(f, { cache: "reload" }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((nomi) => Promise.all(nomi.filter((n) => n.startsWith("isaac-guida-") && n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    caches.open(CACHE).then(async (c) => {
      // le pagine (es. un link aperto con #/voce/...) usano sempre index.html
      const chiave = req.mode === "navigate" ? "./" : req;
      const salvata = await c.match(chiave, { ignoreSearch: true });
      if (salvata) return salvata;
      try {
        return await fetch(req);
      } catch (err) {
        return (await c.match("./")) || Response.error();
      }
    })
  );
});
