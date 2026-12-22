"use client";

import { useEffect, useState } from "react";
import {
  APP_THEMES,
  DEFAULT_APP_THEME_ID,
  getAppTheme,
  type AppThemePreset,
} from "@/lib/chat/themes";

interface ChatThemeModalProps {
  open: boolean;
  appThemeId: string;
  onSelectTheme: (themeId: string) => void;
  onClose: () => void;
}

function ThemePreviewMini({ theme }: { theme: AppThemePreset }) {
  const rail = theme.vars["--chat-rail-bg"];
  const bg = theme.vars["--chat-bg"];
  const panel = theme.vars["--chat-panel-bg"];
  const bubbleMe = theme.vars["--chat-bubble-me-bg"];
  const bubbleThem = theme.vars["--chat-bubble-them-bg"];

  return (
    <div
      style={{ background: bg }}
      className="flex h-12 w-16 shrink-0 gap-1 rounded-xl p-1.5 ring-1 ring-black/10"
    >
      <div style={{ background: rail }} className="h-full w-3 rounded-md" />
      <div
        style={{ background: panel }}
        className="flex flex-1 flex-col justify-between rounded-md p-1"
      >
        <div
          style={{ background: bubbleThem }}
          className="h-2 w-6 rounded-full ring-1 ring-black/10"
        />
        <div
          style={{ background: bubbleMe }}
          className="ml-auto h-2 w-7 rounded-full"
        />
      </div>
    </div>
  );
}

export function ChatThemeModal({
  open,
  appThemeId,
  onSelectTheme,
  onClose,
}: ChatThemeModalProps) {
  const [filterMode, setFilterMode] = useState<"all" | "light" | "dark">("all");
  const currentTheme = getAppTheme(appThemeId);

  useEffect(() => {
    if (!open) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const visibleThemes =
    filterMode === "all"
      ? APP_THEMES
      : APP_THEMES.filter((t) => t.mode === filterMode);

  return (
    <div
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="chat-themes-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="auth-fade-up flex max-h-[88dvh] w-full max-w-xl flex-col overflow-hidden rounded-[26px] border border-[var(--chat-border)] bg-[var(--chat-modal-bg)] p-6 text-[var(--chat-text)] shadow-[0_24px_64px_rgba(0,0,0,0.28)]"
      >
        {/* Header */}
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2
              id="chat-themes-title"
              className="text-lg font-extrabold tracking-tight text-[var(--chat-text)]"
            >
              Customize Chat Themes
            </h2>
            <p className="mt-0.5 text-xs text-[var(--chat-text-muted)]">
              Every theme matches your Hiee! website palette &amp; 3-card layout
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close theme customizer"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--chat-surface)] text-sm text-[var(--chat-text-muted)] transition hover:bg-[var(--chat-surface-hover)] hover:text-[var(--chat-text)]"
          >
            ✕
          </button>
        </div>

        {/* Mode Filter Pills */}
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="inline-flex rounded-full bg-[var(--chat-surface)] p-1">
            {(
              [
                { id: "all", label: `All (${APP_THEMES.length})` },
                { id: "light", label: "Light" },
                { id: "dark", label: "Dark" },
              ] as const
            ).map((tab) => {
              const active = filterMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterMode(tab.id)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                    active
                      ? "bg-[var(--chat-pill-bg)] text-[var(--chat-pill-text)] shadow-xs"
                      : "text-[var(--chat-text-muted)] hover:text-[var(--chat-text)]"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {currentTheme.id !== DEFAULT_APP_THEME_ID && (
            <button
              type="button"
              onClick={() => onSelectTheme(DEFAULT_APP_THEME_ID)}
              className="rounded-full bg-[var(--chat-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--chat-text)] transition hover:bg-[var(--chat-surface-hover)]"
            >
              Reset Default
            </button>
          )}
        </div>

        {/* Theme Grid */}
        <div className="grid flex-1 grid-cols-1 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2">
          {visibleThemes.map((theme) => {
            const selected = theme.id === currentTheme.id;
            return (
              <button
                key={theme.id}
                type="button"
                onClick={() => onSelectTheme(theme.id)}
                className={`flex items-center gap-3 rounded-2xl border p-3 text-left transition ${
                  selected
                    ? "border-[var(--chat-accent)] bg-[var(--chat-surface-strong)] ring-1 ring-[var(--chat-accent)]/30"
                    : "border-[var(--chat-border)] bg-[var(--chat-surface)] hover:bg-[var(--chat-surface-hover)]"
                }`}
              >
                <ThemePreviewMini theme={theme} />

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1.5">
                    <p className="truncate text-xs font-bold text-[var(--chat-text)]">
                      {theme.name}
                    </p>
                    {selected && (
                      <span className="shrink-0 rounded-full bg-[var(--chat-pill-bg)] px-2 py-0.5 text-[10px] font-bold text-[var(--chat-pill-text)]">
                        Active
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-[var(--chat-text-muted)]">
                    {theme.tagline}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Footer */}
        <div className="mt-5 flex items-center justify-between border-t border-[var(--chat-border)] pt-4">
          <div className="flex items-center gap-2 text-xs text-[var(--chat-text-muted)]">
            <span
              className={`h-3 w-3 rounded-full bg-gradient-to-br ${currentTheme.swatch}`}
            />
            <span>
              Selected:{" "}
              <strong className="text-[var(--chat-text)]">
                {currentTheme.name}
              </strong>
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-[var(--chat-pill-bg)] px-6 py-2 text-xs font-bold text-[var(--chat-pill-text)] transition hover:opacity-90"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
