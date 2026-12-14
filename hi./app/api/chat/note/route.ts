import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { handleAuthRouteError } from "@/lib/auth/http";
import { AuthFlowError } from "@/lib/auth/otp";
import { getCurrentUser } from "@/lib/auth/session";

export async function PATCH(request: Request) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      throw new AuthFlowError("Authentication required.", 401);
    }

    const body = (await request.json().catch(() => null)) as {
      statusNote?: unknown;
    } | null;

    const statusNote =
      typeof body?.statusNote === "string"
        ? body.statusNote.trim().slice(0, 60)
        : "";

    await prisma.user.update({
      where: { id: currentUser.id },
      data: { statusNote: statusNote || null },
    });

    return NextResponse.json({ ok: true, statusNote: statusNote || null });
  } catch (err) {
    return handleAuthRouteError(err);
  }
}
