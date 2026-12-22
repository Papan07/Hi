import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { handleAuthRouteError } from "@/lib/auth/http";
import { AuthFlowError } from "@/lib/auth/otp";
import { getCurrentUser } from "@/lib/auth/session";
import {
  findUserByIdentifier,
  findUserByPhoneNumber,
} from "@/lib/auth/user";
import {
  listUserConversations,
  orderedUserPair,
} from "@/lib/chat/server";

export async function GET() {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      throw new AuthFlowError("Authentication required.", 401);
    }

    const threads = await listUserConversations(currentUser.id);
    return NextResponse.json({ threads });
  } catch (err) {
    return handleAuthRouteError(err);
  }
}

export async function POST(request: Request) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      throw new AuthFlowError("Authentication required.", 401);
    }

    const body = (await request.json().catch(() => null)) as {
      recipientId?: unknown;
      identifier?: unknown;
      phoneNumber?: unknown;
    } | null;

    let targetUserId =
      typeof body?.recipientId === "string" ? body.recipientId.trim() : "";

    if (!targetUserId) {
      const identifier =
        typeof body?.identifier === "string" ? body.identifier.trim() : "";
      const phoneNumber =
        typeof body?.phoneNumber === "string" ? body.phoneNumber.trim() : "";

      if (!identifier && !phoneNumber) {
        throw new AuthFlowError(
          "Please select a user or enter a username, email, or phone number.",
          400
        );
      }

      let targetUser: { id: string } | null = identifier
        ? await findUserByIdentifier(identifier)
        : null;

      if (!targetUser && phoneNumber) {
        targetUser = await findUserByPhoneNumber(phoneNumber);
      }

      if (!targetUser && identifier && /\d{7,}/.test(identifier.replace(/\D/g, ""))) {
        targetUser = await findUserByPhoneNumber(identifier);
      }

      if (!targetUser) {
        throw new AuthFlowError(
          "No registered user found with that username or phone number.",
          404
        );
      }
      targetUserId = targetUser.id;
    } else {
      const exists = await prisma.user.findUnique({
        where: { id: targetUserId },
        select: { id: true },
      });
      if (!exists) {
        throw new AuthFlowError("User not found.", 404);
      }
    }

    const [userAId, userBId] = orderedUserPair(currentUser.id, targetUserId);

    const existing = await prisma.conversation.findUnique({
      where: { userAId_userBId: { userAId, userBId } },
      select: { id: true, hiddenForUserIds: true },
    });

    if (existing && existing.hiddenForUserIds.includes(currentUser.id)) {
      await prisma.conversation.update({
        where: { id: existing.id },
        data: {
          hiddenForUserIds: {
            set: existing.hiddenForUserIds.filter(
              (id) => id !== currentUser.id
            ),
          },
        },
      });
    }

    const conversation =
      existing ??
      (await prisma.conversation.create({
        data: { userAId, userBId },
        select: { id: true },
      }));

    const threads = await listUserConversations(currentUser.id);
    return NextResponse.json(
      { threadId: conversation.id, threads },
      { status: existing ? 200 : 201 }
    );
  } catch (err) {
    return handleAuthRouteError(err);
  }
}
