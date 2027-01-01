const CACHE_NAME = "mindset-os-suite-v5";
const CORE_ASSETS = [
  "./",
  "./index.html",
  "./mindset-os.html",
  "./mindset-flashcards.html",
  "./studio.html",
  "./dashboard.html",
  "./dashboard.js",
  "./hub.html",
  "./lovable-theme.css",
  "./lovable-theme.js",
  "./ai-mini.css",
  "./rich-md.js",
  "./ai-mini.js",
  "./seo-pages.css",
  "./seo-theme.js",
  "./manifest.json",
  "./icon.svg",
  "./icon-192.png",
  "./icon-512.png",
  "./apple-touch-icon.png",
  "./og-cover.png",
  "./og-mindset-os.png",
  "./og-flashcards.png",
  "./og-studio.png",
  "./og-guide.png",
  "./data/mindset-os-blueprint.json",
  "./data/flashcards-deck.json",
  "./styles.css",
  "./app.js",
  "./default-blueprints.js"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS).catch(() => undefined))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.pathname.startsWith("/api/") || url.origin !== self.location.origin) {
    return;
  }

  const isHtmlOrJson =
    req.mode === "navigate" ||
    url.pathname.endsWith(".html") ||
    url.pathname.endsWith("/") ||
    url.pathname.endsWith(".json");

  if (isHtmlOrJson) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match("./index.html")))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, copy));
        }
        return res;
      });
    })
  );
});
