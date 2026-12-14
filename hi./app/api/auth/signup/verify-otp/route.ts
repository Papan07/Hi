import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { handleAuthRouteError } from "@/lib/auth/http";
import {
  AuthFlowError,
  isValidEmail,
  normalizeEmail,
  verifyOtpRecord,
} from "@/lib/auth/otp";
import { setSessionCookie } from "@/lib/auth/session";
import { USER_PUBLIC_SELECT } from "@/lib/auth/user";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as {
      email?: unknown;
      otp?: unknown;
    } | null;

    const email =
      typeof body?.email === "string" ? normalizeEmail(body.email) : "";
    const otp = typeof body?.otp === "string" ? body.otp : "";

    if (!isValidEmail(email)) {
      throw new AuthFlowError("Please enter a valid email address.", 400);
    }

    const otpRecord = await verifyOtpRecord({
      email,
      purpose: "SIGNUP",
      otp,
    });

    if (
      !otpRecord.name ||
      !otpRecord.username ||
      !otpRecord.phoneNumber ||
      !otpRecord.passwordHash
    ) {
      throw new AuthFlowError(
        "Signup details are missing. Please request a new OTP.",
        400
      );
    }

    const existingUser = await prisma.user.findFirst({
      where: {
        OR: [{ email }, { username: otpRecord.username }],
      },
      select: { email: true, username: true },
    });

    if (existingUser?.email === email) {
      throw new AuthFlowError(
        "An account with this email already exists. Please log in instead.",
        409
      );
    }

    if (existingUser?.username === otpRecord.username) {
      throw new AuthFlowError(
        "This username was just taken. Please sign up again with another username.",
        409
      );
    }

    const user = await prisma.user.create({
      data: {
        email,
        username: otpRecord.username,
        name: otpRecord.name,
        phoneNumber: otpRecord.phoneNumber,
        passwordHash: otpRecord.passwordHash,
        emailVerifiedAt: new Date(),
      },
      select: USER_PUBLIC_SELECT,
    });

    await setSessionCookie(user.id, user.email, false);

    return NextResponse.json({ ok: true, user }, { status: 201 });
  } catch (err) {
    return handleAuthRouteError(err);
  }
}
