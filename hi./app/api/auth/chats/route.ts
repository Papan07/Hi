import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { handleAuthRouteError } from "@/lib/auth/http";
import { AuthFlowError } from "@/lib/auth/otp";
import { getCurrentUser } from "@/lib/auth/session";
import {
  normalizeAutoDownload,
  normalizeLanguage,
  parseChatSettings,
} from "@/lib/chat/chat-settings";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      throw new AuthFlowError("Authentication required.", 401);
    }

    const row = await prisma.user.findUnique({
      where: { id: currentUser.id },
      select: { chatSettings: true },
    });

    return NextResponse.json({
      chatSettings: parseChatSettings(row?.chatSettings),
    });
  } catch (err) {
    return handleAuthRouteError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const [currentUser, rawBody] = await Promise.all([
      getCurrentUser(),
      request.json().catch(() => null),
    ]);
    if (!currentUser) {
      throw new AuthFlowError("Authentication required.", 401);
    }

    const row = await prisma.user.findUnique({
      where: { id: currentUser.id },
      select: { chatSettings: true },
    });

    const existingObj: Record<string, unknown> =
      row?.chatSettings &&
      typeof row.chatSettings === "object" &&
      !Array.isArray(row.chatSettings)
        ? { ...(row.chatSettings as Record<string, unknown>) }
        : { ...parseChatSettings(null) };

    const body = rawBody as Record<string, unknown> | null;

    if (typeof body?.enterKeySends === "boolean") {
      existingObj.enterKeySends = body.enterKeySends;
    }
    if (body?.autoDownloadPhotos !== undefined) {
      existingObj.autoDownloadPhotos = normalizeAutoDownload(
        body.autoDownloadPhotos
      );
    }
    if (body?.autoDownloadVideos !== undefined) {
      existingObj.autoDownloadVideos = normalizeAutoDownload(
        body.autoDownloadVideos
      );
    }
    if (typeof body?.keepChatsArchived === "boolean") {
      existingObj.keepChatsArchived = body.keepChatsArchived;
    }
    if (body?.language !== undefined) {
      existingObj.language = normalizeLanguage(body.language);
    }
    if (Array.isArray(body?.archivedThreadIds)) {
      existingObj.archivedThreadIds = Array.from(
        new Set(
          body.archivedThreadIds.filter(
            (id): id is string => typeof id === "string"
          )
        )
      );
    }

    const updated = await prisma.user.update({
      where: { id: currentUser.id },
      data: {
        chatSettings: existingObj as Prisma.InputJsonValue,
      },
      select: { chatSettings: true },
    });

    return NextResponse.json({
      ok: true,
      chatSettings: parseChatSettings(updated.chatSettings),
    });
  } catch (err) {
    return handleAuthRouteError(err);
  }
}
