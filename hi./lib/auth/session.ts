import crypto from "node:crypto";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { getAuthSecret } from "@/lib/auth/secret";

const SESSION_COOKIE_NAME = "hi_session";
const SHORT_SESSION_TTL_SECONDS = 60 * 60 * 24;
const REMEMBER_SESSION_TTL_SECONDS = 60 * 60 * 24 * 30;

interface SessionPayload {
  sub: string;
  email: string;
  exp: number;
}

function signPayload(encodedPayload: string): string {
  return crypto
    .createHmac("sha256", getAuthSecret())
    .update(encodedPayload)
    .digest("base64url");
}

function createSessionToken(
  userId: string,
  email: string,
  ttlSeconds: number
): string {
  const payload: SessionPayload = {
    sub: userId,
    email,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const signature = signPayload(encodedPayload);
  return `${encodedPayload}.${signature}`;
}

function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split(".");
  if (parts.length !== 2) {
    return null;
  }

  const [encodedPayload, signature] = parts;
  const expectedSig = signPayload(encodedPayload);
  const sigBuf = Buffer.from(signature, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");

  if (
    sigBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(sigBuf, expectedBuf)
  ) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8")
    ) as SessionPayload;

    if (
      !parsed.sub ||
      !parsed.email ||
      typeof parsed.exp !== "number" ||
      parsed.exp <= Math.floor(Date.now() / 1000)
    ) {
      return null;
    }

    return parsed;
  } catch {
    return null;
  }
}

export async function setSessionCookie(
  userId: string,
  email: string,
  rememberMe = false
) {
  const ttlSeconds = rememberMe
    ? REMEMBER_SESSION_TTL_SECONDS
    : SHORT_SESSION_TTL_SECONDS;
  const cookieStore = await cookies();
  const token = createSessionToken(userId, email, ttlSeconds);

  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: ttlSeconds,
  });
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function getCurrentUser() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (!token) {
    return null;
  }

  await io();

  const payload = verifySessionToken(token);
  if (!payload) {
    return null;
  }

  return prisma.user.findUnique({
    where: { id: payload.sub },
    select: {
      id: true,
      username: true,
      email: true,
      name: true,
      phoneNumber: true,
      statusNote: true,
      emailVerifiedAt: true,
      createdAt: true,
    },
  });
}
