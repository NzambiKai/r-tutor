const CACHE = "spelling-v2";

const ASSETS = [
  "./index.html",
  "./styles.css",
  "./app.js",
  "./srs.js",
  "./words.json",
  "./manifest.webmanifest",
  "./icon-192.png",
  "./icon-512.png",
  "./apple-touch-icon.png",
  "./fonts/lexend-latin-400.woff2",
  "./fonts/lexend-latin-700.woff2",
];

self.addEventListener("install", (event) => {
  event.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith("/words.json")) {
    event.respondWith(networkFirst(request));
    return;
  }
  event.respondWith(cacheFirst(request));
});

async function precache() {
  const cache = await caches.open(CACHE);
  await Promise.all(ASSETS.map(async (path) => {
    const response = await fetch(new Request(path, { cache: "reload" }));
    if (!response.ok) throw new Error(path);
    await cache.put(path, response);
  }));
  const index = await cache.match("./index.html");
  if (index) await cache.put("./", index);
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request, { ignoreSearch: true });
  if (cached) return cached;
  try {
    const response = await fetch(request);
    if (response.ok) cache.put(request, response.clone());
    return response;
  } catch (error) {
    if (request.mode === "navigate") {
      const fallback = await cache.match("./index.html");
      if (fallback) return fallback;
    }
    throw error;
  }
}

async function networkFirst(request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(new Request(request.url, { cache: "reload" }));
    if (response.ok) await cache.put(request, response.clone());
    return response;
  } catch (error) {
    const cached = await cache.match(request, { ignoreSearch: true })
      || await cache.match("./words.json");
    if (cached) return cached;
    throw error;
  }
}
