// Offline support: the app itself comes from the cache, the forecasts from the
// internet whenever possible. mobil.py fills in VERSION and FILES.
'use strict';

const VERSION = 'app-91e03ae85e93';
const FILES = ["./", "index.html", "style.css", "charts.js", "app.js", "icon.svg", "vendor/echarts.min.js", "mobil.js", "manifest.webmanifest", "icon-180.png", "icon-512.png"];
const DATA = 'daten.json';

addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION)
    .then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: 'reload' }))))
    .then(() => skipWaiting()));
});

addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((names) => Promise.all(names.filter((name) => name.startsWith('app-') && name !== VERSION).map((name) => caches.delete(name))))
    .then(() => clients.claim()));
});

async function newestData(request) {
  const cache = await caches.open('daten');
  try {
    const response = await fetch(request, { signal: AbortSignal.timeout(15000) });
    if (response.ok) await cache.put(DATA, response.clone());
    return response;
  } catch (error) {
    const stored = await cache.match(DATA);
    if (stored) return stored;
    throw error;
  }
}

addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.endsWith(`/${DATA}`)) event.respondWith(newestData(event.request));
  else event.respondWith(caches.open(VERSION).then((cache) => cache.match(event.request, { ignoreSearch: true })).then((hit) => hit || fetch(event.request)));
});
