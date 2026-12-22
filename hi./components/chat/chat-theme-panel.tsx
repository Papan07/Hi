"use client";

import { useState } from "react";
import {
  THEME_ACCENT_OPTIONS,
  getAppTheme,
} from "@/lib/chat/themes";
import type { ChatTextSize } from "@/components/chat/chat-settings-panel";

interface ChatThemePanelProps {
  appliedThemeId: string;
  appliedAccentColor: string | null;
  appliedTextSize: ChatTextSize;
  onBackToSettings: () => void;
  onApplyTheme: (next: {
    themeId: string;
    accentColor: string | null;
    textSize: ChatTextSize;
  }) => void;
}

const THEME_CARDS_ROW_1 = [
  {
    id: "hiee-daylight",
    label: "Sage Mist",
    previewBg: "#DCE4E1",
    bubbleThem: "#FFFFFF",
    bubbleMe: "#4B6396",
  },
  {
    id: "hiee-slate-sky",
    label: "Ocean",
    previewBg: "#DCE6F2",
    bubbleThem: "#FFFFFF",
    bubbleMe: "#36558F",
  },
  {
    id: "hiee-terracotta-cream",
    label: "Blush",
    previewBg: "#F3E4E5",
    bubbleThem: "#FFFFFF",
    bubbleMe: "#9E415B",
  },
  {
    id: "hiee-sage-olive",
    label: "Forest",
    previewBg: "#DDE8DB",
    bubbleThem: "#FFFFFF",
    bubbleMe: "#3D6B48",
  },
] as const;

const THEME_CARDS_ROW_2 = [
  {
    id: "hiee-sunset",
    label: "Sunset",
    previewBg: "#F1E1CE",
    bubbleThem: "#FFFFFF",
    bubbleMe: "#B2582F",
  },
  {
    id: "hiee-midnight",
    label: "Midnight",
    previewBg: "#211E2E",
    bubbleThem: "#312C45",
    bubbleMe: "#788CE2",
  },
] as const;

const TEXT_SIZE_STEPS: ChatTextSize[] = ["Small", "Medium", "Large"];

export function ChatThemePanel({
  appliedThemeId,
  appliedAccentColor,
  appliedTextSize,
  onBackToSettings,
  onApplyTheme,
}: ChatThemePanelProps) {
  const initialTheme = getAppTheme(appliedThemeId);
  const [draftThemeId, setDraftThemeId] = useState(initialTheme.id);
  const [draftAccent, setDraftAccent] = useState<string | null>(
    appliedAccentColor
  );
  const [draftModeChoice, setDraftModeChoice] = useState<
    "Light" | "Dark" | "Auto"
  >(initialTheme.mode === "dark" ? "Dark" : "Light");
  const [draftTextSize, setDraftTextSize] =
    useState<ChatTextSize>(appliedTextSize);
  const [appliedFlash, setAppliedFlash] = useState(false);

  const draftTheme = getAppTheme(draftThemeId);
  const activeAccentColor =
    draftAccent ?? draftTheme.vars["--chat-bubble-me-bg"] ?? "#3B5284";
  const textSizeIndex = Math.max(0, TEXT_SIZE_STEPS.indexOf(draftTextSize));
  const sliderPercent = (textSizeIndex / (TEXT_SIZE_STEPS.length - 1)) * 100;

  function handleSelectMode(modeChoice: "Light" | "Dark" | "Auto") {
    setDraftModeChoice(modeChoice);
    if (modeChoice === "Dark") {
      setDraftThemeId("hiee-midnight");
      setDraftAccent(null);
    } else if (modeChoice === "Light") {
      if (draftTheme.mode === "dark") {
        setDraftThemeId("hiee-daylight");
      }
    } else {
      const prefersDark =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-color-scheme: dark)").matches;
      setDraftThemeId(prefersDark ? "hiee-midnight" : "hiee-daylight");
    }
  }

  function handleApply() {
    onApplyTheme({
      themeId: draftThemeId,
      accentColor: draftAccent,
      textSize: draftTextSize,
    });
    setAppliedFlash(true);
    setTimeout(() => setAppliedFlash(false), 1800);
  }

  const previewTextClass =
    draftTextSize === "Large"
      ? "text-[15px]"
      : draftTextSize === "Medium"
        ? "text-[14px]"
        : "text-[13px]";

  return (
    <>
      {/* Middle/Main Column: Theme Editor Card (matching design/theme.png) */}
      <section className="relative flex h-full flex-1 flex-col overflow-y-auto bg-[var(--chat-panel-bg,var(--chat-bg))] text-[var(--chat-text)] shadow-[0_12px_32px_rgba(35,34,52,0.06)] md:rounded-[26px]">
        <div className="flex w-full flex-col px-6 py-6 sm:px-8 sm:py-7">
          <button
            type="button"
            onClick={onBackToSettings}
            className="w-fit text-xs font-semibold text-[var(--chat-accent)] underline underline-offset-2 transition hover:opacity-80"
          >
            Back to settings
          </button>

          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-[var(--chat-text)]">
            Theme
          </h1>
          <p className="mt-0.5 text-xs text-[var(--chat-text-muted)]">
            Pick how Hiee! looks for you.
          </p>

          {/* Color theme */}
          <div className="mt-5">
            <p className="mb-2.5 text-xs font-bold text-[var(--chat-text)]">
              Color theme
            </p>

            {/* Row 1: 4 theme cards */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {THEME_CARDS_ROW_1.map((card) => {
                const isSelected = draftThemeId === card.id;
                const isCurrent = appliedThemeId === card.id;
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => {
                      setDraftThemeId(card.id);
                      setDraftModeChoice("Light");
                      setDraftAccent(null);
                    }}
                    className={`rounded-2xl bg-[var(--chat-panel-bg,#FFFFFF)] p-2.5 text-left transition ${
                      isSelected
                        ? "border-2 border-[#36558F] shadow-xs"
                        : "border border-[var(--chat-border)] hover:border-[var(--chat-text-faint)]"
                    }`}
                  >
                    <div
                      style={{ background: card.previewBg }}
                      className="flex h-16 flex-col justify-between rounded-xl p-2"
                    >
                      <span
                        style={{ background: card.bubbleThem }}
                        className="h-3.5 w-3/4 rounded-full shadow-2xs"
                      />
                      <span
                        style={{ background: card.bubbleMe }}
                        className="ml-auto h-3.5 w-3/5 rounded-full"
                      />
                    </div>
                    <p className="mt-2 truncate text-xs font-bold text-[var(--chat-text)]">
                      {card.label}
                      {isCurrent ? " (current)" : ""}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Row 2: 2 wider theme cards */}
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {THEME_CARDS_ROW_2.map((card) => {
                const isSelected = draftThemeId === card.id;
                const isCurrent = appliedThemeId === card.id;
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => {
                      setDraftThemeId(card.id);
                      setDraftModeChoice(
                        card.id === "hiee-midnight" ? "Dark" : "Light"
                      );
                      setDraftAccent(null);
                    }}
                    className={`rounded-2xl bg-[var(--chat-panel-bg,#FFFFFF)] p-2.5 text-left transition ${
                      isSelected
                        ? "border-2 border-[#36558F] shadow-xs"
                        : "border border-[var(--chat-border)] hover:border-[var(--chat-text-faint)]"
                    }`}
                  >
                    <div
                      style={{ background: card.previewBg }}
                      className="flex h-16 flex-col justify-between rounded-xl p-2.5"
                    >
                      <span
                        style={{ background: card.bubbleThem }}
                        className="h-3.5 w-3/5 rounded-full shadow-2xs"
                      />
                      <span
                        style={{ background: card.bubbleMe }}
                        className="ml-auto h-3.5 w-1/2 rounded-full"
                      />
                    </div>
                    <p className="mt-2 truncate text-xs font-bold text-[var(--chat-text)]">
                      {card.label}
                      {isCurrent ? " (current)" : ""}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Accent color */}
          <div className="mt-6">
            <p className="mb-2.5 text-xs font-bold text-[var(--chat-text)]">
              Accent color
            </p>
            <div className="flex flex-wrap items-center gap-3">
              {THEME_ACCENT_OPTIONS.map((opt) => {
                const selected =
                  activeAccentColor.toLowerCase() === opt.color.toLowerCase();
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-label={opt.label}
                    title={opt.label}
                    onClick={() => setDraftAccent(opt.color)}
                    style={{ background: opt.color }}
                    className={`h-9 w-9 rounded-full transition hover:scale-105 ${
                      selected
                        ? "ring-2 ring-[#232234] ring-offset-2 ring-offset-[var(--chat-panel-bg,#FFFFFF)]"
                        : ""
                    }`}
                  />
                );
              })}
            </div>
          </div>

          {/* Mode */}
          <div className="mt-6">
            <p className="mb-2.5 text-xs font-bold text-[var(--chat-text)]">
              Mode
            </p>
            <div className="flex items-center gap-2">
              {(["Light", "Dark", "Auto"] as const).map((modeLabel) => {
                const active = draftModeChoice === modeLabel;
                return (
                  <button
                    key={modeLabel}
                    type="button"
                    onClick={() => handleSelectMode(modeLabel)}
                    className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                      active
                        ? "bg-[var(--chat-surface-strong)] text-[var(--chat-text)]"
                        : "bg-[var(--chat-surface)] text-[var(--chat-text-muted)] hover:text-[var(--chat-text)]"
                    }`}
                  >
                    {modeLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Text size slider */}
          <div className="mt-6 pb-20 md:pb-2">
            <div className="mb-2 flex items-center justify-between sm:max-w-xs">
              <p className="text-xs font-bold text-[var(--chat-text)]">
                Text size
              </p>
              <span className="text-[11px] font-medium text-[var(--chat-text-muted)]">
                {draftTextSize}
              </span>
            </div>
            <div className="relative flex w-full items-center sm:max-w-xs">
              <input
                type="range"
                min={0}
                max={2}
                step={1}
                aria-label="Text size"
                value={textSizeIndex}
                onChange={(e) =>
                  setDraftTextSize(
                    TEXT_SIZE_STEPS[Number(e.target.value)] ?? "Small"
                  )
                }
                style={{
                  background: `linear-gradient(to right, ${activeAccentColor} 0%, ${activeAccentColor} ${sliderPercent}%, var(--chat-surface) ${sliderPercent}%, var(--chat-surface) 100%)`,
                }}
                className="h-1.5 w-full cursor-pointer appearance-none rounded-full accent-[#36558F]"
              />
            </div>

            {/* Mobile Apply Theme Button */}
            <div className="mt-6 md:hidden">
              <button
                type="button"
                onClick={handleApply}
                style={{ background: activeAccentColor }}
                className="w-full rounded-full py-2.5 text-xs font-bold text-white shadow-sm transition hover:opacity-90"
              >
                {appliedFlash ? "Theme applied ✓" : "Apply theme"}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Right Column: Live Preview Card (matching design/theme.png) */}
      <aside className="hidden h-full w-[260px] shrink-0 flex-col justify-between overflow-hidden rounded-[26px] bg-[var(--chat-panel-bg,var(--chat-bg))] p-5 shadow-[0_12px_32px_rgba(35,34,52,0.06)] md:flex xl:w-[295px]">
        <div className="flex min-h-0 flex-1 flex-col">
          <h2 className="mb-3 text-base font-extrabold tracking-tight text-[var(--chat-text)]">
            Preview
          </h2>

          <div
            style={{ background: draftTheme.areaGlow }}
            className="flex flex-1 flex-col justify-center gap-3 rounded-[20px] p-4"
          >
            <div
              style={{
                background: draftTheme.vars["--chat-bubble-them-bg"],
                color: draftTheme.vars["--chat-bubble-them-text"],
              }}
              className={`w-fit max-w-[90%] rounded-[18px] rounded-bl-[6px] px-3.5 py-2 shadow-sm ${previewTextClass}`}
            >
              Hey! Love the new look.
            </div>

            <div
              style={{ background: activeAccentColor }}
              className={`ml-auto w-fit max-w-[90%] rounded-[18px] rounded-br-[6px] px-3.5 py-2 text-white shadow-sm ${previewTextClass}`}
            >
              Looks great on mine too!
            </div>

            <div
              style={{
                background: draftTheme.vars["--chat-bubble-them-bg"],
                color: draftTheme.vars["--chat-bubble-them-text"],
              }}
              className={`w-fit max-w-[90%] rounded-[18px] rounded-bl-[6px] px-3.5 py-2 shadow-sm ${previewTextClass}`}
            >
              See you at 6.
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={handleApply}
          style={{ background: activeAccentColor }}
          className="mt-4 w-full rounded-full py-2.5 text-xs font-bold text-white shadow-sm transition hover:opacity-90"
        >
          {appliedFlash ? "Theme applied ✓" : "Apply theme"}
        </button>
      </aside>
    </>
  );
}
