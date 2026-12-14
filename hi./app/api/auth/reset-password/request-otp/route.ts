import { NextResponse } from "next/server";
import { handleAuthRouteError } from "@/lib/auth/http";
import { AuthFlowError, createAndSendOtp } from "@/lib/auth/otp";
import { findUserByIdentifier, maskEmail } from "@/lib/auth/user";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as {
      identifier?: unknown;
      email?: unknown;
    } | null;

    const rawIdentifier =
      typeof body?.identifier === "string"
        ? body.identifier
        : typeof body?.email === "string"
          ? body.email
          : "";
    const identifier = rawIdentifier.trim();

    if (!identifier) {
      throw new AuthFlowError("Please enter your username or email.", 400);
    }

    const user = await findUserByIdentifier(identifier);

    if (!user) {
      throw new AuthFlowError(
        "No account found with this username or email. Please sign up first.",
        404
      );
    }

    // Always send reset OTP to the user's registered email.
    await createAndSendOtp({
      email: user.email,
      purpose: "RESET_PASSWORD",
      name: user.name,
    });

    const emailHint = maskEmail(user.email);

    return NextResponse.json({
      ok: true,
      emailHint,
      message: `Password reset OTP sent to ${emailHint}.`,
    });
  } catch (err) {
    return handleAuthRouteError(err);
  }
}
