// Service worker de Guionista: guarda la app en caché para usarla sin conexión.
// IMPORTANTE: cada vez que cambies cualquier archivo de la app, sube el número de VERSION
// para que el iPad descargue la versión nueva la próxima vez que tenga conexión.
const VERSION = 'v3';
const CACHE = 'guionista-' + VERSION;

const FILES = [
  './',
  './index.html',
  './manifest.json',
  './css/app.css',
  './js/i18n.js',
  './js/fonts.js',
  './js/core.js',
  './js/formats.js',
  './js/editor.js',
  './js/dossier.js',
  './js/app.js',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('guionista-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // p. ej. miniaturas de YouTube: directo a la red

  // Abrir la app (navegación): siempre la copia guardada de index.html
  if (req.mode === 'navigate') {
    event.respondWith(
      caches.match('./index.html').then(r => r || fetch(req))
    );
    return;
  }

  // Resto de archivos: primero la caché, si no está, la red (y se guarda)
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then(cached => {
      if (cached) return cached;
      return fetch(req).then(res => {
        if (res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req, copy));
        }
        return res;
      });
    })
  );
});
