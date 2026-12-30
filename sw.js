// Offline support. The site's own files are always fetched fresh when there is a connection,
// so a new version shows up on the next load; the saved copy is only used when offline.
const CACHE = 'mitra-v3';
const CORE = [
  './', 'index.html', 'css/style.css', 'manifest.webmanifest', 'favicon.ico',
  'js/main.js', 'js/bot.js', 'js/worker.js', 'js/face.js', 'js/speech.js', 'js/visemes.js', 'js/brain.js', 'js/interact.js', 'js/sfx.js', 'js/icons.js',
  'assets/mascot.json', 'assets/head.png', 'assets/hands.png', 'assets/back.png',
  'icons/icon-192.png', 'icons/icon-512.png',
  'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js',
  'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/environments/RoomEnvironment.js',
  'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/loaders/GLTFLoader.js',
  'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/utils/BufferGeometryUtils.js',
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE).then((cache) => Promise.allSettled(CORE.map((url) => cache.add(url)))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function fresh(request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request, { cache: 'no-cache' });
    if (response.ok) cache.put(request, response.clone());
    return response;
  } catch (err) {
    const saved = await cache.match(request, { ignoreSearch: true });
    if (saved) return saved;
    if (request.mode === 'navigate') return (await cache.match('index.html')) || Response.error();
    throw err;
  }
}

// Libraries and fonts from other sites never change at a given address, so the saved copy is used first.
async function saved(request) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(request);
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok || response.type === 'opaque') cache.put(request, response.clone());
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin === self.location.origin) event.respondWith(fresh(request));
  else if (/jsdelivr\.net|fonts\.(googleapis|gstatic)\.com/.test(url.hostname)) event.respondWith(saved(request));
});
