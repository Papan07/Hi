import { unlink } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { handleAuthRouteError } from "@/lib/auth/http";
import { AuthFlowError } from "@/lib/auth/otp";
import { getCurrentUser } from "@/lib/auth/session";
import {
  assertConversationMember,
  getLatestVisibleMessagePreview,
  serializeMessage,
} from "@/lib/chat/server";
import { emitToUser } from "@/lib/chat/realtime";

const UPLOAD_DIR = path.join(process.cwd(), "uploads", "chat");

async function removeUploadedMediaFile(attachmentUrl: string | null) {
  if (!attachmentUrl || !attachmentUrl.startsWith("/api/chat/media/")) {
    return;
  }
  const filename = attachmentUrl.slice("/api/chat/media/".length);
  if (!/^[a-zA-Z0-9_-]+\.[a-zA-Z0-9]{1,8}$/.test(filename)) {
    return;
  }
  await unlink(path.join(UPLOAD_DIR, filename)).catch(() => {});
}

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
      text?: unknown;
    } | null;

    const text = typeof body?.text === "string" ? body.text.trim() : "";
    if (!text) {
      throw new AuthFlowError("Edited message cannot be empty.", 400);
    }
    if (text.length > 2000) {
      throw new AuthFlowError(
        "Message is too long (maximum 2000 characters).",
        400
      );
    }

    const existing = await prisma.message.findUnique({
      where: { id: messageId },
      select: {
        id: true,
        conversationId: true,
        senderId: true,
        attachmentUrl: true,
        attachmentLabel: true,
        deletedForEveryoneAt: true,
      },
    });

    if (!existing) {
      throw new AuthFlowError("Message not found.", 404);
    }

    const conv = await assertConversationMember(
      existing.conversationId,
      currentUser.id
    );

    if (existing.senderId !== currentUser.id) {
      throw new AuthFlowError("You can only edit your own text messages.", 403);
    }

    if (existing.deletedForEveryoneAt) {
      throw new AuthFlowError("Cannot edit a deleted message.", 400);
    }

    if (existing.attachmentUrl || existing.attachmentLabel) {
      throw new AuthFlowError(
        "Only text messages can be edited. Media can be deleted instead.",
        400
      );
    }

    const [updated] = await prisma.$transaction([
      prisma.message.update({
        where: { id: messageId },
        data: {
          body: text,
          editedAt: new Date(),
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
        where: { id: existing.conversationId },
        data: { updatedAt: new Date() },
      }),
    ]);

    const senderPayload = serializeMessage(updated, currentUser.id);
    const senderPreview = await getLatestVisibleMessagePreview(
      existing.conversationId,
      currentUser.id
    );

    emitToUser(currentUser.id, "chat:message-updated", {
      conversationId: existing.conversationId,
      message: senderPayload,
      preview: senderPreview,
    });

    const peerId =
      conv.userAId === currentUser.id ? conv.userBId : conv.userAId;
    if (peerId !== currentUser.id) {
      const peerPreview = await getLatestVisibleMessagePreview(
        existing.conversationId,
        peerId
      );
      emitToUser(peerId, "chat:message-updated", {
        conversationId: existing.conversationId,
        message: serializeMessage(updated, peerId),
        preview: peerPreview,
      });
    }

    return NextResponse.json({
      message: senderPayload,
      preview: senderPreview,
    });
  } catch (err) {
    return handleAuthRouteError(err);
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      throw new AuthFlowError("Authentication required.", 401);
    }

    const { id: messageId } = await params;
    const url = new URL(request.url);
    const scope = url.searchParams.get("scope") === "everyone" ? "everyone" : "me";

    const existing = await prisma.message.findUnique({
      where: { id: messageId },
      select: {
        id: true,
        conversationId: true,
        senderId: true,
        attachmentUrl: true,
        deletedForUserIds: true,
        deletedForEveryoneAt: true,
      },
    });

    if (!existing) {
      throw new AuthFlowError("Message not found.", 404);
    }

    const conv = await assertConversationMember(
      existing.conversationId,
      currentUser.id
    );

    if (scope === "me") {
      if (!existing.deletedForUserIds.includes(currentUser.id)) {
        await prisma.message.update({
          where: { id: messageId },
          data: {
            deletedForUserIds: {
              push: currentUser.id,
            },
          },
        });
      }

      const preview = await getLatestVisibleMessagePreview(
        existing.conversationId,
        currentUser.id
      );

      emitToUser(currentUser.id, "chat:message-deleted-me", {
        conversationId: existing.conversationId,
        messageId,
        preview,
      });

      return NextResponse.json({
        scope: "me",
        messageId,
        preview,
      });
    }

    // Delete for everyone
    if (existing.senderId !== currentUser.id) {
      throw new AuthFlowError(
        "You can only delete your own messages for everyone.",
        403
      );
    }

    await removeUploadedMediaFile(existing.attachmentUrl);

    const wasPinned = conv.pinnedMessageId === messageId;

    const [updated] = await prisma.$transaction([
      prisma.message.update({
        where: { id: messageId },
        data: {
          deletedForEveryoneAt: existing.deletedForEveryoneAt ?? new Date(),
          body: "This message was deleted",
          attachmentLabel: null,
          attachmentType: null,
          attachmentUrl: null,
          attachmentDuration: null,
          reactions: {},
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
      ...(wasPinned
        ? [
            prisma.conversation.update({
              where: { id: existing.conversationId },
              data: { pinnedMessageId: null },
            }),
          ]
        : []),
    ]);

    const senderPayload = serializeMessage(updated, currentUser.id);
    const senderPreview = await getLatestVisibleMessagePreview(
      existing.conversationId,
      currentUser.id
    );

    emitToUser(currentUser.id, "chat:message-updated", {
      conversationId: existing.conversationId,
      message: senderPayload,
      preview: senderPreview,
    });
    if (wasPinned) {
      emitToUser(currentUser.id, "chat:pin-updated", {
        conversationId: existing.conversationId,
        pinnedMessageId: null,
        pinnedText: null,
      });
    }

    const peerId =
      conv.userAId === currentUser.id ? conv.userBId : conv.userAId;
    if (peerId !== currentUser.id) {
      const peerPreview = await getLatestVisibleMessagePreview(
        existing.conversationId,
        peerId
      );
      emitToUser(peerId, "chat:message-updated", {
        conversationId: existing.conversationId,
        message: serializeMessage(updated, peerId),
        preview: peerPreview,
      });
      if (wasPinned) {
        emitToUser(peerId, "chat:pin-updated", {
          conversationId: existing.conversationId,
          pinnedMessageId: null,
          pinnedText: null,
        });
      }
    }

    return NextResponse.json({
      scope: "everyone",
      message: senderPayload,
      preview: senderPreview,
    });
  } catch (err) {
    return handleAuthRouteError(err);
  }
}
