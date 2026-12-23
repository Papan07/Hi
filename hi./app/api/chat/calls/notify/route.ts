import { NextResponse, after } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { handleAuthRouteError } from "@/lib/auth/http";
import { AuthFlowError } from "@/lib/auth/otp";
import { getSessionPayload } from "@/lib/auth/session";
import { assertConversationMember } from "@/lib/chat/server";
import { emitToUser } from "@/lib/chat/realtime";
import { sendPushToUser } from "@/lib/chat/push-server";
import {
  isWithinQuietHours,
  parseNotificationSettings,
} from "@/lib/chat/notifications";

export async function POST(request: Request) {
  try {
    const [session, rawBody] = await Promise.all([
      getSessionPayload(),
      request.json().catch(() => null),
    ]);
    if (!session) {
      throw new AuthFlowError("Authentication required.", 401);
    }

    const body = rawBody as {
      conversationId?: unknown;
      calleeId?: unknown;
      callType?: unknown;
      offer?: unknown;
      caller?: {
        id?: unknown;
        name?: unknown;
        handle?: unknown;
        initials?: unknown;
        avatarUrl?: unknown;
      };
    } | null;

    const conversationId =
      typeof body?.conversationId === "string" ? body.conversationId.trim() : "";
    const calleeId =
      typeof body?.calleeId === "string" ? body.calleeId.trim() : "";
    const callType = body?.callType === "video" ? "video" : "audio";

    if (!conversationId || !calleeId || !body?.offer || !body?.caller) {
      throw new AuthFlowError("Missing call notification details.", 400);
    }

    const conv = await assertConversationMember(conversationId, session.sub);
    if (conv.userAId !== calleeId && conv.userBId !== calleeId) {
      throw new AuthFlowError("Invalid call recipient.", 403);
    }

    const blockRows = await prisma.user.findMany({
      where: { id: { in: [session.sub, calleeId] } },
      select: { id: true, blockedUserIds: true },
    });
    const callerBlock = blockRows.find((r) => r.id === session.sub);
    const calleeBlock = blockRows.find((r) => r.id === calleeId);
    if (
      callerBlock?.blockedUserIds.includes(calleeId) ||
      calleeBlock?.blockedUserIds.includes(session.sub)
    ) {
      throw new AuthFlowError("Cannot call a blocked contact.", 403);
    }

    const callerName =
      typeof body.caller.name === "string" && body.caller.name.trim()
        ? body.caller.name.trim()
        : "Hiee! User";

    await prisma.pendingCall.upsert({
      where: {
        callerId_calleeId: {
          callerId: session.sub,
          calleeId,
        },
      },
      update: {
        conversationId,
        callType,
        offerJson: body.offer as Prisma.InputJsonValue,
        callerJson: body.caller as Prisma.InputJsonValue,
        status: "ringing",
        expiresAt: new Date(Date.now() + 45_000),
      },
      create: {
        conversationId,
        callerId: session.sub,
        calleeId,
        callType,
        offerJson: body.offer as Prisma.InputJsonValue,
        callerJson: body.caller as Prisma.InputJsonValue,
        status: "ringing",
        expiresAt: new Date(Date.now() + 45_000),
      },
    });

    after(async () => {
      const calleeRow = await prisma.user.findUnique({
        where: { id: calleeId },
        select: { notificationSettings: true },
      });
      const notif = parseNotificationSettings(calleeRow?.notificationSettings);
      if (!notif.callNotifications || isWithinQuietHours(notif)) {
        return;
      }

      await sendPushToUser(calleeId, {
        kind: "call",
        title: callerName,
        body:
          callType === "video"
            ? "Incoming video call · Tap to answer"
            : "Incoming voice call · Tap to answer",
        conversationId,
        callType,
        callerId: session.sub,
      });
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleAuthRouteError(err);
  }
}

export async function DELETE(request: Request) {
  try {
    const [session, rawBody] = await Promise.all([
      getSessionPayload(),
      request.json().catch(() => null),
    ]);
    if (!session) {
      return NextResponse.json({ ok: true });
    }

    const body = rawBody as { peerId?: unknown; action?: unknown } | null;
    const peerId = typeof body?.peerId === "string" ? body.peerId.trim() : "";
    const action =
      body?.action === "decline"
        ? "decline"
        : body?.action === "cancel"
          ? "cancel"
          : body?.action === "accept"
            ? "accept"
            : null;

    if (peerId) {
      await prisma.pendingCall.deleteMany({
        where: {
          OR: [
            { callerId: session.sub, calleeId: peerId },
            { callerId: peerId, calleeId: session.sub },
          ],
        },
      });

      if (action === "decline") {
        after(async () => {
          await emitToUser(peerId, "webrtc:reject", {
            fromUserId: session.sub,
            reason: "Call declined",
          });
        });
      } else if (action === "cancel") {
        after(async () => {
          await sendPushToUser(peerId, {
            kind: "call_cancel",
            title: "",
            body: "",
            conversationId: "",
            callerId: session.sub,
          });
        });
      } else if (action === "accept") {
        after(async () => {
          await sendPushToUser(session.sub, {
            kind: "call_cancel",
            title: "",
            body: "",
            conversationId: "",
            callerId: peerId,
          });
        });
      }
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleAuthRouteError(err);
  }
}
