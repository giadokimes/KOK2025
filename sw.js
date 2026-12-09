// ============================================================
// sw.js — Service Worker (kok-v59)
// Core precache + πινακίδες SVG offline + push notifications.
// Οι κλήσεις σε geocoding/OpenCar ΔΕΝ περνούν από την cache.
// ============================================================

const CACHE_VERSION = 'kok-v59';
const RUNTIME_CACHE = CACHE_VERSION + '-rt';
const MAX_RUNTIME_ENTRIES = 80;

const CORE_URLS = [
  './',
  './index.html',
  './manifest.json',
  './styles.css',
  './icons.js',
  './data.js',
  './data-version.json',
  './law-meta.json',
  './synonyms.js',
  './keywords.js',
  './scenarios.js',
  './signs.js',
  './signs-data.json',
  './ota.js',
  './ota-data.json',
  './app.js',
  './ui.js',
  './push.js',
  './law-and-push-ui.js',
  './quick-actions.js',
  './recidivism.js',
  './sanction-calc.js',
  './preflight.js',
  './services.js',
  './ledger.js',
  './docket.js',
  './dashboard.js',
  './layout.js',
  './push-doctor.js',
  './vehicle-check.js',
  './first-aid.js',
  './privacy.html',
  './fonts/inter.css',
  './fonts/inter-greek-wght-normal.woff2',
  './fonts/inter-greek-ext-wght-normal.woff2',
  './fonts/inter-latin-wght-normal.woff2',
  './fonts/inter-latin-ext-wght-normal.woff2',
  './icon-192-v2.png',
  './icon-512-v2.png',
  './icon-maskable-512.png',
  './logo-header.png',
  './logo-48-v2.png',
  './apple-touch-icon.png',
  './favicon-v2.ico'
];

// ------------------------------------------------------------
// INSTALL — core + όλες οι πινακίδες από το signs-data.json
// Τα cpr-card.png / aed-card.png (3 MB) δεν χρησιμοποιούνται πλέον:
// το first-aid.js σχεδιάζει τις κάρτες με SVG.
// ------------------------------------------------------------
async function precacheSigns(cache) {
  try {
    let res = await cache.match('./signs-data.json');
    if (!res) res = await fetch('./signs-data.json', { cache: 'no-cache' });
    if (!res || !res.ok) return;
    const map = await res.json();
    const urls = Object.values(map || {}).filter(function (u) {
      return typeof u === 'string' && u.length > 0;
    });
    await Promise.allSettled(urls.map(function (u) {
      return cache.add(u).catch(function () {});
    }));
  } catch (e) {
    console.warn('Signs precache skipped:', e);
  }
}

self.addEventListener('install', function (event) {
  event.waitUntil((async function () {
    const cache = await caches.open(CACHE_VERSION);
    await Promise.allSettled(CORE_URLS.map(function (url) {
      return cache.add(url).catch(function (err) {
        console.warn('Cache miss:', url, err);
      });
    }));
    await precacheSigns(cache);
    return self.skipWaiting();
  })());
});

// ------------------------------------------------------------
// ACTIVATE
// ------------------------------------------------------------
self.addEventListener('activate', function (event) {
  event.waitUntil((async function () {
    const keep = new Set([CACHE_VERSION, RUNTIME_CACHE]);
    const keys = await caches.keys();
    await Promise.all(keys.filter(function (k) { return !keep.has(k); })
      .map(function (k) { return caches.delete(k); }));
    await self.clients.claim();
  })());
});

// Το ui.js στέλνει SKIP_WAITING όταν εντοπίσει νέα έκδοση.
self.addEventListener('message', function (event) {
  const data = event.data;
  if (data && (data.type === 'SKIP_WAITING' || data === 'skipWaiting')) {
    self.skipWaiting();
  }
});

// ------------------------------------------------------------
// RUNTIME CACHE — με όριο, για να μη μεγαλώνει απεριόριστα
// ------------------------------------------------------------
async function trimRuntime() {
  try {
    const cache = await caches.open(RUNTIME_CACHE);
    const keys = await cache.keys();
    const excess = keys.length - MAX_RUNTIME_ENTRIES;
    for (let i = 0; i < excess; i++) {
      await cache.delete(keys[i]);
    }
  } catch (e) { /* αγνοείται */ }
}

// ------------------------------------------------------------
// FETCH
// ------------------------------------------------------------
self.addEventListener('fetch', function (event) {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);

  // Μόνο same-origin. Οι κλήσεις σε geocoding/OpenCar δεν αποθηκεύονται,
  // ώστε να μη μένει ιστορικό συντεταγμένων στη συσκευή.
  if (url.origin !== self.location.origin) return;

  const path = url.pathname.toLowerCase();
  const isDynamic =
    path.endsWith('.json') ||
    path.endsWith('.js') ||
    path.endsWith('.html') ||
    path.endsWith('.css') ||
    path.endsWith('/');

  if (isDynamic) {
    event.respondWith((async function () {
      try {
        const response = await fetch(event.request);
        if (response && response.status === 200) {
          const clone = response.clone();
          try {
            const cache = await caches.open(CACHE_VERSION);
            await cache.put(event.request, clone);
          } catch (e) { /* quota */ }
        }
        return response;
      } catch (err) {
        const hit = await caches.match(event.request);
        if (hit) return hit;
        if (event.request.mode === 'navigate') {
          const shell = await caches.match('./index.html');
          if (shell) return shell;
        }
        return Response.error();
      }
    })());
    return;
  }

  event.respondWith((async function () {
    const cached = await caches.match(event.request);
    if (cached) return cached;
    try {
      const response = await fetch(event.request);
      if (response && response.status === 200) {
        const clone = response.clone();
        try {
          const cache = await caches.open(RUNTIME_CACHE);
          await cache.put(event.request, clone);
          event.waitUntil(trimRuntime());
        } catch (e) { /* quota */ }
      }
      return response;
    } catch (err) {
      return Response.error();
    }
  })());
});

// ------------------------------------------------------------
// PUSH — ειδοποιήσεις νομοθεσίας
// ------------------------------------------------------------
self.addEventListener('push', function (event) {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch (e) {}
  const title = d.title || 'ΚΟΚ Τσέπης';
  const options = {
    body: d.body || 'Νέα ενημέρωση νομοθεσίας.',
    icon: './icon-192-v2.png',
    badge: './icon-192-v2.png',
    tag: d.tag || 'kok-law-update',
    data: { url: d.url || './' }
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || './';
  event.waitUntil((async function () {
    const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of list) {
      if ('focus' in c) return c.focus();
    }
    if (self.clients.openWindow) return self.clients.openWindow(target);
  })());
});
