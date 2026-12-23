import crypto from "node:crypto";
import { sendNotification, setVapidDetails } from "web-push";
import { prisma } from "@/lib/prisma";

interface FirebaseServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
}

export interface PushPayload {
  kind: "message" | "call" | "call_cancel";
  title: string;
  body: string;
  conversationId: string;
  callType?: "audio" | "video";
  callerId?: string;
}

const globalForPush = globalThis as unknown as {
  __hieeFcmAccessToken?: string;
  __hieeFcmTokenExpiresAt?: number;
  __hieeVapidConfigured?: boolean;
};

function getFirebaseServiceAccount(): FirebaseServiceAccount | null {
  const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson) as Partial<FirebaseServiceAccount>;
      if (parsed.project_id && parsed.client_email && parsed.private_key) {
        return {
          project_id: parsed.project_id,
          client_email: parsed.client_email,
          private_key: parsed.private_key.replace(/\\n/g, "\n"),
        };
      }
    } catch {
      return null;
    }
  }

  const projectId = process.env.FIREBASE_PROJECT_ID?.trim();
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.trim();
  if (projectId && clientEmail && privateKey) {
    return {
      project_id: projectId,
      client_email: clientEmail,
      private_key: privateKey.replace(/\\n/g, "\n"),
    };
  }

  return null;
}

async function getFcmAccessToken(
  sa: FirebaseServiceAccount
): Promise<string | null> {
  const now = Date.now();
  if (
    globalForPush.__hieeFcmAccessToken &&
    globalForPush.__hieeFcmTokenExpiresAt &&
    now < globalForPush.__hieeFcmTokenExpiresAt - 60_000
  ) {
    return globalForPush.__hieeFcmAccessToken;
  }

  const iat = Math.floor(now / 1000);
  const exp = iat + 3600;
  const header = Buffer.from(
    JSON.stringify({ alg: "RS256", typ: "JWT" })
  ).toString("base64url");
  const claims = Buffer.from(
    JSON.stringify({
      iss: sa.client_email,
      scope: "https://www.googleapis.com/auth/firebase.messaging",
      aud: "https://oauth2.googleapis.com/token",
      iat,
      exp,
    })
  ).toString("base64url");

  const unsignedJwt = `${header}.${claims}`;
  const signature = crypto
    .createSign("RSA-SHA256")
    .update(unsignedJwt)
    .sign(sa.private_key, "base64url");
  const assertion = `${unsignedJwt}.${signature}`;

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });

  if (!tokenRes.ok) {
    return null;
  }

  const tokenData = (await tokenRes.json()) as {
    access_token?: string;
    expires_in?: number;
  };
  if (!tokenData.access_token) {
    return null;
  }

  globalForPush.__hieeFcmAccessToken = tokenData.access_token;
  globalForPush.__hieeFcmTokenExpiresAt =
    now + (tokenData.expires_in ?? 3600) * 1000;
  return tokenData.access_token;
}

function ensureVapidConfigured(): boolean {
  if (globalForPush.__hieeVapidConfigured) return true;
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  const subject =
    process.env.VAPID_SUBJECT?.trim() || "mailto:support@hiee.chat";

  if (!publicKey || !privateKey) {
    return false;
  }

  setVapidDetails(subject, publicKey, privateKey);
  globalForPush.__hieeVapidConfigured = true;
  return true;
}

async function sendFcmPush(
  tokens: string[],
  payload: PushPayload
): Promise<string[]> {
  if (tokens.length === 0) return [];
  const sa = getFirebaseServiceAccount();
  if (!sa) return [];

  const accessToken = await getFcmAccessToken(sa).catch(() => null);
  if (!accessToken) return [];

  const staleTokens: string[] = [];
  const isCallSignal = payload.kind === "call" || payload.kind === "call_cancel";
  const channelId = isCallSignal ? "hiee_calls" : "hiee_messages";

  await Promise.all(
    tokens.map(async (token) => {
      try {
        const messageBody = isCallSignal
          ? {
              token,
              data: {
                kind: payload.kind,
                title: payload.title,
                body: payload.body,
                conversationId: payload.conversationId,
                callType: payload.callType ?? "audio",
                callerId: payload.callerId ?? "",
              },
              android: {
                priority: "HIGH",
                ttl: payload.kind === "call" ? "45s" : "30s",
              },
            }
          : {
              token,
              notification: {
                title: payload.title,
                body: payload.body,
              },
              data: {
                kind: payload.kind,
                title: payload.title,
                body: payload.body,
                conversationId: payload.conversationId,
                callType: payload.callType ?? "",
                callerId: payload.callerId ?? "",
              },
              android: {
                priority: "HIGH",
                ttl: "86400s",
                notification: {
                  channel_id: channelId,
                  sound: "default",
                  tag: `hiee-msg-${payload.conversationId}`,
                },
              },
            };

        const res = await fetch(
          `https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${accessToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ message: messageBody }),
          }
        );

        if (!res.ok) {
          const errBody = (await res.json().catch(() => ({}))) as {
            error?: { details?: Array<{ errorCode?: string }>; status?: string };
          };
          const code =
            errBody.error?.details?.[0]?.errorCode || errBody.error?.status;
          if (code === "UNREGISTERED" || code === "NOT_FOUND") {
            staleTokens.push(token);
          }
        }
      } catch {
        // Ignore transient FCM network failures.
      }
    })
  );

  return staleTokens;
}

async function sendWebPush(
  devices: Array<{ token: string; p256dh: string | null; auth: string | null }>,
  payload: PushPayload
): Promise<string[]> {
  if (devices.length === 0 || !ensureVapidConfigured()) return [];

  const staleTokens: string[] = [];
  const bodyStr = JSON.stringify(payload);

  await Promise.all(
    devices.map(async (device) => {
      if (!device.p256dh || !device.auth) return;
      try {
        await sendNotification(
          {
            endpoint: device.token,
            keys: {
              p256dh: device.p256dh,
              auth: device.auth,
            },
          },
          bodyStr,
          {
            TTL: payload.kind === "call" ? 45 : 86400,
            urgency: "high",
          }
        );
      } catch (err: unknown) {
        const statusCode =
          typeof err === "object" && err !== null && "statusCode" in err
            ? Number((err as { statusCode?: number }).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          staleTokens.push(device.token);
        }
      }
    })
  );

  return staleTokens;
}

/**
 * Sends push notifications (FCM for Android APK + Web Push for browsers)
 * to all registered devices of `targetUserId`.
 */
export async function sendPushToUser(
  targetUserId: string,
  payload: PushPayload
): Promise<void> {
  try {
    const devices = await prisma.pushDevice.findMany({
      where: { userId: targetUserId },
      select: { kind: true, token: true, p256dh: true, auth: true },
    });

    if (devices.length === 0) return;

    const fcmTokens = devices
      .filter((d) => d.kind === "fcm")
      .map((d) => d.token);
    const webDevices = devices.filter((d) => d.kind === "web");

    const [staleFcm, staleWeb] = await Promise.all([
      sendFcmPush(fcmTokens, payload),
      sendWebPush(webDevices, payload),
    ]);

    const staleAll = [...staleFcm, ...staleWeb];
    if (staleAll.length > 0) {
      await prisma.pushDevice.deleteMany({
        where: { token: { in: staleAll } },
      });
    }
  } catch (err) {
    console.warn("[push] Failed to send push notification:", err);
  }
}
