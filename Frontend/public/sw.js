const CACHE_NAME = "remind-me-shell-v6";
const APP_SHELL = ["/", "/manifest.webmanifest", "/icon.svg", "/favicon.ico", "/icon-192.png", "/icon-512.png", "/icon-maskable-512.png"];
const WINDOWS_WIDGET_TAG = "remind-me-todos";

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

self.addEventListener("widgetinstall", (event) => {
  if (!("widgets" in self)) return;
  event.waitUntil(installTodoWidget(event.widget));
});

self.addEventListener("widgetresume", (event) => {
  if (!("widgets" in self)) return;
  event.waitUntil(updateTodoWidget(event.widget));
});

self.addEventListener("widgetuninstall", (event) => {
  if (!("widgets" in self)) return;
  event.waitUntil(uninstallTodoWidget(event.widget));
});

self.addEventListener("periodicsync", (event) => {
  if (event.tag !== WINDOWS_WIDGET_TAG || !("widgets" in self)) return;
  event.waitUntil(updateInstalledTodoWidget());
});

self.addEventListener("widgetclick", (event) => {
  if (event.action !== "open-remind-me") return;
  event.waitUntil(self.clients.openWindow(new URL("/", self.location.origin).href));
});

async function installTodoWidget(widget) {
  const periodicSync = self.registration.periodicSync;
  if (periodicSync) {
    try {
      const tags = await periodicSync.getTags();
      if (!tags.includes(WINDOWS_WIDGET_TAG)) {
        await periodicSync.register(WINDOWS_WIDGET_TAG, {
          minInterval: Math.max((widget.definition.update || 3600) * 1000, 15 * 60 * 1000)
        });
      }
    } catch (error) {
      console.warn("Periodic Windows widget refresh is unavailable:", error.message);
    }
  }
  await updateTodoWidget(widget);
}

async function uninstallTodoWidget(widget) {
  if (widget.instances.length > 1 || !self.registration.periodicSync) return;
  await self.registration.periodicSync.unregister(WINDOWS_WIDGET_TAG);
}

async function updateInstalledTodoWidget() {
  const widget = await self.widgets.getByTag(WINDOWS_WIDGET_TAG);
  if (widget) await updateTodoWidget(widget);
}

async function updateTodoWidget(widget) {
  const templateUrl = new URL(widget.definition.msAcTemplate, self.location.origin);
  const templateResponse = await fetch(templateUrl, { cache: "no-store" });
  if (!templateResponse.ok) {
    throw new Error(`Could not load the to-do widget template (${templateResponse.status}).`);
  }
  const template = await templateResponse.text();
  const data = await loadTodoWidgetData();
  await self.widgets.updateByTag(WINDOWS_WIDGET_TAG, {
    template,
    data: JSON.stringify(data)
  });
}

async function loadTodoWidgetData() {
  try {
    const response = await fetch("/api/widget/web-todos", {
      credentials: "include",
      cache: "no-store"
    });
    if (response.status === 401) {
      return {
        status: "Open Remind Me and sign in to see your to-dos.",
        todos: []
      };
    }
    if (!response.ok) {
      throw new Error(`Could not load to-dos (${response.status}).`);
    }
    const todos = await response.json();
    return {
      status: todos.length ? `${todos.length} to-dos shown` : "You're all caught up.",
      todos: todos.map((todo) => ({
        title: todo.title,
        dueAt: todo.dueAt
          ? new Intl.DateTimeFormat(undefined, {
            month: "short",
            day: "numeric",
            hour: "numeric",
            minute: "2-digit"
          }).format(new Date(todo.dueAt))
          : ""
      }))
    };
  } catch (error) {
    console.error("Could not update the Windows to-do widget:", error.message);
    return {
      status: "Couldn't refresh. Open Remind Me and try again.",
      todos: []
    };
  }
}
