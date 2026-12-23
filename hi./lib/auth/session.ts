import { io } from "next/cache";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import {
  REMEMBER_SESSION_TTL_SECONDS,
  SESSION_COOKIE_NAME,
  SHORT_SESSION_TTL_SECONDS,
  createSessionToken,
  verifySessionToken,
} from "@/lib/auth/token";

export const ACCOUNT_VAULT_COOKIE_NAME = "hi_account_vault";
const MAX_VAULT_ACCOUNTS = 5;

function parseVaultTokens(raw: string | undefined): Array<{
  sub: string;
  email: string;
  token: string;
}> {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const valid: Array<{ sub: string; email: string; token: string }> = [];
    for (const item of parsed) {
      if (typeof item !== "string") continue;
      const payload = verifySessionToken(item);
      if (!payload || seen.has(payload.sub)) continue;
      seen.add(payload.sub);
      valid.push({ sub: payload.sub, email: payload.email, token: item });
      if (valid.length >= MAX_VAULT_ACCOUNTS) break;
    }
    return valid;
  } catch {
    return [];
  }
}

export async function getVaultSessions() {
  const cookieStore = await cookies();
  const entries = parseVaultTokens(
    cookieStore.get(ACCOUNT_VAULT_COOKIE_NAME)?.value
  );
  const currentToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (currentToken) {
    const currentPayload = verifySessionToken(currentToken);
    if (
      currentPayload &&
      !entries.some((e) => e.sub === currentPayload.sub)
    ) {
      entries.unshift({
        sub: currentPayload.sub,
        email: currentPayload.email,
        token: currentToken,
      });
    }
  }
  return entries.slice(0, MAX_VAULT_ACCOUNTS);
}

export async function saveTokenToVault(token: string) {
  const payload = verifySessionToken(token);
  if (!payload) return;
  const cookieStore = await cookies();
  const existing = parseVaultTokens(
    cookieStore.get(ACCOUNT_VAULT_COOKIE_NAME)?.value
  ).filter((e) => e.sub !== payload.sub);
  const nextTokens = [token, ...existing.map((e) => e.token)].slice(
    0,
    MAX_VAULT_ACCOUNTS
  );

  cookieStore.set(ACCOUNT_VAULT_COOKIE_NAME, JSON.stringify(nextTokens), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: REMEMBER_SESSION_TTL_SECONDS,
  });
}

export async function removeUserFromVault(userId: string) {
  const cookieStore = await cookies();
  const existing = parseVaultTokens(
    cookieStore.get(ACCOUNT_VAULT_COOKIE_NAME)?.value
  ).filter((e) => e.sub !== userId);

  if (existing.length === 0) {
    cookieStore.set(ACCOUNT_VAULT_COOKIE_NAME, "", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 0,
    });
    return;
  }

  cookieStore.set(
    ACCOUNT_VAULT_COOKIE_NAME,
    JSON.stringify(existing.map((e) => e.token)),
    {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: REMEMBER_SESSION_TTL_SECONDS,
    }
  );
}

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

  await saveTokenToVault(token);
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();
  const currentToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const currentPayload = currentToken ? verifySessionToken(currentToken) : null;
  if (currentPayload) {
    await removeUserFromVault(currentPayload.sub);
  }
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
