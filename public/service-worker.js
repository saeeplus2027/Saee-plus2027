"use strict";

// Saee Plus Service Worker — safe network pass-through release.
// Deliberately has NO fetch handler and does NOT cache site pages or assets.
// Normal requests continue directly to GitHub Pages / Supabase API as usual.
const SAEE_SW_RELEASE = '2026-12-11-safe-v5';

self.addEventListener('install', event => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', event => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', event => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (_) {
    data = { title: 'سعي بلس', body: event.data ? event.data.text() : '' };
  }

  const icon = '/assets/saee-icon-20261211.png';
  const options = {
    body: data.body || 'يوجد تحديث جديد على سعي بلس.',
    icon,
    badge: icon,
    tag: data.tag || 'saee-notification',
    renotify: false,
    data: { url: data.url || '/#home', release: SAEE_SW_RELEASE }
  };

  event.waitUntil(self.registration.showNotification(data.title || 'إشعار جديد من سعي بلس', options));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();

  let destination;
  try {
    destination = new URL(event.notification.data?.url || '/#home', self.location.origin);
    if (destination.origin !== self.location.origin) {
      destination = new URL('/#home', self.location.origin);
    }
  } catch (_) {
    destination = new URL('/#home', self.location.origin);
  }

  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      let sameOrigin = false;
      try { sameOrigin = new URL(client.url).origin === self.location.origin; } catch (_) {}
      if (sameOrigin && 'focus' in client) {
        if (typeof client.navigate === 'function') await client.navigate(destination.href);
        return client.focus();
      }
    }
    if (self.clients.openWindow) return self.clients.openWindow(destination.href);
  })());
});
