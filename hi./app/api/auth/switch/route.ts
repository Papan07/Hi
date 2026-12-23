import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { handleAuthRouteError } from "@/lib/auth/http";
import { AuthFlowError } from "@/lib/auth/otp";
import {
  getCurrentUser,
  getVaultSessions,
  removeUserFromVault,
  saveTokenToVault,
} from "@/lib/auth/session";
import {
  REMEMBER_SESSION_TTL_SECONDS,
  SESSION_COOKIE_NAME,
  verifySessionToken,
} from "@/lib/auth/token";
import { resolveAvatarUrl } from "@/lib/chat/avatar-server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      throw new AuthFlowError("Authentication required.", 401);
    }

    const cookieStore = await cookies();
    const currentToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (currentToken) {
      await saveTokenToVault(currentToken);
    }

    const vaultEntries = await getVaultSessions();
    const userIds = vaultEntries.map((e) => e.sub);

    const rows = await prisma.user.findMany({
      where: { id: { in: userIds } },
      select: {
        id: true,
        name: true,
        username: true,
        email: true,
        statusNote: true,
      },
    });

    const rowMap = new Map(rows.map((r) => [r.id, r]));
    const accounts = await Promise.all(
      userIds
        .map((id) => rowMap.get(id))
        .filter((u): u is NonNullable<typeof u> => Boolean(u))
        .map(async (u) => ({
          id: u.id,
          name: u.name,
          username: u.username,
          email: u.email,
          statusNote: u.statusNote,
          avatarUrl: await resolveAvatarUrl(u.id),
          isCurrent: u.id === currentUser.id,
        }))
    );

    return NextResponse.json({ accounts });
  } catch (err) {
    return handleAuthRouteError(err);
  }
}

export async function POST(request: Request) {
  try {
    const [currentUser, rawBody] = await Promise.all([
      getCurrentUser(),
      request.json().catch(() => null),
    ]);
    if (!currentUser) {
      throw new AuthFlowError("Authentication required.", 401);
    }

    const targetUserId =
      typeof (rawBody as { targetUserId?: unknown } | null)?.targetUserId ===
      "string"
        ? (rawBody as { targetUserId: string }).targetUserId.trim()
        : "";
    if (!targetUserId) {
      throw new AuthFlowError("Select an account to switch to.", 400);
    }

    const vaultEntries = await getVaultSessions();
    const entry = vaultEntries.find((e) => e.sub === targetUserId);
    if (!entry) {
      throw new AuthFlowError(
        "Session for this account is not saved on this device. Please sign in to it first.",
        401
      );
    }

    const verified = verifySessionToken(entry.token);
    if (!verified || verified.sub !== targetUserId) {
      await removeUserFromVault(targetUserId);
      throw new AuthFlowError(
        "Saved session expired. Please sign in to this account again.",
        401
      );
    }

    const targetUser = await prisma.user.findUnique({
      where: { id: targetUserId },
      select: { id: true, email: true, name: true },
    });
    if (!targetUser) {
      await removeUserFromVault(targetUserId);
      throw new AuthFlowError("Account no longer exists.", 404);
    }

    const cookieStore = await cookies();
    cookieStore.set(SESSION_COOKIE_NAME, entry.token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: REMEMBER_SESSION_TTL_SECONDS,
    });
    await saveTokenToVault(entry.token);

    return NextResponse.json({
      ok: true,
      user: targetUser,
    });
  } catch (err) {
    return handleAuthRouteError(err);
  }
}

export async function DELETE(request: Request) {
  try {
    const [currentUser, rawBody] = await Promise.all([
      getCurrentUser(),
      request.json().catch(() => null),
    ]);
    if (!currentUser) {
      throw new AuthFlowError("Authentication required.", 401);
    }

    const targetUserId =
      typeof (rawBody as { targetUserId?: unknown } | null)?.targetUserId ===
      "string"
        ? (rawBody as { targetUserId: string }).targetUserId.trim()
        : "";
    if (!targetUserId) {
      throw new AuthFlowError("Invalid account ID.", 400);
    }
    if (targetUserId === currentUser.id) {
      throw new AuthFlowError(
        "Sign out instead of removing the active account.",
        400
      );
    }

    await removeUserFromVault(targetUserId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleAuthRouteError(err);
  }
}
