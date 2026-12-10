/* global cachePrefix */

self.addEventListener('activate', (event) => {
  event.waitUntil(retire());
});

async function retire() {
  try {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith(cachePrefix)).map((name) => caches.delete(name)));
  } finally {
    await self.registration.unregister();
  }
}
