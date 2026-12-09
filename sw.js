const CACHE = 'health20-v36';
const ASSETS = ['./', './index.html', './manifest.json', './icon.png', './meals.js?v=32', './food-scan.js?v=36', './today.js?v=34', './rest-timer.js?v=31', './customize.js?v=28', './meal-editor.js?v=32', './progress-charts.js?v=17', './progress-import.js?v=35', './progress-view.js?v=35', './training-history.js?v=27'];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(ASSETS.map(path => new Request(path, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    Promise.all(['health20-v1', 'health20-v2', 'health20-v3', 'health20-v4', 'health20-v5', 'health20-v6', 'health20-v7', 'health20-v8', 'health20-v9', 'health20-v10', 'health20-v11', 'health20-v12', 'health20-v13', 'health20-v14', 'health20-v15', 'health20-v16', 'health20-v17', 'health20-v18'].map(name => caches.delete(name))).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(async () => {
      const cache = await caches.open(CACHE);
      return (await cache.match(request)) || (await cache.match('./index.html'));
    }));
    return;
  }

  event.respondWith(caches.open(CACHE).then(async cache => {
    return (await cache.match(request)) || fetch(request);
  }));
});
