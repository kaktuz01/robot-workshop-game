// Собирает sw.js: список файлов и версия по их содержимому. Запускать после любых изменений: npm run build
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
const root = new URL('../', import.meta.url), h = createHash('sha256');
const files = ['index.html', 'manifest.webmanifest', ...['css', 'js', 'fonts', 'icons'].flatMap(d => readdirSync(new URL(d, root)).filter(f => !f.endsWith('.txt')).sort().map(f => `${d}/${f}`))];
for (const f of files) h.update(f).update(readFileSync(new URL(f, root)));
writeFileSync(new URL('sw.js', root), `// Файл создаёт tools/build-sw.mjs, вручную не менять.
const CACHE = 'robot-workshop-${h.digest('hex').slice(0, 12)}';
const FILES = ${JSON.stringify(files, null, 2)};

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
`);
console.log('sw.js:', files.length, 'файлов');
