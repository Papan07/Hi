export type ChatTextSize = "Small" | "Medium" | "Large";
export type ChatBubbleStyle = "Rounded" | "Compact" | "Pill";

export interface AppearanceSettingsData {
  textSize: ChatTextSize;
  bubbleStyle: ChatBubbleStyle;
  largeEmoji: boolean;
  reduceMotion: boolean;
  showLinkPreviews: boolean;
}

export const TEXT_SIZE_OPTIONS: ChatTextSize[] = ["Small", "Medium", "Large"];
export const BUBBLE_STYLE_OPTIONS: ChatBubbleStyle[] = [
  "Rounded",
  "Compact",
  "Pill",
];

export const DEFAULT_APPEARANCE_SETTINGS: AppearanceSettingsData = {
  textSize: "Small",
  bubbleStyle: "Rounded",
  largeEmoji: true,
  reduceMotion: false,
  showLinkPreviews: true,
};

export function normalizeTextSize(value: unknown): ChatTextSize {
  if (value === "Small" || value === "Medium" || value === "Large") {
    return value;
  }
  return "Small";
}

export function normalizeBubbleStyle(value: unknown): ChatBubbleStyle {
  if (value === "Rounded" || value === "Compact" || value === "Pill") {
    return value;
  }
  return "Rounded";
}

export function parseAppearanceSettings(
  raw: unknown
): AppearanceSettingsData {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ...DEFAULT_APPEARANCE_SETTINGS };
  }
  const obj = raw as Record<string, unknown>;
  return {
    textSize: normalizeTextSize(obj.textSize),
    bubbleStyle: normalizeBubbleStyle(obj.bubbleStyle),
    largeEmoji:
      typeof obj.largeEmoji === "boolean" ? obj.largeEmoji : true,
    reduceMotion:
      typeof obj.reduceMotion === "boolean" ? obj.reduceMotion : false,
    showLinkPreviews:
      typeof obj.showLinkPreviews === "boolean" ? obj.showLinkPreviews : true,
  };
}

/**
 * Counts emojis if the entire message consists of 1..3 emojis (for Large Emoji display),
 * otherwise returns 0.
 */
export function countShortEmojiOnly(text: string): number {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 32) return 0;

  let graphemes: string[];
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    const segmenter = new Intl.Segmenter(undefined, {
      granularity: "grapheme",
    });
    graphemes = Array.from(segmenter.segment(trimmed), (s) => s.segment).filter(
      (g) => g.trim().length > 0
    );
  } else {
    graphemes = Array.from(trimmed).filter((g) => g.trim().length > 0);
  }

  if (graphemes.length === 0 || graphemes.length > 3) return 0;

  const emojiRegex = /\p{Extended_Pictographic}/u;
  for (const g of graphemes) {
    if (!emojiRegex.test(g)) {
      return 0;
    }
  }
  return graphemes.length;
}

export interface ParsedMessageLink {
  url: string;
  hostname: string;
  pathname: string;
}

const URL_MATCH_REGEX = /https?:\/\/[^\s<>"'`]+/gi;

export function extractFirstMessageLink(
  text: string
): ParsedMessageLink | null {
  const match = text.match(URL_MATCH_REGEX);
  if (!match || match.length === 0) return null;
  const rawUrl = match[0].replace(/[),.;!?]+$/, "");
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    const cleanPath =
      parsed.pathname === "/" && !parsed.search
        ? ""
        : `${parsed.pathname}${parsed.search}`.slice(0, 64);
    return {
      url: parsed.toString(),
      hostname: parsed.hostname.replace(/^www\./, ""),
      pathname: cleanPath,
    };
  } catch {
    return null;
  }
}

export function splitTextWithUrls(
  text: string
): Array<{ type: "text" | "url"; value: string }> {
  const parts: Array<{ type: "text" | "url"; value: string }> = [];
  let lastIndex = 0;
  const regex = new RegExp(URL_MATCH_REGEX.source, "gi");
  let m: RegExpExecArray | null;

  while ((m = regex.exec(text)) !== null) {
    const raw = m[0];
    const trimmedUrl = raw.replace(/[),.;!?]+$/, "");
    if (m.index > lastIndex) {
      parts.push({ type: "text", value: text.slice(lastIndex, m.index) });
    }
    parts.push({ type: "url", value: trimmedUrl });
    const trailing = raw.slice(trimmedUrl.length);
    if (trailing) {
      parts.push({ type: "text", value: trailing });
    }
    lastIndex = m.index + raw.length;
  }

  if (lastIndex < text.length) {
    parts.push({ type: "text", value: text.slice(lastIndex) });
  }
  return parts;
}
