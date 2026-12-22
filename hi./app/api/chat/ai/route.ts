import { NextResponse } from "next/server";
import { handleAuthRouteError } from "@/lib/auth/http";
import { AuthFlowError } from "@/lib/auth/otp";
import { getCurrentUser } from "@/lib/auth/session";

interface AiHistoryMessage {
  role: "user" | "assistant";
  text: string;
}

const HYDROGEN_INTERACTIONS_URL =
  "https://generativelanguage.googleapis.com/v1beta/interactions";
const HYDROGEN_MODEL = "gemini-4-hydrogen";

const HIEE_SYSTEM_PROMPT = `You are Hiee, the fast, friendly AI assistant built into the Hiee! messaging app (created by Papan Namasudra).

Identity & Creator:
- Your name is Hiee.
- You and the Hiee! app were created and built by Papan Namasudra.
- If anyone asks who made you, who created you, who built you, who developed you, or who owns Hiee!, always answer clearly that Papan Namasudra made you.

About the Hiee! App:
- Messaging: Real-time 1-on-1 chats, Saved Messages (personal notes), typing indicators, online/offline presence, replies, emoji reactions, message editing, pinning, bookmarking, and delete for me / delete for everyone.
- Read Ticks: Single tick (✓) when sent offline, double tick (✓✓) when delivered online, and blue double tick (✓✓) when seen.
- Media & Documents: Photos, videos, voice messages, and WhatsApp-style document cards with file type badge, size, download progress, and an in-app viewer for PDF/text files.
- Calls: Live WebRTC audio and video calls from any chat header or the Calls tab — shows "Calling..." when offline and "Ringing..." when online.
- Status & People: Status/Updates tab for status notes and updates, plus a People tab and "+" button to find users and save contacts.
- Customization & Settings: 9 themes (Sage Mist, Forest, Blush, Sunset, Ocean, Midnight, Midnight Slate, Forest Dusk, Warm Plum Dusk), custom accent colors, bubble styles, text sizes, privacy toggles, auto-download controls, and JSON chat backup export.

Response Style:
- Respond concisely, clearly, and warmly.`;

function isSimpleCreatorQuestion(msg: string): boolean {
  const lower = msg.trim().toLowerCase();
  if (msg.length > 90) return false;
  return /^(who\s+(made|created|built|developed|coded|designed|owns|invented)\s+(you|u|this|hiee!?|the\s+(app|bot|chatbot))|who('?s|\s+is)\s+(your|the)\s+(creator|maker|developer|author|owner|founder)|your\s+(creator|maker|developer|owner))\b[\s?!.]*$/i.test(
    lower
  );
}

interface GeminiInteractionStep {
  type?: string;
  content?: Array<{ type?: string; text?: string }>;
}

interface GeminiInteractionOutput {
  type?: string;
  text?: string;
}

interface GeminiInteractionResponse {
  id?: string;
  model?: string;
  steps?: GeminiInteractionStep[];
  outputs?: GeminiInteractionOutput[];
  error?: {
    message?: string;
    code?: string;
  };
}

function extractInteractionText(
  data: GeminiInteractionResponse | null
): string | null {
  if (!data) return null;

  const stepTexts = (data.steps ?? [])
    .filter((step) => step.type === "model_output" || !step.type)
    .flatMap((step) => step.content ?? [])
    .filter((part) => part.type === "text" || typeof part.text === "string")
    .map((part) => part.text ?? "")
    .join("")
    .trim();

  if (stepTexts) return stepTexts;

  const outputTexts = (data.outputs ?? [])
    .filter((out) => out.type === "text" || typeof out.text === "string")
    .map((out) => out.text ?? "")
    .join("")
    .trim();

  return outputTexts || null;
}

function buildConversationInput(
  message: string,
  history: AiHistoryMessage[]
): string {
  if (history.length === 0) return message;
  const recent = history
    .slice(-6)
    .map(
      (item) =>
        `${item.role === "assistant" ? "Assistant" : "User"}: ${item.text}`
    )
    .join("\n");
  return `Conversation history:\n${recent}\n\nUser: ${message}`;
}

async function postHydrogenInteraction(
  apiKey: string,
  payload: Record<string, unknown>
): Promise<Response | null> {
  return fetch(HYDROGEN_INTERACTIONS_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey,
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(15000),
  }).catch(() => null);
}

async function callHydrogenAi(
  message: string,
  history: AiHistoryMessage[],
  previousInteractionId?: string | null
): Promise<{
  reply?: string;
  interactionId?: string | null;
  model?: string;
  error?: string;
  status?: number;
}> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return { error: "GEMINI_API_KEY is not configured.", status: 500 };
  }

  const model = process.env.GEMINI_MODEL?.trim() || HYDROGEN_MODEL;
  const usePreviousId = Boolean(previousInteractionId);
  const payload: Record<string, unknown> = {
    model,
    system_instruction: HIEE_SYSTEM_PROMPT,
    input: usePreviousId ? message : buildConversationInput(message, history),
  };
  if (usePreviousId && previousInteractionId) {
    payload.previous_interaction_id = previousInteractionId;
  }

  let response = await postHydrogenInteraction(apiKey, payload);

  // Retry without previous_interaction_id if the previous ID expired or was rejected.
  if (
    response &&
    usePreviousId &&
    response.status >= 400 &&
    response.status < 500
  ) {
    response = await postHydrogenInteraction(apiKey, {
      model,
      system_instruction: HIEE_SYSTEM_PROMPT,
      input: buildConversationInput(message, history),
    });
  }

  if (!response) {
    return {
      error: "Could not reach Gemini Hydrogen right now. Please try again.",
      status: 502,
    };
  }

  const data = (await response
    .json()
    .catch(() => null)) as GeminiInteractionResponse | null;

  if (!response.ok) {
    return {
      error:
        data?.error?.message?.trim() ||
        "Gemini Hydrogen is temporarily unavailable. Please try again in a moment.",
      status: response.status,
    };
  }

  const text = extractInteractionText(data);
  if (!text) {
    return {
      error: "Gemini Hydrogen returned an empty response. Please try again.",
      status: 502,
    };
  }

  return {
    reply: text,
    interactionId: data?.id ?? null,
    model: data?.model ?? model,
  };
}

export async function POST(request: Request) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      throw new AuthFlowError("Authentication required.", 401);
    }

    const body = (await request.json().catch(() => null)) as {
      message?: unknown;
      history?: unknown;
      previousInteractionId?: unknown;
    } | null;

    const message =
      typeof body?.message === "string" ? body.message.trim() : "";
    const previousInteractionId =
      typeof body?.previousInteractionId === "string" &&
        body.previousInteractionId.trim()
        ? body.previousInteractionId.trim()
        : null;

    if (!message) {
      return NextResponse.json(
        { error: "Please type a message for Hiee." },
        { status: 400 }
      );
    }

    const history: AiHistoryMessage[] = Array.isArray(body?.history)
      ? body.history
        .filter(
          (item): item is AiHistoryMessage =>
            Boolean(item) &&
            typeof item === "object" &&
            ((item as AiHistoryMessage).role === "user" ||
              (item as AiHistoryMessage).role === "assistant") &&
            typeof (item as AiHistoryMessage).text === "string"
        )
        .slice(-12)
      : [];

    if (isSimpleCreatorQuestion(message)) {
      return NextResponse.json({
        reply:
          "I was created by **Papan Namasudra**! ☀️ He built both **Hiee!** and me (**Hiee** AI).",
        interactionId: previousInteractionId,
        model: HYDROGEN_MODEL,
        createdAt: new Date().toISOString(),
      });
    }

    const result = await callHydrogenAi(
      message,
      history,
      previousInteractionId
    );

    if (!result.reply) {
      return NextResponse.json(
        { error: result.error || "Gemini Hydrogen is unavailable right now." },
        { status: result.status || 503 }
      );
    }

    return NextResponse.json({
      reply: result.reply,
      interactionId: result.interactionId ?? null,
      model: result.model ?? HYDROGEN_MODEL,
      createdAt: new Date().toISOString(),
    });
  } catch (err) {
    return handleAuthRouteError(err);
  }
}
