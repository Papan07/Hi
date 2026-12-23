import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { handleAuthRouteError } from "@/lib/auth/http";
import { AuthFlowError } from "@/lib/auth/otp";
import { getCurrentUser } from "@/lib/auth/session";
import {
  normalizeNotificationSound,
  normalizeRingtone,
  parseNotificationSettings,
} from "@/lib/chat/notifications";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      throw new AuthFlowError("Authentication required.", 401);
    }

    const row = await prisma.user.findUnique({
      where: { id: currentUser.id },
      select: { notificationSettings: true },
    });

    return NextResponse.json({
      notifications: parseNotificationSettings(row?.notificationSettings),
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
      select: { notificationSettings: true },
    });

    const existingObj: Record<string, unknown> =
      row?.notificationSettings &&
      typeof row.notificationSettings === "object" &&
      !Array.isArray(row.notificationSettings)
        ? { ...(row.notificationSettings as Record<string, unknown>) }
        : { ...parseNotificationSettings(null) };

    const body = rawBody as Record<string, unknown> | null;

    if (typeof body?.messageNotifications === "boolean") {
      existingObj.messageNotifications = body.messageNotifications;
    }
    if (typeof body?.showMessagePreview === "boolean") {
      existingObj.showMessagePreview = body.showMessagePreview;
    }
    if (body?.notificationSound !== undefined) {
      existingObj.notificationSound = normalizeNotificationSound(
        body.notificationSound
      );
    }
    if (typeof body?.groupNotifications === "boolean") {
      existingObj.groupNotifications = body.groupNotifications;
    }
    if (typeof body?.onlyWhenMentioned === "boolean") {
      existingObj.onlyWhenMentioned = body.onlyWhenMentioned;
    }
    if (typeof body?.callNotifications === "boolean") {
      existingObj.callNotifications = body.callNotifications;
    }
    if (body?.ringtone !== undefined) {
      existingObj.ringtone = normalizeRingtone(body.ringtone);
    }
    if (typeof body?.quietHours === "boolean") {
      existingObj.quietHours = body.quietHours;
    }
    if (
      typeof body?.utcOffsetMinutes === "number" &&
      Number.isFinite(body.utcOffsetMinutes) &&
      body.utcOffsetMinutes >= -840 &&
      body.utcOffsetMinutes <= 840
    ) {
      existingObj.utcOffsetMinutes = Math.round(body.utcOffsetMinutes);
    }

    const updated = await prisma.user.update({
      where: { id: currentUser.id },
      data: {
        notificationSettings: existingObj as Prisma.InputJsonValue,
      },
      select: { notificationSettings: true },
    });

    return NextResponse.json({
      ok: true,
      notifications: parseNotificationSettings(updated.notificationSettings),
    });
  } catch (err) {
    return handleAuthRouteError(err);
  }
}
