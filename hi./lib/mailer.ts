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

export const HIEE_SUPPORT_EMAIL = "hieechatofficial@gmail.com";

interface SendSupportEmailParams {
  fromUser: {
    id: string;
    name: string;
    email: string;
    username?: string | null;
  };
  category: string;
  subject: string;
  message: string;
  diagnostics?: string | null;
}

/**
 * Sends a user support request / problem report to the official Hiee! support inbox.
 */
export async function sendSupportEmail({
  fromUser,
  category,
  subject,
  message,
  diagnostics,
}: SendSupportEmailParams) {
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

  const safeSubject = `[Hiee! Support · ${category}] ${subject}`;
  const diagnosticsBlock = diagnostics ? `\n\nDiagnostics:\n${diagnostics}` : "";

  await transporter.sendMail({
    from: config.from,
    to: HIEE_SUPPORT_EMAIL,
    replyTo: `${fromUser.name} <${fromUser.email}>`,
    subject: safeSubject,
    text: `New Hiee! Support Request\n\nFrom: ${fromUser.name} (${fromUser.email})\nUsername: ${fromUser.username ? `@${fromUser.username}` : "—"}\nUser ID: ${fromUser.id}\nCategory: ${category}\nSubject: ${subject}\n\nMessage:\n${message}${diagnosticsBlock}`,
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #111827;">
        <h2 style="margin: 0 0 12px; font-size: 18px;">New Hiee! Support Request</h2>
        <div style="background: #f4f4f5; border: 1px solid #e4e4e7; border-radius: 10px; padding: 14px; font-size: 13px; line-height: 1.6; margin-bottom: 16px;">
          <div><strong>From:</strong> ${escapeHtml(fromUser.name)} (${escapeHtml(fromUser.email)})</div>
          <div><strong>Username:</strong> ${fromUser.username ? `@${escapeHtml(fromUser.username)}` : "—"}</div>
          <div><strong>User ID:</strong> <code>${escapeHtml(fromUser.id)}</code></div>
          <div><strong>Category:</strong> ${escapeHtml(category)}</div>
          <div><strong>Subject:</strong> ${escapeHtml(subject)}</div>
        </div>
        <div style="font-size: 14px; line-height: 1.6; white-space: pre-wrap; margin-bottom: 16px;">${escapeHtml(message)}</div>
        ${
          diagnostics
            ? `<div style="background: #fafafa; border: 1px solid #e4e4e7; border-radius: 8px; padding: 12px; font-size: 12px; color: #52525b; white-space: pre-wrap;"><strong>Diagnostics:</strong>\n${escapeHtml(diagnostics)}</div>`
            : ""
        }
      </div>
    `,
  });
}
