import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { handleAuthRouteError } from "@/lib/auth/http";
import {
  AuthFlowError,
  isValidPhoneNumber,
  isValidUsername,
  normalizePhoneNumber,
  normalizeUsername,
} from "@/lib/auth/otp";
import { getCurrentUser } from "@/lib/auth/session";
import { USER_PUBLIC_SELECT } from "@/lib/auth/user";

export async function PATCH(request: Request) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      throw new AuthFlowError("Authentication required.", 401);
    }

    const body = (await request.json().catch(() => null)) as {
      name?: unknown;
      username?: unknown;
      number?: unknown;
    } | null;

    const name =
      typeof body?.name === "string" ? body.name.trim() : currentUser.name;
    const rawUsername =
      typeof body?.username === "string"
        ? normalizeUsername(body.username)
        : currentUser.username;
    const number =
      typeof body?.number === "string"
        ? normalizePhoneNumber(body.number)
        : currentUser.phoneNumber;

    if (name.length < 2) {
      throw new AuthFlowError(
        "Name must be at least 2 characters long.",
        400
      );
    }

    if (rawUsername && !isValidUsername(rawUsername)) {
      throw new AuthFlowError(
        "Username must be 3–24 characters using letters, numbers, dots, hyphens, or underscores.",
        400
      );
    }

    if (!isValidPhoneNumber(number)) {
      throw new AuthFlowError("Please enter a valid phone number.", 400);
    }

    if (rawUsername && rawUsername !== currentUser.username) {
      const taken = await prisma.user.findUnique({
        where: { username: rawUsername },
        select: { id: true },
      });
      if (taken && taken.id !== currentUser.id) {
        throw new AuthFlowError("This username is already taken.", 409);
      }
    }

    const updated = await prisma.user.update({
      where: { id: currentUser.id },
      data: {
        name,
        username: rawUsername ?? currentUser.username,
        phoneNumber: number,
      },
      select: USER_PUBLIC_SELECT,
    });

    return NextResponse.json({ ok: true, user: updated });
  } catch (err) {
    return handleAuthRouteError(err);
  }
}
