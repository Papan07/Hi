import { NextResponse, after } from "next/server";
import { handleAuthRouteError } from "@/lib/auth/http";
import { AuthFlowError } from "@/lib/auth/otp";
import { getCurrentUser } from "@/lib/auth/session";
import { emitToUser } from "@/lib/chat/realtime";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      throw new AuthFlowError("Authentication required.", 401);
    }

    const row = await prisma.user.findUnique({
      where: { id: currentUser.id },
      select: { blockedUserIds: true },
    });

    return NextResponse.json({
      blockedUserIds: row?.blockedUserIds ?? [],
    });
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
    if (!targetUserId || targetUserId === currentUser.id) {
      throw new AuthFlowError("Invalid user to block.", 400);
    }

    const [meRow, targetRow] = await Promise.all([
      prisma.user.findUnique({
        where: { id: currentUser.id },
        select: { blockedUserIds: true },
      }),
      prisma.user.findUnique({
        where: { id: targetUserId },
        select: { id: true },
      }),
    ]);

    if (!targetRow) {
      throw new AuthFlowError("User not found.", 404);
    }

    const nextBlocked = Array.from(
      new Set([...(meRow?.blockedUserIds ?? []), targetUserId])
    );

    await prisma.user.update({
      where: { id: currentUser.id },
      data: { blockedUserIds: nextBlocked },
    });

    after(async () => {
      await Promise.all([
        emitToUser(currentUser.id, "chat:block-updated", {
          targetUserId,
          blocked: true,
        }),
        emitToUser(targetUserId, "chat:block-updated", {
          byUserId: currentUser.id,
          blocked: true,
        }),
      ]);
    });

    return NextResponse.json({
      ok: true,
      blockedUserIds: nextBlocked,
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
      throw new AuthFlowError("Invalid user to unblock.", 400);
    }

    const meRow = await prisma.user.findUnique({
      where: { id: currentUser.id },
      select: { blockedUserIds: true },
    });

    const nextBlocked = (meRow?.blockedUserIds ?? []).filter(
      (id) => id !== targetUserId
    );

    await prisma.user.update({
      where: { id: currentUser.id },
      data: { blockedUserIds: nextBlocked },
    });

    after(async () => {
      await Promise.all([
        emitToUser(currentUser.id, "chat:block-updated", {
          targetUserId,
          blocked: false,
        }),
        emitToUser(targetUserId, "chat:block-updated", {
          byUserId: currentUser.id,
          blocked: false,
        }),
      ]);
    });

    return NextResponse.json({
      ok: true,
      blockedUserIds: nextBlocked,
    });
  } catch (err) {
    return handleAuthRouteError(err);
  }
}
