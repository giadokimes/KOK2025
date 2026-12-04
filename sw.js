const CACHE_VERSION = 'kok-v47';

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
  './vehicle-check.js',
  './first-aid.js',
  './privacy.html',
  './cpr-card.png',
  './aed-card.png',
  './fonts/inter.css',
  './fonts/inter-greek-wght-normal.woff2',
  './fonts/inter-greek-ext-wght-normal.woff2',
  './fonts/inter-latin-wght-normal.woff2',
  './fonts/inter-latin-ext-wght-normal.woff2',
  './icon-192-v2.png',
  './icon-512-v2.png',
  './logo-header.png',
  './icon-maskable-512.png',
  './apple-touch-icon.png',
  './favicon-v2.ico',
  './logo-48-v2.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then(async (cache) => {
      await Promise.allSettled(
        CORE_URLS.map(url =>
          cache.add(url).catch(err => {
            console.warn('Cache miss:', url, err);
          })
        )
      );
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((key) => key !== CACHE_VERSION).map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);

  // Μόνο same-origin. Οι κλήσεις σε geocoding/OpenCar δεν περνούν από την cache,
  // ώστε να μην αποθηκεύονται συντεταγμένες GPS στη συσκευή.
  if (url.origin !== self.location.origin) return;

  const path = url.pathname.toLowerCase();

  const isDynamic =
    path.endsWith('.json') ||
    path.endsWith('.js') ||
    path.endsWith('.html') ||
    path.endsWith('.css') ||
    path.endsWith('/');

  if (isDynamic) {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          if (response && response.status === 200) {
            const clone = response.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put(event.request, clone));
          }
          return response;
        })
        .catch(() =>
          caches.match(event.request).then((hit) => {
            if (hit) return hit;
            if (event.request.mode === 'navigate') return caches.match('./index.html');
            return Response.error();
          })
        )
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((response) => {
        if (response && response.status === 200) {
          const clone = response.clone();
          caches.open(CACHE_VERSION).then((cache) => cache.put(event.request, clone));
        }
        return response;
      });
    })
  );
});

// ============================================================
// PUSH — ειδοποιήσεις νομοθεσίας
// ============================================================
self.addEventListener('push', (event) => {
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

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || './';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => {
      for (const c of cs) { if ('focus' in c) return c.focus(); }
      if (self.clients.openWindow) return self.clients.openWindow(url);
    })
  );
});
