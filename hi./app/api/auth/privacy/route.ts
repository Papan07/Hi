import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { handleAuthRouteError } from "@/lib/auth/http";
import { AuthFlowError } from "@/lib/auth/otp";
import { getCurrentUser } from "@/lib/auth/session";
import {
  normalizeVisibilityOption,
  parsePrivacySettings,
} from "@/lib/chat/privacy";
import { prisma } from "@/lib/prisma";

function hashPin(pin: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(pin, salt, 32).toString("hex");
  return `${salt}:${derived}`;
}

export async function GET() {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      throw new AuthFlowError("Authentication required.", 401);
    }

    const row = await prisma.user.findUnique({
      where: { id: currentUser.id },
      select: { privacySettings: true },
    });

    return NextResponse.json({
      privacy: parsePrivacySettings(row?.privacySettings),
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
      select: { privacySettings: true },
    });

    const existingObj =
      row?.privacySettings &&
      typeof row.privacySettings === "object" &&
      !Array.isArray(row.privacySettings)
        ? ({ ...(row.privacySettings as Record<string, unknown>) } as Record<
            string,
            unknown
          >)
        : {};

    const body = rawBody as {
      lastSeenVis?: unknown;
      photoVis?: unknown;
      aboutVis?: unknown;
      statusVis?: unknown;
      twoStepAction?: unknown;
      twoStepPin?: unknown;
    } | null;

    if (body?.lastSeenVis !== undefined) {
      existingObj.lastSeenVis = normalizeVisibilityOption(body.lastSeenVis);
    }
    if (body?.photoVis !== undefined) {
      existingObj.photoVis = normalizeVisibilityOption(body.photoVis);
    }
    if (body?.aboutVis !== undefined) {
      existingObj.aboutVis = normalizeVisibilityOption(body.aboutVis);
    }
    if (body?.statusVis !== undefined) {
      existingObj.statusVis = normalizeVisibilityOption(body.statusVis);
    }

    if (body?.twoStepAction === "enable") {
      const pin = typeof body.twoStepPin === "string" ? body.twoStepPin.trim() : "";
      if (!/^\d{4,6}$/.test(pin)) {
        throw new AuthFlowError("PIN must be 4 to 6 digits.", 400);
      }
      existingObj.twoStepPinHash = hashPin(pin);
    } else if (body?.twoStepAction === "disable") {
      delete existingObj.twoStepPinHash;
    }

    const updated = await prisma.user.update({
      where: { id: currentUser.id },
      data: {
        privacySettings: existingObj as Prisma.InputJsonValue,
      },
      select: { privacySettings: true },
    });

    return NextResponse.json({
      ok: true,
      privacy: parsePrivacySettings(updated.privacySettings),
    });
  } catch (err) {
    return handleAuthRouteError(err);
  }
}
