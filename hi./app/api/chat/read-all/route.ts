import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { handleAuthRouteError } from "@/lib/auth/http";
import { AuthFlowError } from "@/lib/auth/otp";
import { getCurrentUser } from "@/lib/auth/session";

export async function POST() {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      throw new AuthFlowError("Authentication required.", 401);
    }

    const conversations = await prisma.conversation.findMany({
      where: {
        OR: [{ userAId: currentUser.id }, { userBId: currentUser.id }],
      },
      select: { id: true },
    });

    if (conversations.length > 0) {
      const convIds = conversations.map((c) => c.id);
      const now = new Date();
      await Promise.all([
        prisma.message.updateMany({
          where: {
            conversationId: { in: convIds },
            senderId: { not: currentUser.id },
            readAt: null,
          },
          data: { readAt: now },
        }),
        prisma.message.updateMany({
          where: {
            conversationId: { in: convIds },
            senderId: { not: currentUser.id },
            deliveredAt: null,
          },
          data: { deliveredAt: now },
        }),
      ]);
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleAuthRouteError(err);
  }
}
