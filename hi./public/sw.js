self.addEventListener("push", (event) => {
  if (!event.data) return;

  let data = {};
  try {
    data = event.data.json();
  } catch {
    data = { title: "Hiee!", body: event.data.text() };
  }

  if (data.kind === "call_cancel") {
    event.waitUntil(
      self.registration
        .getNotifications({ tag: "hiee-incoming-call" })
        .then((list) => {
          for (const n of list) n.close();
        })
    );
    return;
  }

  const isCall = data.kind === "call";
  const title = data.title || "Hiee!";
  const body = data.body || (isCall ? "Incoming call" : "New message");

  const tasks = [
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
      actions: isCall
        ? [
            { action: "accept", title: "Answer" },
            { action: "decline", title: "Decline" },
          ]
        : [],
      data: {
        url: "/chat",
        conversationId: data.conversationId || null,
        callerId: data.callerId || null,
        kind: data.kind || "message",
      },
    }),
  ];

  if (!isCall && data.conversationId) {
    tasks.push(
      fetch("/api/chat/delivered", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ conversationId: data.conversationId }),
      }).catch(() => {})
    );
  }

  event.waitUntil(Promise.all(tasks));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const notifData = event.notification.data || {};

  if (notifData.kind === "call" && event.action === "decline") {
    if (notifData.callerId) {
      event.waitUntil(
        fetch("/api/chat/calls/notify", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({
            peerId: notifData.callerId,
            action: "decline",
          }),
        }).catch(() => {})
      );
    }
    return;
  }

  const isAccept = notifData.kind === "call" && event.action === "accept";
  const baseUrl = notifData.url || "/chat";
  const params = new URLSearchParams();
  if (isAccept) {
    params.set("callAction", "accept");
    if (notifData.callerId) params.set("callerId", String(notifData.callerId));
    if (notifData.conversationId) {
      params.set("conversationId", String(notifData.conversationId));
    }
  }
  const targetUrl = params.toString() ? `${baseUrl}?${params.toString()}` : baseUrl;

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if ("focus" in client) {
            if (isAccept) {
              client.postMessage({
                type: "hiee-call-action",
                action: "accept",
                callerId: notifData.callerId || "",
                conversationId: notifData.conversationId || "",
              });
            }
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
