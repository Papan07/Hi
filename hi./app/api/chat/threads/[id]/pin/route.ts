import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { handleAuthRouteError } from "@/lib/auth/http";
import { AuthFlowError } from "@/lib/auth/otp";
import { getCurrentUser } from "@/lib/auth/session";
import { assertConversationMember } from "@/lib/chat/server";
import { emitToUser } from "@/lib/chat/realtime";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      throw new AuthFlowError("Authentication required.", 401);
    }

    const { id: conversationId } = await params;
    const conv = await assertConversationMember(conversationId, currentUser.id);

    const body = (await request.json().catch(() => null)) as {
      messageId?: unknown;
    } | null;

    const messageId =
      typeof body?.messageId === "string" && body.messageId.trim()
        ? body.messageId.trim()
        : null;

    let pinnedText: string | null = null;
    if (messageId) {
      const msg = await prisma.message.findFirst({
        where: { id: messageId, conversationId },
        select: { id: true, body: true },
      });
      if (!msg) {
        throw new AuthFlowError("Message not found in this chat.", 404);
      }
      pinnedText = msg.body;
    }

    await prisma.conversation.update({
      where: { id: conversationId },
      data: { pinnedMessageId: messageId },
    });

    const pinPayload = {
      conversationId,
      pinnedMessageId: messageId,
      pinnedText,
    };
    const broadcasts: Promise<void>[] = [
      emitToUser(currentUser.id, "chat:pin-updated", pinPayload),
    ];
    const peerId =
      conv.userAId === currentUser.id ? conv.userBId : conv.userAId;
    if (peerId !== currentUser.id) {
      broadcasts.push(emitToUser(peerId, "chat:pin-updated", pinPayload));
    }
    await Promise.all(broadcasts);

    return NextResponse.json({
      ok: true,
      pinnedMessageId: messageId,
      pinnedText,
    });
  } catch (err) {
    return handleAuthRouteError(err);
  }
}
