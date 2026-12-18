self.addEventListener("push", (event) => {
  const payload = event.data.json();
  event.waitUntil(self.registration.showNotification(payload.title || "DonPay", {
    body: payload.body || "A new contribution was submitted.",
    icon: "/icon-192.png",
    badge: "/icon-192.png",
    data: { url: payload.url || "/?admin=1" },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data.url || "/?admin=1", self.location.origin);
  event.waitUntil(self.clients.openWindow(target.href));
});
