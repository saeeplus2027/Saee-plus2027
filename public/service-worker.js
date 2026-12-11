'use strict';

// Versioned with the site release so browsers install the current worker.
const SAEE_SW_VERSION = '20261211-cache-refresh-v2';

self.addEventListener('install', event => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    // The site does not use an offline asset cache. Remove stale Saee caches
    // left by earlier experiments, then take control of open pages.
    const cacheNames = await caches.keys();
    await Promise.all(cacheNames.filter(name => name.startsWith('saee-plus-')).map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});


// Keep navigations current. API requests and other cross-origin requests are
// deliberately left untouched; they continue to use their existing behavior.
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || request.mode !== 'navigate') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(fetch(request, { cache: 'no-store' }));
});

self.addEventListener('push', event => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (_) {
    data = { title: 'سعي بلس', body: event.data ? event.data.text() : '' };
  }
  const title = data.title || 'إشعار جديد من سعي بلس';
  const options = {
    body: data.body || 'يوجد تحديث جديد على سعي بلس.',
    icon: '/assets/saee-icon-20261211.png?v=' + SAEE_SW_VERSION,
    badge: '/assets/saee-icon-20261211.png?v=' + SAEE_SW_VERSION,
    tag: data.tag || 'saee-notification',
    renotify: false,
    data: { url: data.url || '/#home' }
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || '/#home', self.location.origin).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      if (client.url.startsWith(self.location.origin) && 'focus' in client) {
        await client.navigate(target);
        return client.focus();
      }
    }
    if (self.clients.openWindow) return self.clients.openWindow(target);
  })());
});
