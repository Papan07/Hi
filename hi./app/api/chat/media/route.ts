import { NextResponse } from "next/server";
import { handleAuthRouteError } from "@/lib/auth/http";
import { AuthFlowError } from "@/lib/auth/otp";
import { getSessionPayload } from "@/lib/auth/session";
import { assertConversationMember, serializeMessage } from "@/lib/chat/server";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  try {
    const session = await getSessionPayload();
    if (!session) {
      throw new AuthFlowError("Authentication required.", 401);
    }

    const currentUserId = session.sub;
    const conversationId = new URL(request.url).searchParams
      .get("conversationId")
      ?.trim();

    let scopeFilter:
      | { conversationId: string }
      | {
          conversation: {
            OR: Array<{ userAId: string } | { userBId: string }>;
            NOT: { hiddenForUserIds: { has: string } };
          };
        };

    if (conversationId) {
      await assertConversationMember(conversationId, currentUserId);
      scopeFilter = { conversationId };
    } else {
      scopeFilter = {
        conversation: {
          OR: [{ userAId: currentUserId }, { userBId: currentUserId }],
          NOT: { hiddenForUserIds: { has: currentUserId } },
        },
      };
    }

    const [mediaRows, totalMessageCount] = await Promise.all([
      prisma.message.findMany({
        where: {
          ...scopeFilter,
          deletedForEveryoneAt: null,
          NOT: { deletedForUserIds: { has: currentUserId } },
          OR: [
            { attachmentUrl: { not: null } },
            { attachmentLabel: { not: null } },
          ],
        },
        orderBy: { createdAt: "desc" },
        take: 60,
        include: {
          sender: { select: { id: true, name: true } },
          replyTo: {
            select: {
              id: true,
              body: true,
              deletedForEveryoneAt: true,
              sender: { select: { id: true, name: true } },
            },
          },
        },
      }),
      prisma.message.count({
        where: {
          ...scopeFilter,
          NOT: { deletedForUserIds: { has: currentUserId } },
        },
      }),
    ]);

    return NextResponse.json({
      mediaItems: mediaRows.map((m) => serializeMessage(m, currentUserId)),
      totalMessageCount,
    });
  } catch (err) {
    return handleAuthRouteError(err);
  }
}
