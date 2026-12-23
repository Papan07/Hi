import { NextResponse, after } from "next/server";
import { prisma } from "@/lib/prisma";
import { handleAuthRouteError } from "@/lib/auth/http";
import { AuthFlowError } from "@/lib/auth/otp";
import { getSessionPayload } from "@/lib/auth/session";
import {
  assertConversationMember,
  getConversationMessages,
  serializeMessage,
} from "@/lib/chat/server";
import { emitToUser } from "@/lib/chat/realtime";
import { sendPushToUser } from "@/lib/chat/push-server";
import {
  isWithinQuietHours,
  parseNotificationSettings,
} from "@/lib/chat/notifications";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const [session, { id }] = await Promise.all([getSessionPayload(), params]);
    if (!session) {
      throw new AuthFlowError("Authentication required.", 401);
    }

    const skipRead =
      new URL(request.url).searchParams.get("skipRead") === "1";
    const data = await getConversationMessages(id, session.sub, skipRead);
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
    const [session, { id: conversationId }, rawPayload] = await Promise.all([
      getSessionPayload(),
      params,
      request.json().catch(() => null),
    ]);
    if (!session) {
      throw new AuthFlowError("Authentication required.", 401);
    }

    const currentUserId = session.sub;

    const payload = rawPayload as {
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

    const [conv, replyTarget] = await Promise.all([
      assertConversationMember(conversationId, currentUserId),
      replyToId
        ? prisma.message.findFirst({
            where: { id: replyToId, conversationId },
            select: { id: true },
          })
        : Promise.resolve(null),
    ]);

    if (replyToId && !replyTarget) {
      throw new AuthFlowError("Reply target not found.", 400);
    }

    const isSelfChat = conv.userAId === conv.userBId;

    if (!isSelfChat) {
      const targetPeerId =
        conv.userAId === currentUserId ? conv.userBId : conv.userAId;
      const blockRows = await prisma.user.findMany({
        where: { id: { in: [currentUserId, targetPeerId] } },
        select: { id: true, blockedUserIds: true },
      });
      const meBlockRow = blockRows.find((r) => r.id === currentUserId);
      const peerBlockRow = blockRows.find((r) => r.id === targetPeerId);

      if (meBlockRow?.blockedUserIds.includes(targetPeerId)) {
        throw new AuthFlowError(
          "You blocked this contact. Unblock to send messages.",
          403
        );
      }
      if (peerBlockRow?.blockedUserIds.includes(currentUserId)) {
        throw new AuthFlowError(
          "Message cannot be sent because this contact blocked you.",
          403
        );
      }
    }

    const defaultAttachmentBody =
      attachmentType === "audio"
        ? "🎤 Voice message"
        : attachmentType === "image"
          ? "📷 Photo"
          : attachmentType === "video"
            ? "🎥 Video"
            : "📎 Shared an attachment";

    const now = new Date();
    const [created] = await prisma.$transaction([
      prisma.message.create({
        data: {
          conversationId,
          senderId: currentUserId,
          body: text || defaultAttachmentBody,
          replyToId,
          attachmentLabel,
          attachmentType,
          attachmentUrl,
          attachmentDuration,
          deliveredAt: isSelfChat ? now : null,
          readAt: isSelfChat ? now : null,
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
        data: {
          updatedAt: new Date(),
          hiddenForUserIds: { set: [] },
        },
      }),
    ]);

    const senderPayload = serializeMessage(created, currentUserId);
    const peerId =
      !isSelfChat
        ? conv.userAId === currentUserId
          ? conv.userBId
          : conv.userAId
        : null;
    const peerPayload = peerId ? serializeMessage(created, peerId) : null;

    // Broadcast asynchronously after responding so message send feels instant.
    after(async () => {
      const broadcasts: Promise<void>[] = [
        emitToUser(currentUserId, "chat:message-created", {
          conversationId,
          message: senderPayload,
        }),
      ];
      if (peerId && peerPayload) {
        broadcasts.push(
          emitToUser(peerId, "chat:message-created", {
            conversationId,
            message: peerPayload,
          }),
          (async () => {
            const peerRow = await prisma.user.findUnique({
              where: { id: peerId },
              select: { notificationSettings: true },
            });
            const notif = parseNotificationSettings(
              peerRow?.notificationSettings
            );
            if (!notif.messageNotifications || isWithinQuietHours(notif)) {
              return;
            }
            await sendPushToUser(peerId, {
              kind: "message",
              title: created.sender.name,
              body: notif.showMessagePreview ? peerPayload.text : "New message",
              conversationId,
            });
          })()
        );
      }
      await Promise.all(broadcasts);
    });

    return NextResponse.json({ message: senderPayload }, { status: 201 });
  } catch (err) {
    return handleAuthRouteError(err);
  }
}
