// Keeps the app opening at a track with no signal. The network always wins when it answers,
// so an update is never held back, and nothing under /api is stored.
const CACHE = 'shell-v1';
const SHELL = ['/', '/app.js', '/engine.js', '/gps.js', '/manifest.webmanifest', '/icon-192.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)));
  self.skipWaiting();
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((names) => Promise.all(names.filter((n) => n !== CACHE).map((n) => caches.delete(n)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || !SHELL.includes(url.pathname)) return;
  e.respondWith(
    fetch(e.request, { signal: AbortSignal.timeout(4000) }).then((res) => {
      if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(url.pathname, copy))); }
      return res;
    }).catch(() => caches.match(url.pathname)),
  );
});
