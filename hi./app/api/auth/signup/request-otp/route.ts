import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { handleAuthRouteError } from "@/lib/auth/http";
import {
  AuthFlowError,
  createAndSendOtp,
  isValidEmail,
  isValidPhoneNumber,
  isValidUsername,
  normalizeEmail,
  normalizePhoneNumber,
  normalizeUsername,
} from "@/lib/auth/otp";
import { hashPassword, validatePassword } from "@/lib/auth/password";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as {
      name?: unknown;
      username?: unknown;
      email?: unknown;
      number?: unknown;
      password?: unknown;
    } | null;

    const name = typeof body?.name === "string" ? body.name.trim() : "";
    const username =
      typeof body?.username === "string"
        ? normalizeUsername(body.username)
        : "";
    const email =
      typeof body?.email === "string" ? normalizeEmail(body.email) : "";
    const number =
      typeof body?.number === "string" ? normalizePhoneNumber(body.number) : "";
    const password = typeof body?.password === "string" ? body.password : "";

    if (name.length < 2) {
      throw new AuthFlowError(
        "Please enter your name (at least 2 characters).",
        400
      );
    }

    if (!isValidUsername(username)) {
      throw new AuthFlowError(
        "Username must be 3–24 characters using letters, numbers, dots, hyphens, or underscores.",
        400
      );
    }

    if (!isValidEmail(email)) {
      throw new AuthFlowError("Please enter a valid email address.", 400);
    }

    if (!isValidPhoneNumber(number)) {
      throw new AuthFlowError("Please enter a valid phone number.", 400);
    }

    const passwordError = validatePassword(password);
    if (passwordError) {
      throw new AuthFlowError(passwordError, 400);
    }

    const existingUser = await prisma.user.findFirst({
      where: {
        OR: [{ email }, { username }],
      },
      select: { email: true, username: true },
    });

    if (existingUser?.email === email) {
      throw new AuthFlowError(
        "An account with this email already exists. Please log in instead.",
        409
      );
    }

    if (existingUser?.username === username) {
      throw new AuthFlowError(
        "This username is already taken. Please choose another one.",
        409
      );
    }

    const passwordHash = await hashPassword(password);

    await createAndSendOtp({
      email,
      purpose: "SIGNUP",
      name,
      username,
      phoneNumber: number,
      passwordHash,
    });

    return NextResponse.json({
      ok: true,
      message: "Verification OTP sent to your email.",
    });
  } catch (err) {
    return handleAuthRouteError(err);
  }
}
