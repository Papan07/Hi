"use client";

import { useEffect, useId, useRef, useState } from "react";

export interface HieeAiMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  time: string;
}

const STARTER_PROMPTS = [
  "Who made you?",
  "What can Hiee! do?",
  "Draft a friendly reply",
  "Give me 5 weekend ideas",
] as const;

function createAiMessageId(): string {
  return `hiee_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

function formatNowTime(): string {
  return new Date().toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
}

/**
 * Chat-bubble + AI sparkle emblem styled with Hiee!'s plum, slate, and sage palette.
 */
export function HieeAiIcon({ className = "h-7 w-7" }: { className?: string }) {
  const gradId = useId();
  const innerGradId = useId();
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 32 32"
      className={className}
      fill="none"
    >
      <defs>
        <linearGradient
          id={gradId}
          x1="4"
          y1="4"
          x2="28"
          y2="28"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="var(--chat-rail-bg, #452F56)" />
          <stop offset="55%" stopColor="var(--chat-accent, #4B6396)" />
          <stop offset="100%" stopColor="var(--chat-skyline-color, #9CB5B0)" />
        </linearGradient>
        <linearGradient
          id={innerGradId}
          x1="10"
          y1="9"
          x2="23"
          y2="22"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="var(--chat-accent, #4B6396)" />
          <stop offset="100%" stopColor="var(--chat-rail-bg, #452F56)" />
        </linearGradient>
      </defs>

      {/* Rounded chat-bubble ring matching Hiee!'s mascot silhouette */}
      <path
        d="M8.5 6.5H23.5C25.7 6.5 27.5 8.3 27.5 10.5V19.5C27.5 21.7 25.7 23.5 23.5 23.5H13.4L8.8 27.2C8.1 27.7 7 27.2 7 26.3V23.2C5.5 22.6 4.5 21.2 4.5 19.5V10.5C4.5 8.3 6.3 6.5 8.5 6.5Z"
        fill="var(--chat-surface-strong, #D6E0EF)"
        fillOpacity="0.45"
        stroke={`url(#${gradId})`}
        strokeWidth="2.3"
        strokeLinejoin="round"
      />

      {/* Crisp 4-point AI sparkle */}
      <path
        d="M15.6 9.8L17.1 13.5L20.8 15L17.1 16.5L15.6 20.2L14.1 16.5L10.4 15L14.1 13.5L15.6 9.8Z"
        fill={`url(#${innerGradId})`}
      />
      {/* Small companion twinkle */}
      <circle
        cx="21.5"
        cy="10.8"
        r="1.35"
        fill="var(--chat-skyline-color, #9CB5B0)"
      />
    </svg>
  );
}

interface HieeAiChatProps {
  open: boolean;
  userId: string;
  userName: string;
  onClose: () => void;
}

export function HieeAiChat({
  open,
  userId,
  userName,
  onClose,
}: HieeAiChatProps) {
  const storageKey = `hi_hiee_ai_chat_${userId}`;
  const interactionStorageKey = `hi_hiee_ai_interaction_${userId}`;
  const firstName = userName.trim().split(/\s+/)[0] || "there";

  const [interactionId, setInteractionId] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    try {
      return window.localStorage.getItem(interactionStorageKey);
    } catch {
      return null;
    }
  });

  const [messages, setMessages] = useState<HieeAiMessage[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as unknown;
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(
        (m): m is HieeAiMessage =>
          Boolean(m) &&
          typeof m === "object" &&
          typeof (m as HieeAiMessage).id === "string" &&
          ((m as HieeAiMessage).role === "user" ||
            (m as HieeAiMessage).role === "assistant") &&
          typeof (m as HieeAiMessage).text === "string"
      );
    } catch {
      return [];
    }
  });

  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(messages.slice(-60)));
    } catch {
      // Ignore storage write failures.
    }
  }, [messages, storageKey]);

  useEffect(() => {
    try {
      if (interactionId) {
        window.localStorage.setItem(interactionStorageKey, interactionId);
      } else {
        window.localStorage.removeItem(interactionStorageKey);
      }
    } catch {
      // Ignore storage write failures.
    }
  }, [interactionId, interactionStorageKey]);

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => {
      endRef.current?.scrollIntoView({ behavior: "smooth" });
      inputRef.current?.focus();
    }, 80);
    return () => clearTimeout(timer);
  }, [open, messages.length, thinking]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, open]);

  if (!open) return null;

  async function sendPrompt(rawText: string) {
    const trimmed = rawText.trim();
    if (!trimmed || thinking) return;

    const userMsg: HieeAiMessage = {
      id: createAiMessageId(),
      role: "user",
      text: trimmed,
      time: formatNowTime(),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput("");
    setThinking(true);

    try {
      const response = await fetch("/api/chat/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: trimmed,
          previousInteractionId: interactionId,
          history: messages.slice(-10).map((m) => ({
            role: m.role,
            text: m.text,
          })),
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        reply?: string;
        interactionId?: string | null;
        error?: string;
      };

      if (response.ok && data.interactionId) {
        setInteractionId(data.interactionId);
      }

      const replyText =
        response.ok && data.reply
          ? data.reply
          : data.error || "Sorry, I couldn't respond just now. Please try again!";

      setMessages((prev) => [
        ...prev,
        {
          id: createAiMessageId(),
          role: "assistant",
          text: replyText,
          time: formatNowTime(),
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: createAiMessageId(),
          role: "assistant",
          text: "I lost connection for a moment. Please try sending that again!",
          time: formatNowTime(),
        },
      ]);
    } finally {
      setThinking(false);
    }
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    void sendPrompt(input);
  }

  async function handleCopy(msg: HieeAiMessage) {
    try {
      await navigator.clipboard.writeText(msg.text);
      setCopiedId(msg.id);
      setTimeout(() => setCopiedId((prev) => (prev === msg.id ? null : prev)), 1600);
    } catch {
      // Ignore clipboard failures.
    }
  }

  return (
    <div
      role="dialog"
      aria-label="Hiee AI Chatbot"
      className="auth-fade-up fixed inset-0 z-40 flex flex-col overflow-hidden bg-[var(--chat-panel-bg,var(--chat-bg))] text-[var(--chat-text)] md:inset-auto md:right-6 md:bottom-6 md:h-[600px] md:w-[400px] md:rounded-[28px] md:border md:border-[var(--chat-border)] md:shadow-[0_24px_60px_rgba(0,0,0,0.32)]"
    >
      {/* Header (WhatsApp Meta AI style) */}
      <header className="flex h-[70px] shrink-0 items-center justify-between border-b border-[var(--chat-border)] bg-[var(--chat-header-bg)] px-3.5 backdrop-blur-md">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Hiee AI chat"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--chat-text)] transition hover:bg-[var(--chat-surface-hover)]"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M15 18l-6-6 6-6" />
            </svg>
          </button>

          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--chat-border)] bg-[var(--chat-surface)] shadow-xs">
            <HieeAiIcon className="h-7 w-7" />
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h2 className="truncate text-sm font-bold text-[var(--chat-text)]">
                Hiee
              </h2>
              <span className="rounded-full bg-[var(--chat-surface-strong)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--chat-accent)]">
                AI
              </span>
            </div>
            <p className="truncate text-[11px] text-[var(--chat-text-muted)]">
              {thinking ? "Hiee is thinking..." : "Ask Hiee anything"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setMessages([]);
                setInteractionId(null);
              }}
              aria-label="Clear Hiee chat"
              title="New conversation"
              className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--chat-text-muted)] transition hover:bg-[var(--chat-surface-hover)] hover:text-[var(--chat-text)]"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-4.5 w-4.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <polyline points="3 6 5 6 21 6" />
                <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                <path d="M10 11v6" />
                <path d="M14 11v6" />
              </svg>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="hidden h-9 w-9 items-center justify-center rounded-full text-[var(--chat-text-muted)] transition hover:bg-[var(--chat-surface-hover)] hover:text-[var(--chat-text)] md:flex"
          >
            ✕
          </button>
        </div>
      </header>

      {/* Messages Area */}
      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center px-3 text-center">
            <div className="mb-3 flex h-18 w-18 items-center justify-center rounded-full border border-[var(--chat-border)] bg-[var(--chat-surface)] shadow-[0_12px_28px_rgba(69,47,86,0.14)]">
              <HieeAiIcon className="h-12 w-12" />
            </div>
            <h3 className="text-lg font-extrabold tracking-tight text-[var(--chat-text)]">
              Hi {firstName}! I&apos;m Hiee
            </h3>
            <p className="mt-1 max-w-[270px] text-xs leading-relaxed text-[var(--chat-text-muted)]">
              Your AI chat assistant inside Hiee!. Ask me to write replies,
              brainstorm ideas, or answer questions.
            </p>

            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {STARTER_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => void sendPrompt(prompt)}
                  className="rounded-full border border-[var(--chat-border)] bg-[var(--chat-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--chat-text)] transition hover:bg-[var(--chat-surface-hover)]"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            {messages.map((msg) => {
              const isUser = msg.role === "user";
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    isUser ? "items-end" : "items-start"
                  }`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed shadow-xs whitespace-pre-wrap ${
                      isUser
                        ? "rounded-br-md bg-[var(--chat-bubble-me-bg)] text-[var(--chat-bubble-me-text)]"
                        : "rounded-bl-md border border-[var(--chat-border)] bg-[var(--chat-bubble-them-bg)] text-[var(--chat-bubble-them-text)]"
                    }`}
                  >
                    {!isUser && (
                      <div className="mb-1 flex items-center justify-between gap-3">
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--chat-accent)]">
                          <HieeAiIcon className="h-4 w-4" />
                          Hiee
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleCopy(msg)}
                          className="text-[10px] font-semibold text-[var(--chat-text-faint)] hover:text-[var(--chat-text)]"
                        >
                          {copiedId === msg.id ? "Copied ✓" : "Copy"}
                        </button>
                      </div>
                    )}
                    <p>{msg.text}</p>
                    <p
                      className={`mt-1 text-right text-[10px] ${
                        isUser
                          ? "opacity-75"
                          : "text-[var(--chat-text-faint)]"
                      }`}
                    >
                      {msg.time}
                    </p>
                  </div>
                </div>
              );
            })}

            {thinking && (
              <div className="flex items-start">
                <div className="flex items-center gap-2 rounded-2xl rounded-bl-md border border-[var(--chat-border)] bg-[var(--chat-bubble-them-bg)] px-3.5 py-2.5 text-xs text-[var(--chat-text-muted)] shadow-xs">
                  <HieeAiIcon className="h-4 w-4 animate-pulse" />
                  <span>Hiee is thinking...</span>
                </div>
              </div>
            )}
          </>
        )}
        <div ref={endRef} />
      </div>

      {/* Bottom Composer */}
      <form
        onSubmit={handleSubmit}
        className="flex shrink-0 items-center gap-2 border-t border-[var(--chat-border)] bg-[var(--chat-header-bg)] px-3 py-3 backdrop-blur-md"
      >
        <input
          ref={inputRef}
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask Hiee anything..."
          className="flex-1 rounded-full bg-[var(--chat-input-bg)] px-4 py-2.5 text-sm text-[var(--chat-text)] outline-none transition placeholder:text-[var(--chat-text-faint)] focus:ring-2 focus:ring-[var(--chat-accent)]/30"
        />
        <button
          type="submit"
          disabled={!input.trim() || thinking}
          aria-label="Send to Hiee"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--chat-pill-bg)] text-[var(--chat-pill-text)] shadow-sm transition hover:opacity-90 disabled:opacity-45"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="h-4.5 w-4.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <line x1="22" y1="2" x2="11" y2="13" />
            <polygon points="22 2 15 22 11 13 2 9 22 2" />
          </svg>
        </button>
      </form>
    </div>
  );
}
