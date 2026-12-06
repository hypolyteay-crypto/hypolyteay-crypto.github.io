/* Service Worker — cache de l'app shell pour un démarrage hors connexion,
   et réception des notifications push serveur (Web Push / VAPID, phase 3) :
   la fonction Edge Supabase envoie les rappels dus, même app fermée.
   Tous les chemins sont relatifs au scope du SW : l'application fonctionne
   à la racine (Netlify) comme dans un sous-dossier (GitHub Pages). */
const CACHE = "reminder-v3";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(["./", "./index.html", "./manifest.webmanifest"])),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  event.respondWith(
    fetch(request)
      .then((response) => {
        const copy = response.clone();
        caches.open(CACHE).then((cache) => cache.put(request, copy));
        return response;
      })
      .catch(() => caches.match(request)),
  );
});

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {};
  }
  const title = data.title || "Reminder";
  const iconUrl = new URL("icon.svg", self.registration.scope).href;
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || "Un rappel est arrivé.",
      icon: iconUrl,
      badge: iconUrl,
      tag: data.tag || "reminder",
      data: { url: data.url || "aujourdhui" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const raw = (event.notification.data && event.notification.data.url) || "aujourdhui";
  // Résout le chemin par rapport au scope (racine ou sous-dossier GitHub Pages).
  const url = new URL(String(raw).replace(/^\//, ""), self.registration.scope).href;
  event.waitUntil(
    clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((list) => {
        for (const client of list) {
          if ("focus" in client) {
            if ("navigate" in client) client.navigate(url).catch(() => {});
            return client.focus();
          }
        }
        return clients.openWindow(url);
      }),
  );
});
