const APP_CACHE = 'amuley-app-v2';
const API_CACHE = 'amuley-api-v1';
const TILE_CACHE = 'amuley-tiles-v1';

const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/amuley-logo.svg',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/pwa-maskable-512x512.png',
  '/apple-touch-icon.png',
  '/data/amuley_parcelas.geojson',
];

const TILE_HOSTS = new Set([
  'server.arcgisonline.com',
  'tile.openstreetmap.org',
  's3.amazonaws.com',
]);

const FONT_HOSTS = new Set(['fonts.googleapis.com', 'fonts.gstatic.com']);

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(APP_CACHE)
      .then((cache) =>
        Promise.allSettled(
          PRECACHE_URLS.map((url) =>
            fetch(url, { cache: 'reload' }).then((res) => {
              if (res && res.ok) {
                return cache.put(url, res);
              }
              return undefined;
            })
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  const validCaches = new Set([APP_CACHE, API_CACHE, TILE_CACHE]);
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.map((key) => {
            if (!validCaches.has(key)) {
              return caches.delete(key);
            }
            return Promise.resolve(false);
          })
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || data.type !== 'CACHE_URLS' || !Array.isArray(data.urls)) return;

  const urls = data.urls.filter((u) => typeof u === 'string' && u.length > 0);
  event.waitUntil(
    caches.open(APP_CACHE).then((cache) =>
      Promise.allSettled(
        urls.map((url) =>
          fetch(url).then((res) => {
            if (res && (res.ok || res.type === 'opaque')) {
              return cache.put(url, res);
            }
            return undefined;
          })
        )
      )
    )
  );
});

function isTileRequest(url) {
  if (url.hostname === 's3.amazonaws.com') {
    return url.pathname.includes('elevation-tiles-prod');
  }
  return TILE_HOSTS.has(url.hostname);
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // Never cache admin mutations/auth or lead submissions
  if (url.pathname.startsWith('/api/admin') || url.pathname === '/api/leads') {
    return;
  }

  // 1. Satellite / OSM / DEM terrain tiles: Cache-First so preloaded field packs work offline
  if (isTileRequest(url)) {
    event.respondWith(
      caches.open(TILE_CACHE).then(async (cache) => {
        const cached = await cache.match(request.url);
        if (cached) return cached;
        try {
          const networkRes = await fetch(request);
          if (networkRes && (networkRes.ok || networkRes.type === 'opaque')) {
            cache.put(request.url, networkRes.clone());
          }
          return networkRes;
        } catch {
          return Response.error();
        }
      })
    );
    return;
  }

  // 2. Google Fonts: Cache-First with network refresh fallback
  if (FONT_HOSTS.has(url.hostname)) {
    event.respondWith(
      caches.open(APP_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        try {
          const networkRes = await fetch(request);
          if (networkRes && (networkRes.ok || networkRes.type === 'opaque')) {
            cache.put(request, networkRes.clone());
          }
          return networkRes;
        } catch {
          return Response.error();
        }
      })
    );
    return;
  }

  // Only handle same-origin requests from here on
  if (url.origin !== self.location.origin) return;

  // Never intercept Vite dev internals, node_modules, TS sources, or dedicated workers
  if (
    request.destination === 'worker' ||
    request.destination === 'sharedworker' ||
    url.pathname.startsWith('/@vite/') ||
    url.pathname.startsWith('/@fs/') ||
    url.pathname.startsWith('/@id/') ||
    url.pathname.startsWith('/@react-refresh') ||
    url.pathname.startsWith('/node_modules/') ||
    (url.pathname.startsWith('/src/') && /\.(ts|tsx|js|jsx|css)$/.test(url.pathname))
  ) {
    return;
  }

  // 3. Public API endpoints (/api/proyecto, /api/indicadores): Network-First with API cache fallback
  if (url.pathname === '/api/proyecto' || url.pathname === '/api/indicadores') {
    event.respondWith(
      caches.open(API_CACHE).then(async (cache) => {
        try {
          const networkRes = await fetch(request);
          if (networkRes && networkRes.ok) {
            cache.put(url.pathname, networkRes.clone());
          }
          return networkRes;
        } catch {
          const cached =
            (await cache.match(url.pathname)) || (await cache.match(request));
          if (cached) return cached;
          return new Response(
            JSON.stringify({ offline: true, error: 'Sin conexión a internet.' }),
            {
              status: 503,
              headers: { 'Content-Type': 'application/json' },
            }
          );
        }
      })
    );
    return;
  }

  // 4. App navigation: Network-First with fallback to cached root shell
  if (request.mode === 'navigate') {
    event.respondWith(
      caches.open(APP_CACHE).then(async (cache) => {
        try {
          const networkRes = await fetch(request);
          if (networkRes && networkRes.ok) {
            cache.put('/', networkRes.clone());
          }
          return networkRes;
        } catch {
          return (
            (await cache.match('/')) ||
            (await cache.match('/index.html')) ||
            Response.error()
          );
        }
      })
    );
    return;
  }

  // 5. Same-origin app assets (JS, CSS, GeoJSON, SVG, PNG, JPG): Network-First with Cache fallback
  event.respondWith(
    caches.open(APP_CACHE).then(async (cache) => {
      try {
        const networkRes = await fetch(request);
        if (networkRes && networkRes.ok) {
          cache.put(request, networkRes.clone());
        }
        return networkRes;
      } catch {
        const cached = await cache.match(request);
        if (cached) return cached;
        return Response.error();
      }
    })
  );
});
