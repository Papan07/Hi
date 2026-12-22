self.addEventListener("push", (event) => {
  if (!event.data) return;

  let data = {};
  try {
    data = event.data.json();
  } catch {
    data = { title: "Hiee!", body: event.data.text() };
  }

  const isCall = data.kind === "call";
  const title = data.title || "Hiee!";
  const body = data.body || (isCall ? "Incoming call" : "New message");

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: "/logo.png",
      badge: "/logo.png",
      tag: isCall
        ? "hiee-incoming-call"
        : `hiee-msg-${data.conversationId || "chat"}`,
      renotify: true,
      requireInteraction: isCall,
      vibrate: isCall ? [350, 180, 350, 500] : [140],
      data: {
        url: "/chat",
        conversationId: data.conversationId || null,
        kind: data.kind || "message",
      },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || "/chat";

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if ("focus" in client) {
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return undefined;
      })
  );
});
