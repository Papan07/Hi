import nodemailer from "nodemailer";
import type { OtpPurpose } from "@/generated/prisma/enums";

const PLACEHOLDER_VALUES = new Set([
  "your-email@gmail.com",
  "your-app-password",
]);

function getSmtpConfig() {
  const host = process.env.SMTP_HOST?.trim();
  const port = Number(process.env.SMTP_PORT || "587");
  const secure = process.env.SMTP_SECURE === "true" || port === 465;
  const user = process.env.SMTP_USER?.trim();
  const rawPass = process.env.SMTP_PASS?.trim();
  const pass =
    host === "smtp.gmail.com" && rawPass
      ? rawPass.replace(/\s+/g, "")
      : rawPass;
  const rawFrom = process.env.SMTP_FROM?.trim();
  const from =
    rawFrom && rawFrom.includes("@")
      ? rawFrom
      : user
        ? rawFrom
          ? `${rawFrom} <${user}>`
          : user
        : undefined;

  if (
    !host ||
    !user ||
    !pass ||
    !from ||
    Number.isNaN(port) ||
    PLACEHOLDER_VALUES.has(user) ||
    PLACEHOLDER_VALUES.has(pass)
  ) {
    throw new Error(
      "Nodemailer SMTP is not configured. Set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, and SMTP_FROM in .env."
    );
  }

  return { host, port, secure, user, pass, from };
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

interface SendOtpEmailParams {
  to: string;
  otp: string;
  purpose: OtpPurpose;
  name?: string | null;
}

/**
 * Sends a 6-digit verification OTP email using Nodemailer.
 */
export async function sendOtpEmail({
  to,
  otp,
  purpose,
  name,
}: SendOtpEmailParams) {
  const config = getSmtpConfig();

  const transporter = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: {
      user: config.user,
      pass: config.pass,
    },
  });

  const actionMap: Record<OtpPurpose, { action: string; subjectPrefix: string }> =
    {
      SIGNUP: {
        action: "complete your sign up",
        subjectPrefix: "Your signup verification code",
      },
      LOGIN: {
        action: "log in to your account",
        subjectPrefix: "Your login verification code",
      },
      RESET_PASSWORD: {
        action: "reset your password",
        subjectPrefix: "Your password reset code",
      },
    };

  const { action: actionLabel, subjectPrefix } = actionMap[purpose];
  const subject = `${subjectPrefix}: ${otp}`;
  const greeting = name ? `Hi ${escapeHtml(name)},` : "Hi,";
  const textGreeting = name ? `Hi ${name},` : "Hi,";

  await transporter.sendMail({
    from: config.from,
    to,
    subject,
    text: `${textGreeting}\n\nUse this 6-digit code to ${actionLabel}:\n\n${otp}\n\nThis code expires in 10 minutes. If you did not request this, you can safely ignore this email.`,
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; color: #111827;">
        <p style="font-size: 15px; line-height: 1.5; margin: 0 0 12px;">${greeting}</p>
        <p style="font-size: 15px; line-height: 1.5; margin: 0 0 20px;">Use the verification code below to ${actionLabel}:</p>
        <div style="background: #f4f4f5; border: 1px solid #e4e4e7; border-radius: 10px; padding: 18px; text-align: center; margin: 0 0 20px;">
          <span style="font-size: 30px; font-weight: 700; letter-spacing: 8px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; color: #09090b;">${otp}</span>
        </div>
        <p style="font-size: 13px; line-height: 1.5; color: #52525b; margin: 0;">
          This code expires in 10 minutes. If you didn&apos;t request this email, you can ignore it.
        </p>
      </div>
    `,
  });
}
