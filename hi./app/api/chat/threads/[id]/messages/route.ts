import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { handleAuthRouteError } from "@/lib/auth/http";
import { AuthFlowError } from "@/lib/auth/otp";
import { getCurrentUser } from "@/lib/auth/session";
import {
  assertConversationMember,
  getConversationMessages,
  serializeMessage,
} from "@/lib/chat/server";
import { emitToUser } from "@/lib/chat/realtime";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      throw new AuthFlowError("Authentication required.", 401);
    }

    const { id } = await params;
    const data = await getConversationMessages(id, currentUser.id);
    return NextResponse.json(data);
  } catch (err) {
    return handleAuthRouteError(err);
  }
}

export async function POST(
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

    const payload = (await request.json().catch(() => null)) as {
      text?: unknown;
      replyToId?: unknown;
      attachmentLabel?: unknown;
      attachmentType?: unknown;
      attachmentUrl?: unknown;
      attachmentDuration?: unknown;
      attachmentSize?: unknown;
    } | null;

    const text = typeof payload?.text === "string" ? payload.text.trim() : "";
    const replyToId =
      typeof payload?.replyToId === "string" && payload.replyToId.trim()
        ? payload.replyToId.trim()
        : null;
    const attachmentLabel =
      typeof payload?.attachmentLabel === "string" &&
      payload.attachmentLabel.trim()
        ? payload.attachmentLabel.trim().slice(0, 120)
        : null;
    const attachmentType =
      payload?.attachmentType === "image" ||
      payload?.attachmentType === "video" ||
      payload?.attachmentType === "audio" ||
      payload?.attachmentType === "file"
        ? payload.attachmentType
        : null;
    const attachmentUrl =
      typeof payload?.attachmentUrl === "string" &&
      payload.attachmentUrl.startsWith("/api/chat/media/")
        ? payload.attachmentUrl.trim().slice(0, 256)
        : null;
    const attachmentDuration =
      attachmentType === "file"
        ? typeof payload?.attachmentSize === "number" &&
          Number.isFinite(payload.attachmentSize)
          ? Math.min(100 * 1024 * 1024, Math.max(0, Math.round(payload.attachmentSize)))
          : null
        : typeof payload?.attachmentDuration === "number" &&
            Number.isFinite(payload.attachmentDuration)
          ? Math.min(3600, Math.max(0, Math.round(payload.attachmentDuration)))
          : null;

    if (!text && !attachmentLabel && !attachmentUrl) {
      throw new AuthFlowError("Message cannot be empty.", 400);
    }

    if (text.length > 2000) {
      throw new AuthFlowError(
        "Message is too long (maximum 2000 characters).",
        400
      );
    }

    if (replyToId) {
      const targetMsg = await prisma.message.findFirst({
        where: { id: replyToId, conversationId },
        select: { id: true },
      });
      if (!targetMsg) {
        throw new AuthFlowError("Reply target not found.", 400);
      }
    }

    const isSelfChat = conv.userAId === conv.userBId;

    const defaultAttachmentBody =
      attachmentType === "audio"
        ? "🎤 Voice message"
        : attachmentType === "image"
          ? "📷 Photo"
          : attachmentType === "video"
            ? "🎥 Video"
            : "📎 Shared an attachment";

    const [created] = await prisma.$transaction([
      prisma.message.create({
        data: {
          conversationId,
          senderId: currentUser.id,
          body: text || defaultAttachmentBody,
          replyToId,
          attachmentLabel,
          attachmentType,
          attachmentUrl,
          attachmentDuration,
          readAt: isSelfChat ? new Date() : null,
        },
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
      prisma.conversation.update({
        where: { id: conversationId },
        data: { updatedAt: new Date() },
      }),
    ]);

    const senderPayload = serializeMessage(created, currentUser.id);
    const broadcasts: Promise<void>[] = [
      emitToUser(currentUser.id, "chat:message-created", {
        conversationId,
        message: senderPayload,
      }),
    ];

    if (!isSelfChat) {
      const peerId =
        conv.userAId === currentUser.id ? conv.userBId : conv.userAId;
      broadcasts.push(
        emitToUser(peerId, "chat:message-created", {
          conversationId,
          message: serializeMessage(created, peerId),
        })
      );
    }

    await Promise.all(broadcasts);

    return NextResponse.json({ message: senderPayload }, { status: 201 });
  } catch (err) {
    return handleAuthRouteError(err);
  }
}
