// Файл создаёт tools/build-sw.mjs, вручную не менять.
const CACHE = 'robot-workshop-16aadec8194a';
const FILES = [
  "index.html",
  "manifest.webmanifest",
  "css/style.css",
  "js/art.js",
  "js/audio.js",
  "js/data.js",
  "js/economy.js",
  "js/main.js",
  "js/store.js",
  "js/ui.js",
  "js/view.js",
  "fonts/rubik-cyrillic-wght-normal.woff2",
  "fonts/rubik-latin-wght-normal.woff2",
  "icons/icon-180.png",
  "icons/icon-192.png",
  "icons/icon-512-maskable.png",
  "icons/icon-512.png"
];

self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('robot-workshop-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
// Всё берётся из памяти телефона. Новая версия скачивается в фоне и включается целиком.
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url); if (r.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async c => {
    const hit = await c.match(r, { ignoreSearch: true }) || (r.mode === 'navigate' && await c.match('index.html'));
    return hit || fetch(r);
  }));
});
