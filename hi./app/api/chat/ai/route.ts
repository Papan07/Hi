import { NextResponse } from "next/server";
import { handleAuthRouteError } from "@/lib/auth/http";
import { AuthFlowError } from "@/lib/auth/otp";
import { getCurrentUser } from "@/lib/auth/session";

interface AiHistoryMessage {
  role: "user" | "assistant";
  text: string;
}

const HIEE_SYSTEM_PROMPT = `You are Hiee, a warm, helpful, concise AI assistant built into the Hiee! messaging app (similar to Meta AI inside WhatsApp).
Keep answers clear, friendly, and easy to read on mobile screens. Use short paragraphs or bullet points when helpful.`;

function safeEvalMath(expr: string): number | null {
  const cleaned = expr.replace(/,/g, "").trim();
  if (!/^[0-9+\-*/().%\s]+$/.test(cleaned)) return null;
  if (!/[+\-*/%]/.test(cleaned)) return null;
  try {
    const tokens = cleaned.match(/\d+(?:\.\d+)?|[+\-*/()%]/g);
    if (!tokens || tokens.length === 0) return null;

    let pos = 0;
    function peek(): string | undefined {
      return tokens![pos];
    }
    function consume(): string {
      return tokens![pos++]!;
    }
    function parseExpression(): number {
      let left = parseTerm();
      while (peek() === "+" || peek() === "-") {
        const op = consume();
        const right = parseTerm();
        left = op === "+" ? left + right : left - right;
      }
      return left;
    }
    function parseTerm(): number {
      let left = parseFactor();
      while (peek() === "*" || peek() === "/" || peek() === "%") {
        const op = consume();
        const right = parseFactor();
        if (op === "*") left *= right;
        else if (op === "/") {
          if (right === 0) throw new Error("div0");
          left /= right;
        } else {
          if (right === 0) throw new Error("div0");
          left %= right;
        }
      }
      return left;
    }
    function parseFactor(): number {
      const tok = peek();
      if (tok === "(") {
        consume();
        const val = parseExpression();
        if (consume() !== ")") throw new Error("paren");
        return val;
      }
      if (tok === "-") {
        consume();
        return -parseFactor();
      }
      if (tok === "+") {
        consume();
        return parseFactor();
      }
      const num = Number(consume());
      if (!Number.isFinite(num)) throw new Error("nan");
      return num;
    }

    const result = parseExpression();
    if (pos !== tokens.length || !Number.isFinite(result)) return null;
    return result;
  } catch {
    return null;
  }
}

function generateBuiltInHieeReply(
  rawMessage: string,
  history: AiHistoryMessage[],
  userName: string
): string {
  const msg = rawMessage.trim();
  const lower = msg.toLowerCase();
  const firstName = userName.trim().split(/\s+/)[0] || "there";

  // Greetings
  if (/^(hi+|hello+|hey+|hiee+|yo|hola|namaste|good\s*(morning|afternoon|evening))[\s!?.]*$/i.test(msg)) {
    return `Hey ${firstName}! ☀️ I'm Hiee, your AI assistant. Ask me to draft messages, brainstorm ideas, solve quick math, or help you navigate Hiee!. What's on your mind?`;
  }

  // Identity / capabilities
  if (
    /\b(who are you|what is your name|your name|what can you do|help me|capabilities)\b/i.test(
      lower
    )
  ) {
    return `I'm Hiee ☀️ — your built-in AI companion right inside Hiee!.\n\nHere's what I can help with:\n• Drafting replies, birthday wishes, emails, or captions\n• Brainstorming ideas for plans, gifts, or projects\n• Quick math & unit conversions\n• Tips for using Hiee! (calls, themes, status notes, and contacts)\n\nJust type whatever you need!`;
  }

  // How are you
  if (/\bhow are you\b/i.test(lower)) {
    return `Shining bright and ready to help, ${firstName}! ☀️ How's your day going?`;
  }

  // Thanks
  if (/^(thanks|thank you|thx|ty|appreciate it)[\s!.]*$/i.test(lower)) {
    return `Anytime, ${firstName}! ☀️ Let me know if you need anything else.`;
  }

  // Date / time
  if (/\b(what time|current time|time is it|what day|today'?s date|what'?s the date)\b/i.test(lower)) {
    const now = new Date();
    return `Right now it's ${now.toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit",
    })} on ${now.toLocaleDateString([], {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
    })}.`;
  }

  // Safe math expression
  const mathCandidate = msg
    .replace(/^(what is|calculate|solve|compute)\s+/i, "")
    .replace(/[?=]+$/g, "")
    .trim();
  const mathResult = safeEvalMath(mathCandidate);
  if (mathResult !== null) {
    const formatted = Number.isInteger(mathResult)
      ? mathResult.toString()
      : Number(mathResult.toFixed(6)).toString();
    return `${mathCandidate} = **${formatted}**`;
  }

  // App guidance
  if (/\b(theme|dark mode|wallpaper|call|video call|status|contact|bookmark|pin)\b/i.test(lower) && /\b(how|where|hiee|app|chat)\b/i.test(lower)) {
    return `Here are quick shortcuts in Hiee!:\n• **Themes:** Open the 3-dot menu (top right) → **Themes** to switch between Daylight, Midnight, and custom accents.\n• **Calls:** Tap the phone/video icon in any chat header, or open the **Call** tab in the bottom dock.\n• **Status:** Open the **Status** tab to view updates or tap **+** to update your note.\n• **People:** Tap **People** or the **+** button next to the dock to save a new contact.`;
  }

  // Drafts & writing requests
  if (/\b(birthday|bday)\b/i.test(lower) && /\b(wish|message|text|write|draft|note)\b/i.test(lower)) {
    return `Here are 3 birthday message options you can copy & send:\n\n1. "Happy Birthday! 🎉 Wishing you a year filled with good health, laughs, and everything you've been hoping for!"\n2. "Hiee! Happy Birthday! 🥳 Hope your day is as awesome as you are—let's celebrate soon!"\n3. "Warmest birthday wishes! ☀️ May this year bring new adventures and bright moments."`;
  }

  if (/\b(draft|write|reply|respond|apologize|sorry|invite|caption|email|message)\b/i.test(lower)) {
    if (/\b(sorry|apologize|apology|late)\b/i.test(lower)) {
      return `Here's a polite message you can send:\n\n"Hey! Really sorry for the delay—things got hectic on my end. Thanks for being patient with me. Are you free to catch up shortly?"`;
    }
    if (/\b(friendly reply|reply)\b/i.test(lower)) {
      return `Here are a couple of warm, natural replies:\n\n• "Hey! Thanks for reaching out 😊 That sounds great—count me in!"\n• "Got it, thank you! Let me check my schedule and get right back to you."`;
    }
    if (/\b(weekend|idea|plan|hangout)\b/i.test(lower)) {
      return `Here are 5 fun weekend ideas:\n1. Sunset walk + street food or a cozy café\n2. Movie night with homemade snacks\n3. Visit a local museum, market, or park\n4. Try a new recipe together\n5. Board games or a long scenic drive with a good playlist`;
    }
    return `Here's a clean draft you can customize:\n\n"Hey! Just wanted to check in and share a quick update regarding ${msg.replace(/^(draft|write|create)\s+(a|an|the)?\s*/i, "").slice(0, 80)}. Let me know what you think!"\n\nWant it more casual, shorter, or more formal?`;
  }

  if (/\b(weekend|ideas?|brainstorm)\b/i.test(lower)) {
    return `Here are 5 quick ideas to get started:\n1. Coffee catch-up & a walk in a new neighborhood\n2. Cozy movie marathon with themed snacks\n3. Mini photo walk or sunset picnic\n4. Try a brand-new restaurant or cook-off at home\n5. Unplug for an afternoon with a good book or playlist`;
  }

  if (/\b(joke|funny|laugh)\b/i.test(lower)) {
    return `Why do programmers prefer dark mode? 🌙\nBecause light attracts bugs! 😄`;
  }

  // Follow-up tone adjustments using previous assistant turn
  const lastAssistant = [...history].reverse().find((h) => h.role === "assistant");
  if (lastAssistant && /\b(shorter|short|brief|casual|formal|another)\b/i.test(lower)) {
    if (/\b(shorter|short|brief)\b/i.test(lower)) {
      return `Shorter version:\n"Hey! Quick heads-up—would love to catch up soon. Let me know when works for you!"`;
    }
    if (/\bformal\b/i.test(lower)) {
      return `More formal version:\n"Hello, thank you for your message. Please let me know a convenient time to connect and discuss further. Best regards."`;
    }
  }

  return `Got it, ${firstName}! ☀️ Here's a quick take on "${msg.slice(0, 120)}":\n\nI'm running in built-in Hiee assistant mode right now, so I'm great at drafting messages, quick math, brainstorming ideas, and Hiee! tips. Tell me what tone or result you want (for example: "Draft a reply...", "Give me 5 ideas for...", or "Calculate 18% of 240"), and I'll help right away!`;
}

async function callGeminiIfConfigured(
  message: string,
  history: AiHistoryMessage[]
): Promise<string | null> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;

  const contents = [
    ...history.slice(-10).map((item) => ({
      role: item.role === "assistant" ? "model" : "user",
      parts: [{ text: item.text }],
    })),
    { role: "user", parts: [{ text: message }] },
  ];

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
      apiKey
    )}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: HIEE_SYSTEM_PROMPT }] },
        contents,
        generationConfig: {
          temperature: 0.7,
          maxOutputTokens: 600,
        },
      }),
    }
  );

  if (!response.ok) return null;
  const data = (await response.json().catch(() => null)) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  } | null;

  const text = data?.candidates?.[0]?.content?.parts
    ?.map((p) => p.text ?? "")
    .join("")
    .trim();

  return text || null;
}

async function callOpenAiIfConfigured(
  message: string,
  history: AiHistoryMessage[]
): Promise<string | null> {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) return null;

  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      temperature: 0.7,
      max_tokens: 600,
      messages: [
        { role: "system", content: HIEE_SYSTEM_PROMPT },
        ...history.slice(-10).map((item) => ({
          role: item.role,
          content: item.text,
        })),
        { role: "user", content: message },
      ],
    }),
  });

  if (!response.ok) return null;
  const data = (await response.json().catch(() => null)) as {
    choices?: Array<{ message?: { content?: string } }>;
  } | null;

  const text = data?.choices?.[0]?.message?.content?.trim();
  return text || null;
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
    } | null;

    const message =
      typeof body?.message === "string" ? body.message.trim() : "";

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

    const reply =
      (await callGeminiIfConfigured(message, history)) ??
      (await callOpenAiIfConfigured(message, history)) ??
      generateBuiltInHieeReply(message, history, currentUser.name);

    return NextResponse.json({
      reply,
      createdAt: new Date().toISOString(),
    });
  } catch (err) {
    return handleAuthRouteError(err);
  }
}
