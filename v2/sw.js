// Dirección antigua de Coach (v2/): este service worker solo se borra a sí mismo y limpia su caché.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('coach-')).map(k => caches.delete(k))))
    .then(() => self.registration.unregister())
));
