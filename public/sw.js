// Service worker of the portal: shows push messages and opens the lead on tap.
// No caching on purpose, the portal always shows live data.
// The message format is built in src/lib/push/notify.ts.

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let message = {};
  try {
    message = event.data.json().notification || {};
  } catch {
    // Browsers require a visible notification for every push, so show a general one.
  }
  event.waitUntil(
    self.registration.showNotification(message.title || "Neuer Lead", {
      body: message.body || "Im Portal ansehen.",
      tag: message.tag,
      lang: "de",
      icon: "/icon-192.png",
      data: { url: message.navigate || "/leads" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "/leads", self.location.origin);
  // Never leave the portal, whatever the message says.
  const target = url.origin === self.location.origin ? url.href : `${self.location.origin}/leads`;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window" });
      for (const client of windows) {
        try {
          await client.focus();
          await client.navigate(target);
          return;
        } catch {
          // Window cannot be reused; try the next one or open a new one.
        }
      }
      await self.clients.openWindow(target);
    })(),
  );
});
