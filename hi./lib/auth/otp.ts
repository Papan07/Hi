import crypto from "node:crypto";
import type { OtpPurpose } from "@/generated/prisma/enums";
import { prisma } from "@/lib/prisma";
import { sendOtpEmail } from "@/lib/mailer";
import { getAuthSecret } from "@/lib/auth/secret";

const OTP_TTL_MS = 10 * 60 * 1000;
const RESEND_COOLDOWN_MS = 30 * 1000;
const MAX_OTP_ATTEMPTS = 5;

export class AuthFlowError extends Error {
  readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function normalizeUsername(username: string): string {
  return username.trim().replace(/^@+/, "").toLowerCase();
}

export function isValidUsername(username: string): boolean {
  return /^[a-z0-9_.-]{3,24}$/.test(username) && /[a-z0-9]/.test(username);
}

export function normalizePhoneNumber(phone: string): string {
  return phone.trim().replace(/\s+/g, " ");
}

export function isValidPhoneNumber(phone: string): boolean {
  const digits = phone.replace(/\D/g, "");
  return /^[+\d()\s-]+$/.test(phone) && digits.length >= 7 && digits.length <= 15;
}

function generateOtpCode(): string {
  return crypto.randomInt(100000, 1000000).toString();
}

function hashOtp(email: string, purpose: OtpPurpose, otp: string): string {
  return crypto
    .createHmac("sha256", getAuthSecret())
    .update(`${purpose}:${email}:${otp}`)
    .digest("hex");
}

function verifyOtpHash(
  email: string,
  purpose: OtpPurpose,
  otp: string,
  expectedHash: string
): boolean {
  const candidate = Buffer.from(hashOtp(email, purpose, otp), "hex");
  const expected = Buffer.from(expectedHash, "hex");
  if (candidate.length !== expected.length) {
    return false;
  }
  return crypto.timingSafeEqual(candidate, expected);
}

interface CreateOtpParams {
  email: string;
  purpose: OtpPurpose;
  name?: string;
  username?: string;
  phoneNumber?: string;
  passwordHash?: string;
}

/**
 * Creates a hashed 6-digit OTP in Postgres and dispatches it via Nodemailer.
 */
export async function createAndSendOtp({
  email,
  purpose,
  name,
  username,
  phoneNumber,
  passwordHash,
}: CreateOtpParams) {
  const now = new Date();
  const latest = await prisma.otpCode.findFirst({
    where: { email, purpose, consumedAt: null },
    orderBy: { createdAt: "desc" },
  });

  if (latest) {
    const elapsedMs = now.getTime() - latest.createdAt.getTime();
    if (elapsedMs < RESEND_COOLDOWN_MS) {
      const waitSeconds = Math.ceil((RESEND_COOLDOWN_MS - elapsedMs) / 1000);
      throw new AuthFlowError(
        `Please wait ${waitSeconds}s before requesting a new OTP.`,
        429
      );
    }
  }

  // Invalidate any older unconsumed codes for this email and purpose.
  await prisma.otpCode.updateMany({
    where: { email, purpose, consumedAt: null },
    data: { consumedAt: now },
  });

  const otp = generateOtpCode();
  const record = await prisma.otpCode.create({
    data: {
      email,
      purpose,
      codeHash: hashOtp(email, purpose, otp),
      name: name ?? null,
      username: username ?? null,
      phoneNumber: phoneNumber ?? null,
      passwordHash: passwordHash ?? null,
      expiresAt: new Date(now.getTime() + OTP_TTL_MS),
    },
  });

  try {
    await sendOtpEmail({ to: email, otp, purpose, name });
  } catch (err) {
    // Clean up the pending code if SMTP delivery failed so resend cooldown is not triggered.
    await prisma.otpCode.delete({ where: { id: record.id } }).catch(() => {});
    const message =
      err instanceof Error ? err.message : "Failed to send verification email.";
    throw new AuthFlowError(message, 500);
  }
}

interface VerifyOtpParams {
  email: string;
  purpose: OtpPurpose;
  otp: string;
}

/**
 * Verifies a 6-digit OTP against the latest active OtpCode record and consumes it.
 */
export async function verifyOtpRecord({ email, purpose, otp }: VerifyOtpParams) {
  const cleanOtp = otp.trim();
  if (!/^\d{6}$/.test(cleanOtp)) {
    throw new AuthFlowError("Please enter a valid 6-digit OTP.", 400);
  }

  const record = await prisma.otpCode.findFirst({
    where: { email, purpose, consumedAt: null },
    orderBy: { createdAt: "desc" },
  });

  if (!record) {
    throw new AuthFlowError(
      "No active OTP found. Please request a new code.",
      400
    );
  }

  const now = new Date();
  if (record.expiresAt <= now) {
    await prisma.otpCode.update({
      where: { id: record.id },
      data: { consumedAt: now },
    });
    throw new AuthFlowError("OTP has expired. Please request a new code.", 400);
  }

  if (record.attempts >= MAX_OTP_ATTEMPTS) {
    await prisma.otpCode.update({
      where: { id: record.id },
      data: { consumedAt: now },
    });
    throw new AuthFlowError(
      "Too many invalid attempts. Please request a new OTP.",
      429
    );
  }

  if (!verifyOtpHash(email, purpose, cleanOtp, record.codeHash)) {
    const nextAttempts = record.attempts + 1;
    await prisma.otpCode.update({
      where: { id: record.id },
      data: {
        attempts: nextAttempts,
        ...(nextAttempts >= MAX_OTP_ATTEMPTS ? { consumedAt: now } : {}),
      },
    });
    const remaining = MAX_OTP_ATTEMPTS - nextAttempts;
    throw new AuthFlowError(
      remaining > 0
        ? `Invalid OTP. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`
        : "Too many invalid attempts. Please request a new OTP.",
      400
    );
  }

  await prisma.otpCode.update({
    where: { id: record.id },
    data: { consumedAt: now },
  });

  return record;
}
