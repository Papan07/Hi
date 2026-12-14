import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { handleAuthRouteError } from "@/lib/auth/http";
import { AuthFlowError, verifyOtpRecord } from "@/lib/auth/otp";
import { hashPassword, validatePassword } from "@/lib/auth/password";
import { findUserByIdentifier } from "@/lib/auth/user";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as {
      identifier?: unknown;
      email?: unknown;
      otp?: unknown;
      newPassword?: unknown;
    } | null;

    const rawIdentifier =
      typeof body?.identifier === "string"
        ? body.identifier
        : typeof body?.email === "string"
          ? body.email
          : "";
    const identifier = rawIdentifier.trim();
    const otp = typeof body?.otp === "string" ? body.otp : "";
    const newPassword =
      typeof body?.newPassword === "string" ? body.newPassword : "";

    if (!identifier) {
      throw new AuthFlowError("Please enter your username or email.", 400);
    }

    const passwordError = validatePassword(newPassword);
    if (passwordError) {
      throw new AuthFlowError(passwordError, 400);
    }

    const user = await findUserByIdentifier(identifier);

    if (!user) {
      throw new AuthFlowError("Invalid OTP or account.", 400);
    }

    await verifyOtpRecord({
      email: user.email,
      purpose: "RESET_PASSWORD",
      otp,
    });

    const passwordHash = await hashPassword(newPassword);
    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        emailVerifiedAt: new Date(),
      },
    });

    return NextResponse.json({
      ok: true,
      message: "Password updated. You can now log in with your new password.",
    });
  } catch (err) {
    return handleAuthRouteError(err);
  }
}
