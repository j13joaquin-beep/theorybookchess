/* TheoryBookChess service worker: keeps the Stockfish engines on this device after the first
   download, so High accuracy analysis never has to download its 99 MB again. Nothing else is cached. */
const ENGINE_CACHE = 'tbc-engines-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('tbc-engines-') && k !== ENGINE_CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || !url.pathname.includes('/assets/stockfish/stockfish-')) return;
  e.respondWith((async () => {
    const cache = await caches.open(ENGINE_CACHE);
    const key = url.origin + url.pathname;          // ignore ?v= cache busters
    const hit = await cache.match(key);
    if (hit) return hit;
    const res = await fetch(e.request);
    if (res.ok && res.status === 200) cache.put(key, res.clone()).catch(() => {});
    return res;
  })());
});
