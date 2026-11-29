const CACHE_NAME = "remind-me-shell-v5";
const APP_SHELL = ["/", "/manifest.webmanifest", "/icon.svg", "/favicon.ico", "/icon-192.png", "/icon-512.png", "/icon-maskable-512.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET" || new URL(event.request.url).origin !== self.location.origin) return;
  if (event.request.mode === "navigate") {
    event.respondWith(fetch(event.request).catch(() => caches.match("/")));
  }
});

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data?.text() || "You have a reminder." };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || "Remind Me", {
      body: data.body || "You have a reminder.",
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      tag: data.test ? "remind-me-test" : (data.tag || `remind-me-${data.entryId || "reminder"}`),
      requireInteraction: true,
      actions: data.test || data.habit ? [] : [
        { action: "snooze", title: "Snooze 10 min" },
        { action: "ok", title: "OK" }
      ],
      data: {
        url: data.url || "/",
        entryId: data.entryId || null,
        test: Boolean(data.test)
      }
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "/", self.location.origin).href;
  if (event.action === "ok") return;
  if (event.action === "snooze") {
    event.waitUntil((async () => {
      const entryId = event.notification.data?.entryId;
      if (!entryId) {
        await self.registration.showNotification("Could not snooze", {
          body: "Open Remind Me to check this reminder.",
          icon: "/icon.svg",
          badge: "/icon.svg"
        });
        return;
      }
      try {
        const response = await fetch(`/api/entries/${encodeURIComponent(entryId)}/snooze`, {
          method: "POST",
          credentials: "include"
        });
        if (!response.ok) {
          const result = await response.json().catch(() => ({}));
          throw new Error(result.error || "Could not snooze this reminder.");
        }
      } catch (error) {
        await self.registration.showNotification("Could not snooze", {
          body: error.message || "Open Remind Me and try again.",
          icon: "/icon.svg",
          badge: "/icon.svg",
          data: { url: target }
        });
      }
    })());
    return;
  }
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true })
      .then((clients) => {
        const appClient = clients.find((client) => client.url === target);
        return appClient ? appClient.focus() : self.clients.openWindow(target);
      })
  );
});
