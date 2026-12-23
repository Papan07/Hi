import { NextResponse, after } from "next/server";
import { handleAuthRouteError } from "@/lib/auth/http";
import { AuthFlowError } from "@/lib/auth/otp";
import { getCurrentUser } from "@/lib/auth/session";
import { emitToUser } from "@/lib/chat/realtime";
import { sendSupportEmail } from "@/lib/mailer";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  try {
    const [currentUser, rawBody] = await Promise.all([
      getCurrentUser(),
      request.json().catch(() => null),
    ]);
    if (!currentUser) {
      throw new AuthFlowError("Authentication required.", 401);
    }

    const body = rawBody as {
      targetUserId?: unknown;
      conversationId?: unknown;
      reason?: unknown;
      details?: unknown;
      blockAndClear?: unknown;
    } | null;

    const targetUserId =
      typeof body?.targetUserId === "string" ? body.targetUserId.trim() : "";
    const conversationId =
      typeof body?.conversationId === "string"
        ? body.conversationId.trim()
        : null;
    const reason =
      typeof body?.reason === "string" ? body.reason.trim().slice(0, 120) : "";
    const details =
      typeof body?.details === "string" && body.details.trim()
        ? body.details.trim().slice(0, 1000)
        : null;
    const blockAndClear = body?.blockAndClear !== false;

    if (!targetUserId || targetUserId === currentUser.id) {
      throw new AuthFlowError("Invalid reported user.", 400);
    }
    if (!reason) {
      throw new AuthFlowError("Please choose a report reason.", 400);
    }

    const [meRow, targetUser] = await Promise.all([
      prisma.user.findUnique({
        where: { id: currentUser.id },
        select: { blockedUserIds: true },
      }),
      prisma.user.findUnique({
        where: { id: targetUserId },
        select: { id: true, name: true, email: true, username: true },
      }),
    ]);

    if (!targetUser) {
      throw new AuthFlowError("Reported user not found.", 404);
    }

    const report = await prisma.userReport.create({
      data: {
        reporterId: currentUser.id,
        reportedUserId: targetUserId,
        conversationId,
        reason,
        details,
        blockApplied: blockAndClear,
      },
      select: { id: true, createdAt: true },
    });

    if (blockAndClear) {
      const nextBlocked = Array.from(
        new Set([...(meRow?.blockedUserIds ?? []), targetUserId])
      );
      await prisma.user.update({
        where: { id: currentUser.id },
        data: { blockedUserIds: nextBlocked },
      });

      if (conversationId) {
        await prisma.message.updateMany({
          where: {
            conversationId,
            NOT: { deletedForUserIds: { has: currentUser.id } },
          },
          data: {
            deletedForUserIds: { push: currentUser.id },
          },
        });
      }
    }

    after(async () => {
      const tasks: Promise<unknown>[] = [];
      if (blockAndClear) {
        tasks.push(
          emitToUser(currentUser.id, "chat:block-updated", {
            targetUserId,
            blocked: true,
          }),
          emitToUser(targetUserId, "chat:block-updated", {
            byUserId: currentUser.id,
            blocked: true,
          })
        );
        if (conversationId) {
          tasks.push(
            emitToUser(currentUser.id, "chat:thread-deleted", {
              conversationId,
              isSelfChat: false,
              mode: "clear",
            })
          );
        }
      }

      tasks.push(
        sendSupportEmail({
          fromUser: {
            id: currentUser.id,
            name: currentUser.name,
            email: currentUser.email,
            username: currentUser.username,
          },
          category: "Safety & Abuse",
          subject: `User Report (${report.id}): ${reason}`,
          message: `Reported User: ${targetUser.name} (${targetUser.username ? `@${targetUser.username}` : targetUser.email}, ID: ${targetUser.id})\nReason: ${reason}\nBlocked & Cleared Chat: ${blockAndClear ? "Yes" : "No"}${details ? `\n\nAdditional Details:\n${details}` : ""}`,
          diagnostics: conversationId ? `Conversation ID: ${conversationId}` : null,
        }).catch(() => {})
      );

      await Promise.all(tasks);
    });

    return NextResponse.json({
      ok: true,
      reportId: report.id,
      blocked: blockAndClear,
    });
  } catch (err) {
    return handleAuthRouteError(err);
  }
}
