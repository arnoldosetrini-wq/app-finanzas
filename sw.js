// Modo sin conexión. Si cambiás algún archivo, subí el número de versión
// para que los celulares descarguen la copia nueva.
const VERSION = 'finanzas-v11';
const ARCHIVOS = [
  './',
  './index.html',
  './styles.css',
  './logica.js',
  './cifrado.js',
  './app/estado.js',
  './app/util.js',
  './app/render.js',
  './app/vistas/inicio.js',
  './app/vistas/movimientos.js',
  './app/vistas/calendario.js',
  './app/vistas/cargar.js',
  './app/vistas/cuentas.js',
  './app/vistas/ajustes.js',
  './app/acciones.js',
  './app/eventos.js',
  './app/main.js',
  './manifest.webmanifest',
  './icon.svg',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png'
];

self.addEventListener('install', (evento) => {
  evento.waitUntil(caches.open(VERSION).then((c) => c.addAll(ARCHIVOS)));
  self.skipWaiting();
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    caches.keys()
      .then((claves) => Promise.all(claves.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Primero la red (para tener la última versión); si no hay conexión, la copia guardada.
self.addEventListener('fetch', (evento) => {
  const req = evento.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  evento.respondWith(
    fetch(req)
      .then((resp) => {
        // Solo se guardan respuestas correctas, no páginas de error.
        if (resp.ok) {
          const copia = resp.clone();
          caches.open(VERSION).then((c) => c.put(req, copia));
        }
        return resp;
      })
      .catch(() => caches.match(req))
  );
});
