/* Guarda la app en el teléfono para que abra sin señal. Lo llena vite.config.ts al construir.
   Una versión nueva espera a que cierres la app: nunca cambia nada a mitad de uso */
const CAJA = "finarch-__VERSION__";
const ARCHIVOS = __ARCHIVOS__;

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CAJA).then(c => c.addAll(ARCHIVOS.map(u => new Request(u, { cache: "reload" })))));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith("finarch-") && x !== CAJA).map(x => caches.delete(x)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const { request: r } = e;
  if (r.method !== "GET" || new URL(r.url).origin !== location.origin) return;
  const ruta = new URL(r.url).pathname, clave = r.mode === "navigate" ? (ARCHIVOS.includes(ruta) ? ruta : "/") : r;
  e.respondWith(caches.open(CAJA).then(c => c.match(clave)).then(x => x || fetch(r)));
});
