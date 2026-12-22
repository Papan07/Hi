import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { handleAuthRouteError } from "@/lib/auth/http";
import { AuthFlowError } from "@/lib/auth/otp";
import { getSessionPayload } from "@/lib/auth/session";

export async function GET() {
  try {
    const session = await getSessionPayload();
    if (!session) {
      throw new AuthFlowError("Authentication required.", 401);
    }

    const pending = await prisma.pendingCall.findFirst({
      where: {
        calleeId: session.sub,
        status: "ringing",
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        conversationId: true,
        callerId: true,
        callType: true,
        offerJson: true,
        callerJson: true,
      },
    });

    if (!pending) {
      return NextResponse.json({ call: null });
    }

    return NextResponse.json({
      call: {
        fromUserId: pending.callerId,
        conversationId: pending.conversationId,
        callType: pending.callType,
        offer: pending.offerJson,
        caller: pending.callerJson,
      },
    });
  } catch (err) {
    return handleAuthRouteError(err);
  }
}
