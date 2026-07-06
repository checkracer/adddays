/* AddDays service worker — offline shell + future push.
   Conservative: network-first for same-origin pages, NEVER touches /api/* or
   cross-origin (Clerk/fonts), so it can't break auth or stale the API. */
const CACHE = 'adddays-pwa-v1';

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;        // leave Clerk / Google Fonts alone
  if (url.pathname.startsWith('/api/')) return;       // never cache the API
  e.respondWith((async () => {
    try {
      const net = await fetch(req);
      const cache = await caches.open(CACHE);
      cache.put(req, net.clone());
      return net;
    } catch (err) {
      const cached = await caches.match(req);
      if (cached) return cached;
      if (req.mode === 'navigate') {
        const idx = await caches.match('/');
        if (idx) return idx;
      }
      throw err;
    }
  })());
});

/* Web Push (ready for the next phase — needs VAPID keys + a sender). */
self.addEventListener('push', (e) => {
  let data = {};
  try { data = e.data ? e.data.json() : {}; } catch (x) {}
  const title = data.title || 'AddDays';
  e.waitUntil(self.registration.showNotification(title, {
    body: data.body || '',
    icon: '/assets/icon.svg',
    badge: '/assets/icon.svg',
    data: data.url || '/'
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.openWindow(e.notification.data || '/'));
});
