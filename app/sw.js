// Fotos — service worker (para instalarla como app). La pantalla SIEMPRE se baja de internet;
// la copia guardada se usa solo sin conexión. El servidor y las fotos de ML no se tocan.
const CACHE = 'mikra-fotos-v1';
const ARCHIVOS = ['./', './index.html', './app.css', './app.js', './manifest.json', './icon-192.png', './icon-512.png'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(ks => Promise.all(ks.filter(k => k.startsWith('mikra-fotos-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return;
  e.respondWith(fetch(e.request, { cache: 'no-store' })
    .then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(k => k.put(e.request, c)); } return r; })
    .catch(() => caches.open(CACHE).then(k => k.match(e.request, { ignoreSearch: true })).then(r => r || Response.error())));
});
