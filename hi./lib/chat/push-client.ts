const PUSH_TOKEN_STORAGE_KEY = "hi_registered_push_token";
let nativeListenersRegistered = false;
let webPushRegistered = false;

interface CapacitorPushPlugin {
  checkPermissions: () => Promise<{ receive: string }>;
  requestPermissions: () => Promise<{ receive: string }>;
  register: () => Promise<void>;
  unregister?: () => Promise<void>;
  addListener: (
    event: string,
    cb: (data: { value?: string; notification?: unknown }) => void
  ) => Promise<{ remove: () => Promise<void> }>;
}

function getCapacitorPushPlugin(): CapacitorPushPlugin | null {
  if (typeof window === "undefined") return null;
  const cap = (
    window as unknown as {
      Capacitor?: {
        isNativePlatform?: () => boolean;
        Plugins?: { PushNotifications?: CapacitorPushPlugin };
      };
    }
  ).Capacitor;

  if (!cap?.isNativePlatform?.()) return null;
  return cap.Plugins?.PushNotifications ?? null;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

async function savePushDevice(body: {
  kind: "fcm" | "web";
  token: string;
  p256dh?: string;
  auth?: string;
}): Promise<void> {
  try {
    await fetch("/api/chat/push/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    window.localStorage.setItem(PUSH_TOKEN_STORAGE_KEY, body.token);
  } catch {
    // Ignore transient registration errors.
  }
}

export async function registerPushNotifications(
  onNotificationOpen?: () => void
): Promise<() => void> {
  if (typeof window === "undefined") return () => {};

  // 1. Native Android Capacitor FCM registration
  const capPush = getCapacitorPushPlugin();
  if (capPush) {
    if (nativeListenersRegistered) return () => {};
    nativeListenersRegistered = true;
    const listeners: Array<{ remove: () => Promise<void> }> = [];
    try {
      const regListener = await capPush.addListener("registration", (token) => {
        if (token?.value) {
          void savePushDevice({ kind: "fcm", token: token.value });
        }
      });
      listeners.push(regListener);

      const actionListener = await capPush.addListener(
        "pushNotificationActionPerformed",
        () => {
          onNotificationOpen?.();
        }
      );
      listeners.push(actionListener);

      const errListener = await capPush.addListener(
        "registrationError",
        () => {
          // Expected until google-services.json is configured in the Android project.
        }
      );
      listeners.push(errListener);

      const perm = await capPush.checkPermissions();
      if (perm.receive === "prompt") {
        const req = await capPush.requestPermissions();
        if (req.receive === "granted") {
          await capPush.register();
        }
      } else if (perm.receive === "granted") {
        await capPush.register();
      }
    } catch {
      // Ignore native push errors when Firebase is not configured yet.
    }

    return () => {
      nativeListenersRegistered = false;
      for (const l of listeners) {
        void l.remove().catch(() => {});
      }
    };
  }

  // 2. Browser / PWA Web Push registration
  const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  if (
    webPushRegistered ||
    !vapidPublicKey ||
    !("serviceWorker" in navigator) ||
    !("PushManager" in window) ||
    !("Notification" in window)
  ) {
    return () => {};
  }

  try {
    const registration = await navigator.serviceWorker.register("/sw.js");
    if (Notification.permission !== "granted") {
      return () => {};
    }

    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(
          vapidPublicKey
        ) as unknown as BufferSource,
      });
    }

    const json = subscription.toJSON();
    if (json.endpoint && json.keys?.p256dh && json.keys?.auth) {
      webPushRegistered = true;
      await savePushDevice({
        kind: "web",
        token: json.endpoint,
        p256dh: json.keys.p256dh,
        auth: json.keys.auth,
      });
    }
  } catch {
    // Ignore browser push subscription errors (e.g. insecure origin or blocked).
  }

  return () => {};
}

export async function unregisterPushOnLogout(): Promise<void> {
  if (typeof window === "undefined") return;
  webPushRegistered = false;
  nativeListenersRegistered = false;
  try {
    const token = window.localStorage.getItem(PUSH_TOKEN_STORAGE_KEY);
    if (token) {
      window.localStorage.removeItem(PUSH_TOKEN_STORAGE_KEY);
      await fetch("/api/chat/push/register", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      }).catch(() => {});
    }

    const capPush = getCapacitorPushPlugin();
    if (capPush?.unregister) {
      await capPush.unregister().catch(() => {});
    }
  } catch {
    // Ignore logout cleanup failures.
  }
}
