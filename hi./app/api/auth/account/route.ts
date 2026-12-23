import { NextResponse } from "next/server";
import { handleAuthRouteError } from "@/lib/auth/http";
import { AuthFlowError } from "@/lib/auth/otp";
import { clearSessionCookie, getCurrentUser } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";

export async function DELETE(request: Request) {
  try {
    const [currentUser, rawBody] = await Promise.all([
      getCurrentUser(),
      request.json().catch(() => null),
    ]);
    if (!currentUser) {
      throw new AuthFlowError("Authentication required.", 401);
    }

    const body = rawBody as { confirmText?: unknown } | null;
    const confirmText =
      typeof body?.confirmText === "string"
        ? body.confirmText.trim().toUpperCase()
        : "";

    if (confirmText !== "DELETE") {
      throw new AuthFlowError('Type "DELETE" to confirm account deletion.', 400);
    }

    await prisma.user.delete({
      where: { id: currentUser.id },
    });

    await clearSessionCookie();

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleAuthRouteError(err);
  }
}
