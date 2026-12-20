const CACHE_NAME = 'jci-app-shell-__CACHE_VERSION__';
const PRECACHE = __PRECACHE_ASSETS__;
const STATIC_EXTENSIONS = /\.(?:js|mjs|css|png|jpe?g|webp|gif|svg|ico|woff2?|ttf|eot|webmanifest)(?:$|\?)/i;

function isSafeStaticRequest(request) {
  if (request.method !== 'GET') return false;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return false;
  return STATIC_EXTENSIONS.test(url.pathname) || request.destination === 'style' ||
    request.destination === 'script' || request.destination === 'image' || request.destination === 'font';
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE)).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys
        .filter((key) => key.startsWith('jci-app-shell-') && key !== CACHE_NAME)
        .map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (/^\/api(?:\/|$)/.test(url.pathname)) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
          event.waitUntil(
            caches.open(CACHE_NAME)
              .then((cache) => cache.put('/index.html', response.clone()))
              .catch(() => undefined),
          );
          }
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_NAME);
          return (await cache.match('/index.html')) || (await cache.match('/')) || Response.error();
        }),
    );
    return;
  }

  if (isSafeStaticRequest(request)) {
    event.respondWith(
      (async () => {
        const cached = await caches.match(request);
        if (cached) return cached;
        const response = await fetch(request);
        if (response.ok) {
          try {
            const cache = await caches.open(CACHE_NAME);
            await cache.put(request, response.clone());
          } catch {
            // Return the network response even when this browser cannot store it.
          }
        }
        return response;
      })().catch(async () => (await caches.match(request)) || Response.error()),
    );
  }
});
