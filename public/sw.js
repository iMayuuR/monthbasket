// Lets the list open in a shop with no signal. Pages come from the network first, so a new
// version shows up at once; hashed build files never change, so they come from the cache.
const CACHE = "monthbasket-v2";

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name))))
      .then(() => self.clients.claim())
  );
});

async function save(request, response) {
  if (response.ok) (await caches.open(CACHE)).put(request, response.clone());
  return response;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/")) return;

  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches.match(request).then((hit) => hit || fetch(request).then((response) => save(request, response)))
    );
  } else {
    event.respondWith(
      fetch(request)
        .then((response) => save(request, response))
        .catch(async () => (await caches.match(request)) || Response.error())
    );
  }
});
