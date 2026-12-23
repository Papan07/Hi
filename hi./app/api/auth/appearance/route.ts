import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { handleAuthRouteError } from "@/lib/auth/http";
import { AuthFlowError } from "@/lib/auth/otp";
import { getCurrentUser } from "@/lib/auth/session";
import {
  normalizeBubbleStyle,
  normalizeTextSize,
  parseAppearanceSettings,
} from "@/lib/chat/appearance";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      throw new AuthFlowError("Authentication required.", 401);
    }

    const row = await prisma.user.findUnique({
      where: { id: currentUser.id },
      select: { appearanceSettings: true },
    });

    return NextResponse.json({
      appearance: parseAppearanceSettings(row?.appearanceSettings),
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
      select: { appearanceSettings: true },
    });

    const existingObj: Record<string, unknown> =
      row?.appearanceSettings &&
      typeof row.appearanceSettings === "object" &&
      !Array.isArray(row.appearanceSettings)
        ? { ...(row.appearanceSettings as Record<string, unknown>) }
        : { ...parseAppearanceSettings(null) };

    const body = rawBody as Record<string, unknown> | null;

    if (body?.textSize !== undefined) {
      existingObj.textSize = normalizeTextSize(body.textSize);
    }
    if (body?.bubbleStyle !== undefined) {
      existingObj.bubbleStyle = normalizeBubbleStyle(body.bubbleStyle);
    }
    if (typeof body?.largeEmoji === "boolean") {
      existingObj.largeEmoji = body.largeEmoji;
    }
    if (typeof body?.reduceMotion === "boolean") {
      existingObj.reduceMotion = body.reduceMotion;
    }
    if (typeof body?.showLinkPreviews === "boolean") {
      existingObj.showLinkPreviews = body.showLinkPreviews;
    }

    const updated = await prisma.user.update({
      where: { id: currentUser.id },
      data: {
        appearanceSettings: existingObj as Prisma.InputJsonValue,
      },
      select: { appearanceSettings: true },
    });

    return NextResponse.json({
      ok: true,
      appearance: parseAppearanceSettings(updated.appearanceSettings),
    });
  } catch (err) {
    return handleAuthRouteError(err);
  }
}
