/* Kill switch.
 * The earlier service worker cached the page and could serve a broken copy.
 * This replaces it, deletes every cache, unregisters itself, and reloads any
 * open tab. After that the site has no service worker at all.
 */
self.addEventListener('install', function () { self.skipWaiting(); });

self.addEventListener('activate', function (e) {
  e.waitUntil((async function () {
    const keys = await caches.keys();
    await Promise.all(keys.map(function (k) { return caches.delete(k); }));
    await self.registration.unregister();
    const windows = await self.clients.matchAll({ type: 'window' });
    windows.forEach(function (c) { try { c.navigate(c.url); } catch (err) {} });
  })());
});
