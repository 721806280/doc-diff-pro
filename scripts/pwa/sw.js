/* global release */

const scope = new URL(self.registration.scope);
const indexUrl = new URL('index.html', scope);
const cacheName = release.cachePrefix + release.version;
const entries = new Map(
  Object.entries(release.assets).map(([file, integrity]) => [new URL(file, scope).href, integrity])
);
let releaseCheck;

self.addEventListener('install', (event) => {
  // Cache.addAll commits the batch only when every response has passed validation.
  event.waitUntil(ensureRelease());
});

self.addEventListener('activate', (event) => {
  // Normal updates wait for the previous worker's windows to close.
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((name) => name.startsWith(release.cachePrefix) && name !== cacheName)
            .map((name) => caches.delete(name))
        )
      )
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (request.mode === 'navigate') {
    if (
      request.destination === 'document' &&
      url.origin === scope.origin &&
      (url.pathname === scope.pathname || url.pathname === indexUrl.pathname)
    ) {
      event.respondWith(serveEntry(event));
    }
  } else if (entries.has(url.href)) {
    event.respondWith(serveAsset(url.href));
  }
});

self.addEventListener('message', (event) => {
  const port = event.ports[0];
  if (event.data !== 'docdiff:check-offline' || !port) return;
  event.waitUntil(
    ensureRelease().then(
      () => port.postMessage(release.version),
      () => port.postMessage(null)
    )
  );
});

function ensureRelease() {
  releaseCheck ??= repairRelease().finally(() => {
    releaseCheck = undefined;
  });
  return releaseCheck;
}

async function repairRelease() {
  const cache = await caches.open(cacheName);
  const cached = new Set((await cache.keys()).map((request) => request.url));
  const missing = Array.from(entries, ([url, integrity]) =>
    cached.has(url) ? null : new Request(url, { integrity, cache: 'no-store', redirect: 'error' })
  ).filter(Boolean);
  if (missing.length) await cache.addAll(missing);
  return cache;
}

async function serveEntry(event) {
  try {
    const cache = await ensureRelease();
    const entry = await cache.match(indexUrl.href);
    if (entry) return entry;
  } catch {
    // A removed release can only be recovered by installing its replacement.
  }
  event.waitUntil(self.registration.update().catch(() => undefined));
  return new Response(
    '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
      '<title>DocDiff Pro</title><h1>DocDiff Pro</h1>' +
      '<p>Offline files are incomplete. Connect to the internet and reopen the app. Close its other windows if an update is waiting.</p>' +
      '<p lang="zh-CN">离线资源不完整。请联网后重新打开应用。如有更新等待生效，请先关闭此应用的其他窗口。</p>' +
      '<a href="./">Try again / 重试</a>',
    { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } }
  );
}

async function serveAsset(url) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(url);
  if (cached) return cached;
  await ensureRelease();
  return (await cache.match(url)) ?? Response.error();
}
