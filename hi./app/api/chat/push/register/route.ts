import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { handleAuthRouteError } from "@/lib/auth/http";
import { AuthFlowError } from "@/lib/auth/otp";
import { getSessionPayload } from "@/lib/auth/session";

export async function POST(request: Request) {
  try {
    const [session, rawBody] = await Promise.all([
      getSessionPayload(),
      request.json().catch(() => null),
    ]);
    if (!session) {
      throw new AuthFlowError("Authentication required.", 401);
    }

    const body = rawBody as {
      kind?: unknown;
      token?: unknown;
      p256dh?: unknown;
      auth?: unknown;
    } | null;

    const kind = body?.kind === "fcm" || body?.kind === "web" ? body.kind : null;
    const token = typeof body?.token === "string" ? body.token.trim() : "";
    const p256dh = typeof body?.p256dh === "string" ? body.p256dh.trim() : null;
    const auth = typeof body?.auth === "string" ? body.auth.trim() : null;

    if (!kind || !token || token.length > 2048) {
      throw new AuthFlowError("Invalid push subscription payload.", 400);
    }

    await prisma.pushDevice.upsert({
      where: { token },
      update: {
        userId: session.sub,
        kind,
        p256dh,
        auth,
      },
      create: {
        userId: session.sub,
        kind,
        token,
        p256dh,
        auth,
      },
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleAuthRouteError(err);
  }
}

export async function DELETE(request: Request) {
  try {
    const [session, rawBody] = await Promise.all([
      getSessionPayload(),
      request.json().catch(() => null),
    ]);
    if (!session) {
      return NextResponse.json({ ok: true });
    }

    const body = rawBody as { token?: unknown } | null;
    const token = typeof body?.token === "string" ? body.token.trim() : "";

    if (token) {
      await prisma.pushDevice.deleteMany({
        where: { userId: session.sub, token },
      });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleAuthRouteError(err);
  }
}
