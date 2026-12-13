/* Service worker: funciona sin internet y recibe los avisos push.
   Si cambias archivos de la app, sube el número de VERSION para forzar la actualización. */
var VERSION = 'dv-v1';
var BASE = ['/', '/index.html', '/app.js', '/manifest.webmanifest', '/logo.jpg',
  '/icono-180.png', '/icono-192.png', '/icono-512.png',
  'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) {
    return Promise.all(BASE.map(function (u) { return c.add(u).catch(function () {}); }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  var propio = url.origin === self.location.origin;
  var cdn = /cdnjs\.cloudflare\.com|unpkg\.com/.test(url.hostname);
  if (!propio && !cdn) return;                 // Supabase y demás: siempre directo
  if (propio && url.pathname.indexOf('/api/') === 0) return;

  if (cdn) {                                   // librerías: primero la copia guardada
    e.respondWith(caches.match(req).then(function (r) {
      return r || fetch(req).then(function (res) {
        var copia = res.clone(); caches.open(VERSION).then(function (c) { c.put(req, copia); }); return res;
      });
    }));
    return;
  }
  // archivos de la app: primero internet (siempre lo más nuevo), si no hay, la copia guardada
  e.respondWith(fetch(req).then(function (res) {
    if (res.ok) { var copia = res.clone(); caches.open(VERSION).then(function (c) { c.put(req, copia); }); }
    return res;
  }).catch(function () {
    return caches.match(req).then(function (r) { return r || (req.mode === 'navigate' ? caches.match('/') : undefined); });
  }));
});

self.addEventListener('push', function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'La Dolce Vita Márquez', {
    body: d.body || '',
    icon: '/icono-192.png',
    badge: '/icono-192.png',
    data: { url: d.url || '/#tarjeta' }
  }));
});

self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var destino = (e.notification.data && e.notification.data.url) || '/#tarjeta';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (lista) {
    for (var i = 0; i < lista.length; i++) {
      if ('focus' in lista[i]) { lista[i].navigate && lista[i].navigate(destino); return lista[i].focus(); }
    }
    return self.clients.openWindow(destino);
  }));
});
