const CACHE_VERSION = "prism-static-v1";
const ARTWORK_CACHE = "prism-artwork-v1";
const STREAM_CACHE = "prism-stream-v1";
const ARTWORK_LIMIT = 200;

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE_VERSION));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (key) =>
                key !== CACHE_VERSION &&
                key !== ARTWORK_CACHE &&
                key !== STREAM_CACHE
            )
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

function trimArtworkCache(cache) {
  return cache.keys().then((keys) => {
    const excess = keys.length - ARTWORK_LIMIT;
    if (excess <= 0) return undefined;
    // keys() is insertion-ordered, so the oldest entries come first.
    return Promise.all(
      keys.slice(0, excess).map((key) => cache.delete(key))
    ).then(() => undefined);
  });
}

self.addEventListener("fetch", (event) => {
  const { request } = event;

  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith("/api/artwork/")) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            if (response.status !== 200) return response;
            const copy = response.clone();
            return caches.open(ARTWORK_CACHE).then((cache) =>
              cache
                .put(request, copy)
                .then(() => trimArtworkCache(cache))
                .then(() => response)
                .catch(() => response)
            );
          })
      )
    );
    return;
  }

  if (url.pathname.startsWith("/api/stream/")) {
    // Range requests need fresh 206 handling; pass them through untouched.
    if (request.headers.has("Range")) return;

    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.status === 200) {
            const copy = response.clone();
            caches
              .open(STREAM_CACHE)
              .then((cache) => cache.put(request, copy))
              .catch(() => undefined);
          }
          return response;
        })
        .catch(() =>
          caches
            .match(request)
            .then(
              (cached) =>
                cached ||
                new Response("Offline and not cached", {
                  status: 504,
                  statusText: "Offline",
                })
            )
        )
    );
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          // Fresh data matters for navigations, but cache '/' so an
          // offline boot can still reach the shell.
          if (response.status === 200 && url.pathname === "/") {
            const copy = response.clone();
            caches
              .open(CACHE_VERSION)
              .then((cache) => cache.put("/", copy))
              .catch(() => undefined);
          }
          return response;
        })
        .catch(() =>
          caches
            .match("/")
            .then(
              (cached) =>
                cached ||
                new Response("Offline", {
                  status: 504,
                  statusText: "Offline",
                })
            )
        )
    );
    return;
  }

  if (url.pathname.startsWith("/api/")) return;

  const isStatic =
    url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/");
  if (!isStatic) return;

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response && response.ok && response.type === "basic") {
          const copy = response.clone();
          caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy));
        }
        return response;
      });
    })
  );
});
