import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { handleAuthRouteError } from "@/lib/auth/http";
import { AuthFlowError } from "@/lib/auth/otp";
import { getCurrentUser } from "@/lib/auth/session";
import {
  assertConversationMember,
  normalizeReactionMap,
  serializeMessage,
} from "@/lib/chat/server";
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

    const { id: messageId } = await params;
    const body = (await request.json().catch(() => null)) as {
      emoji?: unknown;
    } | null;

    const emoji = typeof body?.emoji === "string" ? body.emoji.trim() : "";
    if (!emoji || emoji.length > 16) {
      throw new AuthFlowError("Please select a valid emoji.", 400);
    }

    const existing = await prisma.message.findUnique({
      where: { id: messageId },
      select: { id: true, conversationId: true, reactions: true },
    });

    if (!existing) {
      throw new AuthFlowError("Message not found.", 404);
    }

    const conv = await assertConversationMember(
      existing.conversationId,
      currentUser.id
    );

    const map = normalizeReactionMap(existing.reactions);
    const list = map[emoji] ?? [];
    const hasReacted = list.includes(currentUser.id);

    if (hasReacted) {
      const nextList = list.filter((uid) => uid !== currentUser.id);
      if (nextList.length === 0) {
        delete map[emoji];
      } else {
        map[emoji] = nextList;
      }
    } else {
      map[emoji] = [...list, currentUser.id];
    }

    const updated = await prisma.message.update({
      where: { id: messageId },
      data: { reactions: map },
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
    });

    const senderPayload = serializeMessage(updated, currentUser.id);
    const broadcasts: Promise<void>[] = [
      emitToUser(currentUser.id, "chat:message-updated", {
        conversationId: existing.conversationId,
        message: senderPayload,
      }),
    ];

    const peerId =
      conv.userAId === currentUser.id ? conv.userBId : conv.userAId;
    if (peerId !== currentUser.id) {
      broadcasts.push(
        emitToUser(peerId, "chat:message-updated", {
          conversationId: existing.conversationId,
          message: serializeMessage(updated, peerId),
        })
      );
    }

    await Promise.all(broadcasts);

    return NextResponse.json({
      message: senderPayload,
    });
  } catch (err) {
    return handleAuthRouteError(err);
  }
}
