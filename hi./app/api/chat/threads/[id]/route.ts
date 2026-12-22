import { NextResponse, after } from "next/server";
import { prisma } from "@/lib/prisma";
import { handleAuthRouteError } from "@/lib/auth/http";
import { AuthFlowError } from "@/lib/auth/otp";
import { getSessionPayload } from "@/lib/auth/session";
import { emitToUser } from "@/lib/chat/realtime";
import { assertConversationMember } from "@/lib/chat/server";

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const [session, { id: conversationId }] = await Promise.all([
      getSessionPayload(),
      params,
    ]);
    if (!session) {
      throw new AuthFlowError("Authentication required.", 401);
    }

    const mode =
      new URL(request.url).searchParams.get("mode") === "clear"
        ? "clear"
        : "delete";

    const currentUserId = session.sub;
    const conv = await assertConversationMember(conversationId, currentUserId);
    const isSelfChat = conv.userAId === conv.userBId;

    await prisma.message.updateMany({
      where: {
        conversationId,
        NOT: { deletedForUserIds: { has: currentUserId } },
      },
      data: {
        deletedForUserIds: { push: currentUserId },
      },
    });

    if (
      mode === "delete" &&
      !isSelfChat &&
      !conv.hiddenForUserIds.includes(currentUserId)
    ) {
      await prisma.conversation.update({
        where: { id: conversationId },
        data: {
          hiddenForUserIds: { push: currentUserId },
        },
      });
    }

    after(async () => {
      await emitToUser(currentUserId, "chat:thread-deleted", {
        conversationId,
        isSelfChat,
        mode,
      });
    });

    return NextResponse.json({
      ok: true,
      conversationId,
      isSelfChat,
      mode,
    });
  } catch (err) {
    return handleAuthRouteError(err);
  }
}
