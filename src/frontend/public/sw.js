const DEFAULT_URL = "/";

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let data = {};

  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {
      title: "Our Love",
      body: event.data ? event.data.text() : "Bạn vừa nhận được một yêu thương mới 💗",
    };
  }

  const title = data.title || "Our Love";
  const options = {
    body: data.body || "Bạn vừa nhận được một yêu thương mới 💗",
    tag: data.tag || "our-love",
    renotify: true,
    data: {
      url: data.url || DEFAULT_URL,
      interactionId: data.interactionId || null,
    },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  const targetUrl = new URL(
    event.notification.data?.url || DEFAULT_URL,
    self.location.origin,
  ).href;

  event.waitUntil(
    (async () => {
      const windowClients = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });

      for (const client of windowClients) {
        if (new URL(client.url).origin !== self.location.origin) continue;

        if ("navigate" in client && client.url !== targetUrl) {
          await client.navigate(targetUrl);
        }

        return client.focus();
      }

      return self.clients.openWindow(targetUrl);
    })(),
  );
});
