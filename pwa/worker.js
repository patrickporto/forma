const prefix = "forma-static-";
const cacheName = prefix + "__REVISION__";
const resources = [
  "/offline.html",
  "/icons/192.png",
  "/icons/512.png",
  "/icons/180.png",
  "/icons/32.png",
  "/icons/maskable.png",
  "/manifest.webmanifest",
];
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(cacheName)
      .then((cache) =>
        cache.addAll(
          resources.map(
            (path) =>
              new Request(path, { cache: "reload", credentials: "omit" }),
          ),
        ),
      ),
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys())
        if (name.startsWith(prefix) && name !== cacheName)
          await caches.delete(name);
      await self.clients.claim();
    })(),
  );
});
self.addEventListener("message", (event) => {
  if (event.data === "activate") event.waitUntil(self.skipWaiting());
});
self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (resources.includes(url.pathname) && !url.search) {
    event.respondWith(
      caches
        .open(cacheName)
        .then((cache) => cache.match(request))
        .then((hit) => hit || fetch(request)),
    );
    return;
  }
  // Never serve cached workspace data or public links, even after revocation.
  if (
    request.mode !== "navigate" ||
    !(url.pathname === "/" || /^\/(chat|artifact|workspace)\//.test(url.pathname))
  )
    return;
  event.respondWith(
    fetch(request).catch(async () => {
      const page = await caches.match("/offline.html", { cacheName });
      return page
        ? new Response(page.body, { headers: page.headers })
        : Response.error();
    }),
  );
});
