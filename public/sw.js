/* Lemniscate offline shell — v10 (Lemniscate 2.2.0 release).
 *
 * v10: cache-generation bump for 12 parchment & gradient archive themes,
 * live in-book search with inline match highlighting, per-book reader theme &
 * typography memory, expanded global mark search, and Writing Desk .md/.html exports;
 * /api/* and /__/ auth paths always hit network.
 */
const VERSION = "lemniscate-v10";

/* Immutable, content-addressed or versioned assets (relative to scope): cache-first. */
const IMMUTABLE = [
  /^\/_next\//,
  /^\/assets\//,
  /^\/fonts\//,
  /^\/pdf\.worker\.min\.mjs$/,
  /^\/pwa-.*\.png$/,
  /^\/icon\.svg$/,
  /^\/favicon\.svg$/,
  /^\/apple-touch-icon\.png$/,
  /^\/logo\.svg$/,
  /^\/og\.jpg$/,
  /^\/noise\.svg$/,
  /^\/robots\.txt$/,
  /^\/sitemap\.xml$/,
  /^\/llms\.txt$/,
];

function scopeRoot() {
  const raw = new URL(self.registration.scope).pathname;
  return raw.endsWith("/") ? raw : `${raw}/`;
}

function relativePath(pathname) {
  const root = scopeRoot();
  if (root === "/") return pathname;
  const prefix = root.slice(0, -1);
  if (pathname === prefix || pathname === root) return "/";
  if (pathname.startsWith(root)) return pathname.slice(prefix.length);
  return pathname;
}

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names.filter((n) => n !== VERSION).map((n) => caches.delete(n)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const relPath = relativePath(url.pathname);

  /* Never intercept authenticated Cloud SQL API or Firebase auth handler endpoints. */
  if (relPath.startsWith("/api/") || relPath.startsWith("/__/")) return;

  /* Immutable assets: cache-first, refresh on miss. */
  if (IMMUTABLE.some((re) => re.test(relPath))) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(VERSION);
        const hit = await cache.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res && res.status === 200) cache.put(req, res.clone());
        return res;
      })(),
    );
    return;
  }

  /* Navigations (the single-page shell): network-first with scope-aware fallback. */
  if (req.mode === "navigate") {
    const shellUrl = scopeRoot();
    event.respondWith(
      (async () => {
        const cache = await caches.open(VERSION);
        try {
          const res = await fetch(req);
          if (res && res.status === 200) cache.put(shellUrl, res.clone());
          return res;
        } catch {
          const shell =
            (await cache.match(shellUrl)) || (await cache.match(req));
          if (shell) return shell;
          return new Response(
            "Lemniscate is offline and this page was never cached. Reconnect once, then reload.",
            {
              status: 503,
              headers: { "Content-Type": "text/plain; charset=utf-8" },
            },
          );
        }
      })(),
    );
    return;
  }

  /* Everything else same-origin GET: network-first with cache fallback. */
  event.respondWith(
    (async () => {
      try {
        return await fetch(req);
      } catch {
        const cache = await caches.open(VERSION);
        const hit = await cache.match(req);
        if (hit) return hit;
        return new Response("offline", {
          status: 503,
          headers: { "Content-Type": "text/plain; charset=utf-8" },
        });
      }
    })(),
  );
});
