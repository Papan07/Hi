"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export interface ChatThemePreset {
  id: string;
  name: string;
  mode?: "dark" | "light";
  swatch: string;
  background: string;
}

export const CHAT_THEMES: ChatThemePreset[] = [
  {
    id: "default",
    name: "Match App Theme",
    swatch: "from-[#452F56] via-[#DCE6E4] to-[#4B6396]",
    background: "",
  },
  {
    id: "hiee-horizon",
    name: "Hiee! Sage Horizon",
    mode: "light",
    swatch: "from-[#DCE6E4] via-[#E6E8DE] to-[#F0DEC4]",
    background:
      "linear-gradient(180deg, #DCE6E4 0%, #E6E8DE 58%, #F0DEC4 100%)",
  },
  {
    id: "olive-breeze",
    name: "Sage & Olive",
    mode: "light",
    swatch: "from-[#DAE6E0] via-[#E7EAD6] to-[#376355]",
    background:
      "linear-gradient(180deg, #DAE6E0 0%, #E7EAD6 58%, #F0E3C7 100%)",
  },
  {
    id: "terracotta-cream",
    name: "Terracotta Cream",
    mode: "light",
    swatch: "from-[#EFE3DF] via-[#F6DFC6] to-[#B85038]",
    background:
      "linear-gradient(180deg, #EFE3DF 0%, #F3E9E0 58%, #F6DFC6 100%)",
  },
  {
    id: "slate-sky",
    name: "Slate & Periwinkle",
    mode: "light",
    swatch: "from-[#DCE4F0] via-[#D7E3F5] to-[#36558F]",
    background:
      "linear-gradient(180deg, #DCE4F0 0%, #E5EAF2 58%, #EFE5D8 100%)",
  },
  {
    id: "midnight-plum",
    name: "Midnight Plum",
    mode: "dark",
    swatch: "from-[#2D1E3B] via-[#1C1826] to-[#4B6396]",
    background:
      "linear-gradient(180deg, #1B1927 0%, #1F1D2E 58%, #2B2133 100%)",
  },
  {
    id: "midnight-slate",
    name: "Midnight Slate",
    mode: "dark",
    swatch: "from-[#1E2F54] via-[#151C28] to-[#36558F]",
    background:
      "linear-gradient(180deg, #151D2B 0%, #172130 58%, #1E2534 100%)",
  },
  {
    id: "forest-dusk",
    name: "Forest Dusk",
    mode: "dark",
    swatch: "from-[#1F3D34] via-[#151F1C] to-[#376355]",
    background:
      "linear-gradient(180deg, #15211E 0%, #172521 58%, #212820 100%)",
  },
];

interface ChatInsideMenuProps {
  contactName: string;
  isSelfChat?: boolean;
  isMuted: boolean;
  isBlocked: boolean;
  isArchived?: boolean;
  activeThemeId: string;
  onViewContact: () => void;
  onToggleMute: () => void;
  onToggleArchive?: () => void;
  onToggleBlock: () => void;
  onSelectTheme: (themeId: string) => void;
  onReportSubmit: (payload: {
    reason: string;
    details: string;
    blockAndClear: boolean;
  }) => Promise<void> | void;
  onClearChat?: () => void;
  onDeleteChat?: () => void;
  triggerClassName?: string;
  portalTarget?: HTMLElement | null;
}

const REPORT_REASONS = [
  "Spam or unwanted messages",
  "Harassment or abuse",
  "Fake account or impersonation",
  "Scam or fraud",
  "Inappropriate content",
] as const;

export function ChatInsideMenu({
  contactName,
  isSelfChat = false,
  isMuted,
  isBlocked,
  isArchived = false,
  activeThemeId,
  onViewContact,
  onToggleMute,
  onToggleArchive,
  onToggleBlock,
  onSelectTheme,
  onReportSubmit,
  onClearChat,
  onDeleteChat,
  triggerClassName = "h-9 w-9 text-[var(--chat-text-muted)] hover:bg-[var(--chat-surface-hover)] hover:text-[var(--chat-text)]",
  portalTarget,
}: ChatInsideMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [modal, setModal] = useState<"theme" | "report" | "block" | null>(null);
  const [reportReason, setReportReason] = useState<string>(REPORT_REASONS[0]);
  const [reportDetails, setReportDetails] = useState("");
  const [reportBlockAndClear, setReportBlockAndClear] = useState(true);
  const [submittingReport, setSubmittingReport] = useState(false);

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    }
    if (menuOpen) {
      document.addEventListener("mousedown", handleOutsideClick);
    }
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [menuOpen]);

  useEffect(() => {
    if (!modal) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setModal(null);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [modal]);

  const modalPortalNode =
    portalTarget ?? (typeof document !== "undefined" ? document.body : null);

  return (
    <>
      <div ref={menuRef} className="relative">
        <button
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-label="Conversation options"
          aria-expanded={menuOpen}
          className={`flex items-center justify-center rounded-full transition ${triggerClassName}`}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="h-5 w-5"
            fill="currentColor"
          >
            <circle cx="12" cy="5.5" r="1.75" />
            <circle cx="12" cy="12" r="1.75" />
            <circle cx="12" cy="18.5" r="1.75" />
          </svg>
        </button>

        {menuOpen && (
          <div className="auth-fade-up absolute top-11 right-0 z-50 w-56 overflow-hidden rounded-3xl border border-[var(--chat-border)] bg-[var(--chat-popover-bg)] p-1.5 text-sm text-[var(--chat-text)] shadow-[0_20px_50px_rgba(0,0,0,0.35)] backdrop-blur-xl">
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onViewContact();
              }}
              className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-[var(--chat-text)] transition hover:bg-[var(--chat-surface-hover)]"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-4 w-4 text-[var(--chat-accent-soft)]"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="12" cy="8" r="4" />
                <path d="M4 20c0-3.5 3.6-6 8-6s8 2.5 8 6" />
              </svg>
              <span className="font-medium">View contact</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onToggleMute();
              }}
              className="flex w-full items-center justify-between rounded-2xl px-3 py-2.5 text-left text-[var(--chat-text)] transition hover:bg-[var(--chat-surface-hover)]"
            >
              <span className="flex items-center gap-3">
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="h-4 w-4 text-[var(--chat-accent-soft)]"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  {isMuted ? (
                    <>
                      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                      <path d="M18.63 13A17.89 17.89 0 0 1 18 8" />
                      <path d="M6.26 6.26A5.86 5.86 0 0 0 6 8c0 7-3 9-3 9h14" />
                      <path d="M18 8a6 6 0 0 0-9.33-5" />
                      <line x1="1" y1="1" x2="23" y2="23" />
                    </>
                  ) : (
                    <>
                      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
                      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                    </>
                  )}
                </svg>
                <span className="font-medium">
                  {isMuted ? "Unmute notifications" : "Mute notification"}
                </span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                setModal("theme");
              }}
              className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-[var(--chat-text)] transition hover:bg-[var(--chat-surface-hover)]"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-4 w-4 text-[var(--chat-accent-soft)]"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="13.5" cy="6.5" r="0.5" fill="currentColor" />
                <circle cx="17.5" cy="10.5" r="0.5" fill="currentColor" />
                <circle cx="8.5" cy="7.5" r="0.5" fill="currentColor" />
                <circle cx="6.5" cy="12.5" r="0.5" fill="currentColor" />
                <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z" />
              </svg>
              <span className="font-medium">Chat theme</span>
            </button>

            {onToggleArchive && (
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onToggleArchive();
                }}
                className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-[var(--chat-text)] transition hover:bg-[var(--chat-surface-hover)]"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="h-4 w-4 text-[var(--chat-accent-soft)]"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <polyline points="21 8 21 21 3 21 3 8" />
                  <rect x="1" y="3" width="22" height="5" />
                  <line x1="10" y1="12" x2="14" y2="12" />
                </svg>
                <span className="font-medium">
                  {isArchived ? "Unarchive chat" : "Archive chat"}
                </span>
              </button>
            )}

            {(onClearChat || (!isSelfChat && onDeleteChat)) && (
              <>
                <div className="my-1 border-t border-[var(--chat-border)]" />

                {onClearChat && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onClearChat();
                    }}
                    className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-[var(--chat-text)] transition hover:bg-[var(--chat-surface-hover)]"
                  >
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      className="h-4 w-4 text-[var(--chat-accent-soft)]"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M3 6h18" />
                      <path d="M8 6V4h8v2" />
                      <path d="m10 11 4 4" />
                      <path d="m14 11-4 4" />
                      <path d="M5 6l1 14a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-14" />
                    </svg>
                    <span className="font-medium">
                      {isSelfChat ? "Clear messages" : "Clear chat"}
                    </span>
                  </button>
                )}

                {!isSelfChat && onDeleteChat && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onDeleteChat();
                    }}
                    className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-[#E5484D] transition hover:bg-red-500/15"
                  >
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      className="h-4 w-4"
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
                    <span className="font-semibold">Delete chat</span>
                  </button>
                )}
              </>
            )}

            {!isSelfChat && (
              <>
                <div className="my-1 border-t border-[var(--chat-border)]" />

                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    if (isBlocked) {
                      onToggleBlock();
                    } else {
                      setModal("block");
                    }
                  }}
                  className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-[#E5484D] transition hover:bg-red-500/15"
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    className="h-4 w-4"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <circle cx="12" cy="12" r="10" />
                    <line x1="4.93" y1="4.93" x2="19.07" y2="19.07" />
                  </svg>
                  <span className="font-semibold">
                    {isBlocked ? "Unblock" : "Block"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setReportDetails("");
                    setReportBlockAndClear(true);
                    setModal("report");
                  }}
                  className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-[#E5484D] transition hover:bg-red-500/15"
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    className="h-4 w-4"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" />
                    <line x1="4" y1="22" x2="4" y2="15" />
                  </svg>
                  <span className="font-semibold">Report</span>
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {/* Portal Theme & Report modals outside <header>'s backdrop-blur containing block */}
      {modalPortalNode &&
        modal === "theme" &&
        createPortal(
          <div
            onClick={() => setModal(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="auth-fade-up flex max-h-[84dvh] w-full max-w-sm flex-col overflow-hidden rounded-3xl border border-[var(--chat-border)] bg-[var(--chat-modal-bg)] p-6 text-[var(--chat-text)] shadow-2xl"
            >
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-bold text-[var(--chat-text)]">
                    Chat Theme
                  </h2>
                  <p className="text-xs text-[var(--chat-text-muted)]">
                    Choose a wallpaper glow for {contactName}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setModal(null)}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--chat-surface)] text-[var(--chat-text-muted)] hover:bg-[var(--chat-surface-hover)] hover:text-[var(--chat-text)]"
                >
                  ✕
                </button>
              </div>

              <div className="grid grid-cols-1 gap-2 overflow-y-auto pr-1">
                {CHAT_THEMES.map((theme) => {
                  const selected = theme.id === activeThemeId;
                  return (
                    <button
                      key={theme.id}
                      type="button"
                      onClick={() => {
                        onSelectTheme(theme.id);
                        setModal(null);
                      }}
                      className={`flex items-center justify-between rounded-2xl border p-3 text-left transition ${
                        selected
                          ? "border-[var(--chat-accent-soft)] bg-[var(--chat-surface-strong)]"
                          : "border-[var(--chat-border)] bg-[var(--chat-surface)] hover:bg-[var(--chat-surface-hover)]"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className={`h-8 w-8 rounded-full bg-gradient-to-br ${theme.swatch} ring-2 ring-black/15`}
                        />
                        <span className="text-sm font-semibold text-[var(--chat-text)]">
                          {theme.name}
                        </span>
                      </div>
                      {selected && (
                        <span className="rounded-full bg-[var(--chat-pill-bg)] px-2.5 py-0.5 text-[10px] font-bold text-[var(--chat-pill-text)]">
                          Active
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>,
          modalPortalNode
        )}

      {modalPortalNode &&
        modal === "block" &&
        createPortal(
          <div
            onClick={() => setModal(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="auth-fade-up w-full max-w-sm rounded-3xl border border-[var(--chat-border)] bg-[var(--chat-modal-bg)] p-6 text-[var(--chat-text)] shadow-2xl"
            >
              <h2 className="text-lg font-bold text-[var(--chat-text)]">
                Block {contactName}?
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-[var(--chat-text-muted)]">
                Blocked contacts will no longer be able to call you or send you
                messages, and they won&apos;t see your profile photo, About, or
                online status.
              </p>

              <div className="mt-5 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setModal(null)}
                  className="rounded-full px-4 py-2 text-xs font-semibold text-[var(--chat-text-muted)] hover:bg-[var(--chat-surface-hover)]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onToggleBlock();
                    setModal(null);
                  }}
                  className="rounded-full bg-[#E5484D] px-5 py-2 text-xs font-bold text-white transition hover:opacity-90"
                >
                  Block
                </button>
              </div>
            </div>
          </div>,
          modalPortalNode
        )}

      {modalPortalNode &&
        modal === "report" &&
        createPortal(
          <div
            onClick={() => !submittingReport && setModal(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
          >
            <form
              onClick={(e) => e.stopPropagation()}
              onSubmit={async (e) => {
                e.preventDefault();
                setSubmittingReport(true);
                try {
                  await onReportSubmit({
                    reason: reportReason,
                    details: reportDetails.trim(),
                    blockAndClear: reportBlockAndClear,
                  });
                  setModal(null);
                } finally {
                  setSubmittingReport(false);
                }
              }}
              className="auth-fade-up w-full max-w-sm rounded-3xl border border-[var(--chat-border)] bg-[var(--chat-modal-bg)] p-6 text-[var(--chat-text)] shadow-2xl"
            >
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-bold text-[var(--chat-text)]">
                    Report {contactName}?
                  </h2>
                  <p className="text-xs text-[var(--chat-text-muted)]">
                    This report helps keep Hiee! safe.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={submittingReport}
                  onClick={() => setModal(null)}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--chat-surface)] text-[var(--chat-text-muted)] hover:bg-[var(--chat-surface-hover)] hover:text-[var(--chat-text)]"
                >
                  ✕
                </button>
              </div>

              <div className="space-y-2">
                {REPORT_REASONS.map((reason) => (
                  <label
                    key={reason}
                    className={`flex cursor-pointer items-center gap-3 rounded-2xl border px-3.5 py-2.5 text-xs font-medium transition ${
                      reportReason === reason
                        ? "border-[var(--chat-accent-soft)] bg-[var(--chat-surface-strong)] text-[var(--chat-text)]"
                        : "border-[var(--chat-border)] bg-[var(--chat-surface)] text-[var(--chat-text-muted)]"
                    }`}
                  >
                    <input
                      type="radio"
                      name="reportReason"
                      value={reason}
                      checked={reportReason === reason}
                      onChange={() => setReportReason(reason)}
                      className="accent-[var(--chat-accent)]"
                    />
                    <span>{reason}</span>
                  </label>
                ))}
              </div>

              <textarea
                rows={2}
                maxLength={500}
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                placeholder="Optional details..."
                className="mt-3 w-full resize-none rounded-2xl border border-[var(--chat-border)] bg-[var(--chat-input-bg)] px-3.5 py-2 text-xs text-[var(--chat-text)] outline-none placeholder:text-[var(--chat-text-faint)] focus:border-[var(--chat-accent)]"
              />

              <label className="mt-3 flex cursor-pointer items-start gap-2.5 rounded-2xl border border-[var(--chat-border)] bg-[var(--chat-surface)] px-3.5 py-2.5 text-xs">
                <input
                  type="checkbox"
                  checked={reportBlockAndClear}
                  onChange={(e) => setReportBlockAndClear(e.target.checked)}
                  className="mt-0.5 accent-[#E5484D]"
                />
                <span>
                  <span className="block font-bold text-[var(--chat-text)]">
                    Block contact and clear chat
                  </span>
                  <span className="block text-[11px] text-[var(--chat-text-muted)]">
                    Hides your DP &amp; About and stops new messages and calls
                  </span>
                </span>
              </label>

              <div className="mt-5 flex justify-end gap-2.5">
                <button
                  type="button"
                  disabled={submittingReport}
                  onClick={() => setModal(null)}
                  className="rounded-full px-4 py-2 text-xs font-semibold text-[var(--chat-text-muted)] hover:bg-[var(--chat-surface-hover)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingReport}
                  className="rounded-full bg-[#E5484D] px-5 py-2 text-xs font-bold text-white transition hover:opacity-90 disabled:opacity-50"
                >
                  {submittingReport
                    ? "Submitting..."
                    : reportBlockAndClear
                      ? "Report & Block"
                      : "Report"}
                </button>
              </div>
            </form>
          </div>,
          modalPortalNode
        )}
    </>
  );
}
