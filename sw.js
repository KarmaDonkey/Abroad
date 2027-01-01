var CACHE_PREFIX = 'abroad-';
var CACHE_NAME = CACHE_PREFIX + 'v2.4';
var APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './icons/icon-32.png',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './ai.js',
  './onedrive.js',
  './qr.js',
  './sheet.js',
  './vendor/jsQR-1.4.0.js',
  './vendor/anthropic-sdk-1.17.0.mjs'
];

self.addEventListener('install', function (e) {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE_NAME).then(function (cache) { return cache.addAll(APP_SHELL); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      // All the family apps share one address (karmadonkey.github.io), so only
      // Abroad's own old caches are removed, never Ledger's or the others'.
      return Promise.all(keys.filter(function (k) { return k.indexOf(CACHE_PREFIX) === 0 && k !== CACHE_NAME; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

/* Network-first so a fresh deploy is picked up whenever online; falls back
   to the cache when offline (the whole point abroad). Scope is this folder
   only. The app's data lives in localStorage, not in this cache. */
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  var url = new URL(e.request.url);
  if (url.origin !== location.origin) return;

  e.respondWith(
    fetch(e.request).then(function (res) {
      var copy = res.clone();
      caches.open(CACHE_NAME).then(function (cache) { cache.put(e.request, copy); });
      return res;
    }).catch(function () {
      return caches.match(e.request, { ignoreSearch: true }).then(function (cached) { return cached || caches.match('./index.html'); });
    })
  );
});
