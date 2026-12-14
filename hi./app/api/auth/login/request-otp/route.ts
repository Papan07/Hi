import { NextResponse } from "next/server";
import { handleAuthRouteError } from "@/lib/auth/http";
import { AuthFlowError, createAndSendOtp } from "@/lib/auth/otp";
import { verifyPassword } from "@/lib/auth/password";
import { findUserByIdentifier, maskEmail } from "@/lib/auth/user";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as {
      identifier?: unknown;
      email?: unknown;
      password?: unknown;
    } | null;

    const rawIdentifier =
      typeof body?.identifier === "string"
        ? body.identifier
        : typeof body?.email === "string"
          ? body.email
          : "";
    const identifier = rawIdentifier.trim();
    const password = typeof body?.password === "string" ? body.password : "";

    if (!identifier) {
      throw new AuthFlowError("Please enter your username or email.", 400);
    }

    if (!password) {
      throw new AuthFlowError("Please enter your password.", 400);
    }

    const user = await findUserByIdentifier(identifier);

    if (!user) {
      throw new AuthFlowError("Invalid username/email or password.", 401);
    }

    if (!user.passwordHash) {
      throw new AuthFlowError(
        "Your account does not have a password yet. Use Forgot Password to set one.",
        400
      );
    }

    const passwordValid = await verifyPassword(password, user.passwordHash);
    if (!passwordValid) {
      throw new AuthFlowError("Invalid username/email or password.", 401);
    }

    // Password is verified — always send the OTP to the user's registered email.
    await createAndSendOtp({
      email: user.email,
      purpose: "LOGIN",
      name: user.name,
    });

    const emailHint = maskEmail(user.email);

    return NextResponse.json({
      ok: true,
      emailHint,
      message: `Password verified. Login OTP sent to ${emailHint}.`,
    });
  } catch (err) {
    return handleAuthRouteError(err);
  }
}
