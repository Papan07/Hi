import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { handleAuthRouteError } from "@/lib/auth/http";
import { AuthFlowError, verifyOtpRecord } from "@/lib/auth/otp";
import { setSessionCookie } from "@/lib/auth/session";
import { findUserByIdentifier, USER_PUBLIC_SELECT } from "@/lib/auth/user";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as {
      identifier?: unknown;
      email?: unknown;
      otp?: unknown;
      rememberMe?: unknown;
    } | null;

    const rawIdentifier =
      typeof body?.identifier === "string"
        ? body.identifier
        : typeof body?.email === "string"
          ? body.email
          : "";
    const identifier = rawIdentifier.trim();
    const otp = typeof body?.otp === "string" ? body.otp : "";
    const rememberMe =
      body?.rememberMe === undefined ? true : Boolean(body.rememberMe);

    if (!identifier) {
      throw new AuthFlowError("Please enter your username or email.", 400);
    }

    const user = await findUserByIdentifier(identifier);

    if (!user) {
      throw new AuthFlowError("Invalid username/email or password.", 401);
    }

    // OTP is always tied to the user's registered email address.
    await verifyOtpRecord({
      email: user.email,
      purpose: "LOGIN",
      otp,
    });

    const verifiedUser = user.emailVerifiedAt
      ? {
          id: user.id,
          username: user.username,
          email: user.email,
          name: user.name,
          phoneNumber: user.phoneNumber,
          emailVerifiedAt: user.emailVerifiedAt,
        }
      : await prisma.user.update({
          where: { id: user.id },
          data: { emailVerifiedAt: new Date() },
          select: USER_PUBLIC_SELECT,
        });

    await setSessionCookie(verifiedUser.id, verifiedUser.email, rememberMe);

    return NextResponse.json({ ok: true, user: verifiedUser });
  } catch (err) {
    return handleAuthRouteError(err);
  }
}
