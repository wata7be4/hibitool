const CACHE_NAME = 'hibitool-shell-v1';
const MAX_ASSET_ENTRIES = 40;
const PRECACHE_URLS = [
  './',
  './manifest.webmanifest',
  './favicon.svg',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

async function trimAssetCache(cache, scopePath) {
  const keys = await cache.keys();
  const assetPrefix = `${scopePath}assets/`;
  const assetKeys = keys.filter((req) => {
    try {
      return new URL(req.url).pathname.startsWith(assetPrefix);
    } catch {
      return false;
    }
  });
  const excess = assetKeys.length - MAX_ASSET_ENTRIES;
  if (excess > 0) {
    await Promise.all(assetKeys.slice(0, excess).map((req) => cache.delete(req)));
  }
}

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  let url;
  let scopePath;
  try {
    url = new URL(event.request.url);
    scopePath = new URL(self.registration.scope).pathname;
  } catch {
    return;
  }

  if (url.origin !== self.location.origin) return;
  if (!url.pathname.startsWith(scopePath)) return;

  const relPath = url.pathname.slice(scopePath.length);

  // Network-First for HTML shell and daily-updated metadata so 02:00 JST updates appear immediately
  const isNetworkFirst =
    event.request.mode === 'navigate' ||
    relPath === '' ||
    relPath === 'index.html' ||
    relPath === 'evolution-log.json' ||
    relPath === 'manifest.webmanifest';

  if (isNetworkFirst) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        try {
          const response = await fetch(event.request, { cache: 'no-cache' });
          if (response && response.ok) {
            cache.put(event.request, response.clone());
          }
          return response;
        } catch {
          const cached = await cache.match(event.request);
          if (cached) return cached;
          if (event.request.mode === 'navigate') {
            const shell = await cache.match('./');
            if (shell) return shell;
          }
          throw new Error('Offline and no cached response available.');
        }
      }),
    );
    return;
  }

  // Cache-First for content-hashed immutable Vite bundles
  if (relPath.startsWith('assets/')) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(event.request);
        if (cached) return cached;
        const response = await fetch(event.request);
        if (response && response.ok) {
          cache.put(event.request, response.clone());
          trimAssetCache(cache, scopePath);
        }
        return response;
      }),
    );
    return;
  }

  // Stale-While-Revalidate for icons and other same-origin static files
  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(event.request);
      const networkPromise = fetch(event.request)
        .then((response) => {
          if (response && response.ok) {
            cache.put(event.request, response.clone());
          }
          return response;
        })
        .catch(() => null);

      if (cached) {
        return cached;
      }
      const networkResponse = await networkPromise;
      if (networkResponse) return networkResponse;
      throw new Error('Offline and no cached response available.');
    }),
  );
});
