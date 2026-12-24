import { NextResponse, after } from "next/server";
import { prisma } from "@/lib/prisma";
import { handleAuthRouteError } from "@/lib/auth/http";
import { AuthFlowError } from "@/lib/auth/otp";
import { getSessionPayload } from "@/lib/auth/session";
import { emitToUser } from "@/lib/chat/realtime";
import { assertConversationMember } from "@/lib/chat/server";

export async function POST(request: Request) {
  try {
    const [session, rawBody] = await Promise.all([
      getSessionPayload(),
      request.json().catch(() => null),
    ]);
    if (!session) {
      throw new AuthFlowError("Authentication required.", 401);
    }

    const currentUserId = session.sub;
    const body = rawBody as { conversationId?: unknown } | null;
    const conversationId =
      typeof body?.conversationId === "string"
        ? body.conversationId.trim()
        : "";

    let whereFilter: {
      conversationId?: string;
      conversation?: {
        OR: Array<{ userAId: string } | { userBId: string }>;
        NOT: { hiddenForUserIds: { has: string } };
      };
      senderId: { not: string };
      deliveredAt: null;
    };

    if (conversationId) {
      await assertConversationMember(conversationId, currentUserId);
      whereFilter = {
        conversationId,
        senderId: { not: currentUserId },
        deliveredAt: null,
      };
    } else {
      whereFilter = {
        conversation: {
          OR: [{ userAId: currentUserId }, { userBId: currentUserId }],
          NOT: { hiddenForUserIds: { has: currentUserId } },
        },
        senderId: { not: currentUserId },
        deliveredAt: null,
      };
    }

    const pending = await prisma.message.findMany({
      where: whereFilter,
      distinct: ["conversationId", "senderId"],
      select: { conversationId: true, senderId: true },
    });

    if (pending.length === 0) {
      return NextResponse.json({ ok: true, count: 0 });
    }

    const now = new Date();
    const result = await prisma.message.updateMany({
      where: {
        ...whereFilter,
        createdAt: { lte: now },
      },
      data: { deliveredAt: now },
    });

    const deliveredUpTo = now.toISOString();
    after(async () => {
      await Promise.all(
        pending.map((item) =>
          emitToUser(item.senderId, "chat:messages-delivered", {
            conversationId: item.conversationId,
            receiverId: currentUserId,
            deliveredUpTo,
          })
        )
      );
    });

    return NextResponse.json({ ok: true, count: result.count });
  } catch (err) {
    return handleAuthRouteError(err);
  }
}
