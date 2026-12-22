// Offline support: network first, cached copy as fallback
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.open('block-buster-v2').then(async cache => {
    try {
      const res = await fetch(e.request);
      cache.put(e.request, res.clone());
      return res;
    } catch {
      return cache.match(e.request);
    }
  }));
});
