const CACHE_NAME = 'pwa-cache-v2026-12-23-final';
const SCOPE_PREFIX = '/pwa_noon/';
const CORE_ASSETS = [
  '/pwa_noon/',
  '/pwa_noon/index.html',
];

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (!url.pathname.startsWith(SCOPE_PREFIX)) return;

  event.respondWith(networkFirstWithTimeout(request, 4000));
});

async function networkFirstWithTimeout(request, timeoutMs) {
  const cache = await caches.open(CACHE_NAME);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const networkResponse = await fetch(request, {
      cache: 'no-store',
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (networkResponse && networkResponse.ok && networkResponse.type === 'basic') {
      cache.put(request, networkResponse.clone());
    }
    return networkResponse;
  } catch (err) {
    clearTimeout(timer);

    // 1. 先精準比對
    const exactMatch = await cache.match(request);
    if (exactMatch) return exactMatch;

    // 2. 導覽分頁（例如帶 ?tab=2）退回忽略 query 的同路徑快取
    if (request.mode === 'navigate') {
      const pathMatch = await cache.match(request, { ignoreSearch: true });
      if (pathMatch) return pathMatch;

      const indexFallback = await cache.match('/pwa_noon/index.html');
      if (indexFallback) return indexFallback;
    }

    throw err;
  }
}