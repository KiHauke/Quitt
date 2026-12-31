// Macht die App offline nutzbar. Die App-Dateien kommen bevorzugt frisch aus dem Netz,
// die großen Bibliotheken in lib/ nach dem ersten Laden aus dem Cache.
// Beim Austausch von Dateien in lib/ die Versionsnummer erhöhen.
const PREFIX = 'quitt-';
const CACHE = PREFIX + 'v1';
const HUELLE = ['./', 'app.css', 'manifest.webmanifest', 'icons/icon-192.png',
  'js/app.js', 'js/db.js', 'js/format.js', 'js/blatt.js', 'js/beleg.js', 'js/parser.js',
  'js/ui.js', 'js/abos.js', 'js/termin.js'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(HUELLE.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  // Nur eigene Caches aufräumen: Auf github.io teilen sich alle Projekte eine Domain.
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const istLib = url.href.startsWith(new URL('lib/', self.registration.scope).href);
  e.respondWith(istLib ? cacheZuerst(e.request) : netzZuerst(e.request));
});

async function cacheZuerst(req) {
  const cache = await caches.open(CACHE);
  return (await cache.match(req)) || laden(req, cache);
}
async function netzZuerst(req) {
  const cache = await caches.open(CACHE);
  try {
    // no-cache: beim Server nachfragen, damit nie alte und neue Dateien gemischt laufen
    return await laden(req, cache, { cache: 'no-cache' });
  } catch (err) {
    const treffer = await cache.match(req, { ignoreSearch: true })
      || (req.mode === 'navigate' && await cache.match('./'));
    if (treffer) return treffer;
    throw err;
  }
}
async function laden(req, cache, optionen) {
  const antwort = await fetch(req, optionen);
  if (antwort.status === 200) await cache.put(req, antwort.clone());
  return antwort;
}
