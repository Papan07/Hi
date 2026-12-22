import { io } from "next/cache";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import {
  createSessionToken,
  REMEMBER_SESSION_TTL_SECONDS,
  SESSION_COOKIE_NAME,
  SHORT_SESSION_TTL_SECONDS,
  verifySessionToken,
} from "@/lib/auth/token";

export async function setSessionCookie(
  userId: string,
  email: string,
  rememberMe = true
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
  cookieStore.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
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
