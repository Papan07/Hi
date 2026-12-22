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

export async function getSessionPayload() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (!token) {
    return null;
  }

  await io();

  return verifySessionToken(token);
}

const SESSION_USER_SELECT = {
  id: true,
  username: true,
  email: true,
  name: true,
  phoneNumber: true,
  statusNote: true,
  emailVerifiedAt: true,
  createdAt: true,
} as const;

export async function findUserProfileById(userId: string) {
  return prisma.user.findUnique({
    where: { id: userId },
    select: SESSION_USER_SELECT,
  });
}

export async function getCurrentUser() {
  const payload = await getSessionPayload();
  if (!payload) {
    return null;
  }

  return findUserProfileById(payload.sub);
}
