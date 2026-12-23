import { NextResponse } from "next/server";
import { handleAuthRouteError } from "@/lib/auth/http";
import { AuthFlowError } from "@/lib/auth/otp";
import { getCurrentUser } from "@/lib/auth/session";
import { HIEE_SUPPORT_EMAIL, sendSupportEmail } from "@/lib/mailer";

const ALLOWED_CATEGORIES = new Set([
  "Bug report",
  "Account & Login",
  "Calls & Audio",
  "Notifications",
  "Safety & Abuse",
  "Other",
]);

export async function POST(request: Request) {
  try {
    const [currentUser, rawBody] = await Promise.all([
      getCurrentUser(),
      request.json().catch(() => null),
    ]);
    if (!currentUser) {
      throw new AuthFlowError("Authentication required.", 401);
    }

    const body = rawBody as {
      category?: unknown;
      subject?: unknown;
      message?: unknown;
      diagnostics?: unknown;
    } | null;

    const rawCategory =
      typeof body?.category === "string" ? body.category.trim() : "Other";
    const category = ALLOWED_CATEGORIES.has(rawCategory) ? rawCategory : "Other";

    const subject =
      typeof body?.subject === "string" ? body.subject.trim() : "";
    const message =
      typeof body?.message === "string" ? body.message.trim() : "";
    const diagnostics =
      typeof body?.diagnostics === "string" && body.diagnostics.trim()
        ? body.diagnostics.trim().slice(0, 600)
        : null;

    if (subject.length < 3 || subject.length > 120) {
      throw new AuthFlowError(
        "Please enter a subject (3–120 characters).",
        400
      );
    }
    if (message.length < 10 || message.length > 2000) {
      throw new AuthFlowError(
        "Please describe your issue (10–2000 characters).",
        400
      );
    }

    await sendSupportEmail({
      fromUser: {
        id: currentUser.id,
        name: currentUser.name,
        email: currentUser.email,
        username: currentUser.username,
      },
      category,
      subject,
      message,
      diagnostics,
    });

    return NextResponse.json({
      ok: true,
      sentTo: HIEE_SUPPORT_EMAIL,
    });
  } catch (err) {
    return handleAuthRouteError(err);
  }
}
