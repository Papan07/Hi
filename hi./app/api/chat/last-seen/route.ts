import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { handleAuthRouteError } from "@/lib/auth/http";
import { getSessionPayload } from "@/lib/auth/session";

export async function POST() {
  try {
    const session = await getSessionPayload();
    if (!session) {
      return NextResponse.json({ ok: false }, { status: 401 });
    }

    const now = new Date();
    await prisma.user.update({
      where: { id: session.sub },
      data: { lastSeenAt: now },
      select: { id: true },
    });

    return NextResponse.json({ ok: true, lastSeenAt: now.toISOString() });
  } catch (err) {
    return handleAuthRouteError(err);
  }
}
