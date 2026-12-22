"use client";

import { useState } from "react";
import { AvatarContent } from "@/components/chat/user-avatar";
import { getAvatarGradient } from "@/lib/chat/avatar";
import type { SerializedThread } from "@/lib/chat/server";

export interface CallLogEntry {
  id: string;
  peerId: string;
  threadId: string;
  name: string;
  handle: string;
  initials: string;
  avatarBg: string;
  avatarUrl?: string | null;
  direction: "incoming" | "outgoing" | "missed";
  callType: "audio" | "video";
  timeLabel: string;
}

interface ChatCallsPanelProps {
  currentUserId: string;
  threads: SerializedThread[];
  onlineUserIds: Set<string>;
  callLogs: CallLogEntry[];
  onStartCall: (thread: SerializedThread, type: "audio" | "video") => void;
  showMobileDetail: boolean;
  onSetShowMobileDetail: (show: boolean) => void;
}

export function ChatCallsPanel({
  currentUserId,
  threads,
  onlineUserIds,
  callLogs,
  onStartCall,
  showMobileDetail,
  onSetShowMobileDetail,
}: ChatCallsPanelProps) {
  const directThreads = threads.filter((t) => !t.isSelf);
  const [filter, setFilter] = useState<"all" | "missed">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedPeerId, setSelectedPeerId] = useState<string | null>(
    () => directThreads[0]?.peerId ?? null
  );
  const [linkCopied, setLinkCopied] = useState(false);

  // Merge logged calls with remaining direct contacts when viewing "all"
  const loggedPeerIds = new Set(callLogs.map((c) => c.peerId));
  const mergedEntries: Array<
    CallLogEntry & { isCallableContact?: boolean; thread?: SerializedThread }
  > = [
      ...callLogs.map((entry) => {
        const matchedThread = directThreads.find(
          (t) => t.peerId === entry.peerId || t.id === entry.threadId
        );
        return {
          ...entry,
          avatarUrl: matchedThread?.avatarUrl ?? entry.avatarUrl ?? null,
          thread: matchedThread,
        };
      }),
      ...(filter === "all"
        ? directThreads
          .filter((t) => !loggedPeerIds.has(t.peerId))
          .map((t) => ({
            id: `contact-${t.id}`,
            peerId: t.peerId,
            threadId: t.id,
            name: t.name,
            handle: t.handle,
            initials: t.initials,
            avatarBg: t.avatarBg || getAvatarGradient(t.peerId),
            avatarUrl: t.avatarUrl ?? null,
            direction: "outgoing" as const,
            callType: "video" as const,
            timeLabel: onlineUserIds.has(t.peerId) ? "Online" : t.handle,
            isCallableContact: true,
            thread: t,
          }))
        : []),
    ];

  const q = searchQuery.trim().toLowerCase();
  const visibleEntries = mergedEntries.filter((item) => {
    if (filter === "missed" && item.direction !== "missed") return false;
    if (!q) return true;
    return (
      item.name.toLowerCase().includes(q) ||
      item.handle.toLowerCase().includes(q) ||
      item.timeLabel.toLowerCase().includes(q)
    );
  });

  const frequentContacts = directThreads.slice(0, 4);
  const pickedThread =
    directThreads.find((t) => t.peerId === selectedPeerId) ??
    directThreads[0] ??
    null;

  async function handleCopyCallLink() {
    const roomId = pickedThread?.id ?? currentUserId;
    const url =
      typeof window !== "undefined"
        ? `${window.location.origin}/chat?call=${encodeURIComponent(roomId)}`
        : `/chat?call=${encodeURIComponent(roomId)}`;

    try {
      await navigator.clipboard.writeText(url);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2400);
    } catch {
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2400);
    }
  }

  return (
    <>
      {/* Column 2: Calls List Card */}
      <section
        className={`relative flex h-full w-full shrink-0 flex-col overflow-hidden bg-[var(--chat-panel-bg,var(--chat-bg))] shadow-[0_12px_32px_rgba(35,34,52,0.06)] md:w-[256px] md:rounded-[26px] lg:w-[295px] xl:w-[345px] ${showMobileDetail ? "hidden md:flex" : "flex"
          }`}
      >
        {/* Header Row: "Calls" + All / Missed pills */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-5 pb-3 sm:px-5">
          <h1 className="text-[22px] font-bold tracking-tight text-[var(--chat-text)]">
            Calls
          </h1>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setFilter("all")}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${filter === "all"
                ? "bg-[var(--chat-active-row)] text-[var(--chat-text)] shadow-xs"
                : "bg-[var(--chat-surface)] text-[var(--chat-text-muted)] hover:bg-[var(--chat-surface-hover)] hover:text-[var(--chat-text)]"
                }`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setFilter("missed")}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${filter === "missed"
                ? "bg-[var(--chat-active-row)] text-[var(--chat-text)] shadow-xs"
                : "bg-[var(--chat-surface)] text-[var(--chat-text-muted)] hover:bg-[var(--chat-surface-hover)] hover:text-[var(--chat-text)]"
                }`}
            >
              Missed
            </button>
          </div>
        </div>

        {/* Search Calls Input Pill */}
        <div className="px-4 pb-3.5">
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search calls"
            aria-label="Search calls"
            className="w-full rounded-full bg-[var(--chat-input-bg)] px-4 py-2.5 text-sm text-[var(--chat-text)] outline-none transition placeholder:text-[var(--chat-text-faint)] focus:ring-2 focus:ring-[var(--chat-accent)]/25"
          />
        </div>

        {/* Scrollable Call List */}
        <div className="flex-1 space-y-1.5 overflow-y-auto px-3.5 pb-24 md:pb-5">
          {visibleEntries.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-4 py-14 text-center">
              <p className="text-sm font-semibold text-[var(--chat-text)]">
                {filter === "missed"
                  ? "No missed calls"
                  : "No calls match your search"}
              </p>
              <p className="mt-1 text-xs text-[var(--chat-text-muted)]">
                {filter === "missed"
                  ? "Your missed voice and video calls will show up here."
                  : "Try a different name or start a new call."}
              </p>
            </div>
          ) : (
            visibleEntries.map((entry) => {
              const isMissed = entry.direction === "missed";
              const isSelected = selectedPeerId === entry.peerId;
              const subtitleText = entry.isCallableContact
                ? entry.timeLabel
                : `${entry.direction === "incoming"
                  ? "Incoming"
                  : entry.direction === "missed"
                    ? "Missed"
                    : "Outgoing"
                } · ${entry.timeLabel}`;

              return (
                <div
                  key={entry.id}
                  onClick={() => {
                    setSelectedPeerId(entry.peerId);
                    onSetShowMobileDetail(true);
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelectedPeerId(entry.peerId);
                      onSetShowMobileDetail(true);
                    }
                  }}
                  className={`flex cursor-pointer items-center justify-between gap-3 rounded-2xl px-2.5 py-2.5 transition ${isSelected
                    ? "bg-[var(--chat-active-row)]"
                    : "hover:bg-[var(--chat-surface-hover)]"
                    }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${entry.avatarBg} text-xs font-bold text-[#232234]`}
                    >
                      <AvatarContent
                        avatarUrl={entry.avatarUrl}
                        name={entry.name}
                        initials={entry.initials}
                      />
                    </div>
                    <div className="min-w-0">
                      <p
                        className={`truncate text-sm font-bold ${isMissed
                          ? "text-[#9B472B]"
                          : "text-[var(--chat-text)]"
                          }`}
                      >
                        {entry.name}
                      </p>
                      <p
                        className={`truncate text-xs ${isMissed
                          ? "font-medium text-[#9B472B]"
                          : "text-[var(--chat-text-muted)]"
                          }`}
                      >
                        {subtitleText}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    aria-label={`${entry.callType === "video" ? "Video" : "Voice"
                      } call ${entry.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedPeerId(entry.peerId);
                      if (entry.thread) {
                        onStartCall(entry.thread, entry.callType);
                      }
                    }}
                    disabled={!entry.thread}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--chat-active-row)] text-[var(--chat-text)] transition hover:bg-[var(--chat-accent)] hover:text-white disabled:opacity-45"
                  >
                    {entry.callType === "video" ? (
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 24 24"
                        className="h-4 w-4"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.9"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <polygon points="23 7 16 12 23 17 23 7" />
                        <rect
                          x="1"
                          y="5"
                          width="15"
                          height="14"
                          rx="2"
                          ry="2"
                        />
                      </svg>
                    ) : (
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 24 24"
                        className="h-4 w-4"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.9"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z" />
                      </svg>
                    )}
                  </button>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Column 3: Start a Call Card */}
      <section
        className={`relative flex h-full min-w-0 flex-1 flex-col overflow-y-auto bg-[var(--chat-panel-bg,var(--chat-bg))] p-6 shadow-[0_12px_32px_rgba(35,34,52,0.06)] md:rounded-[26px] md:p-8 ${showMobileDetail ? "flex" : "hidden md:flex"
          }`}
      >
        {/* Mobile Back Header */}
        <div className="mb-4 flex items-center gap-2 md:hidden">
          <button
            type="button"
            onClick={() => onSetShowMobileDetail(false)}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--chat-surface)] text-[var(--chat-text)] transition hover:bg-[var(--chat-surface-hover)]"
            aria-label="Back to calls"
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
              <polyline points="15 18 9 12 15 6" />
            </svg>
          </button>
          <span className="text-sm font-semibold text-[var(--chat-text-muted)]">
            Calls
          </span>
        </div>

        <div className="max-w-xl">
          <h2 className="text-2xl font-bold tracking-tight text-[var(--chat-text)]">
            Start a call
          </h2>
          <p className="mt-1.5 text-sm text-[var(--chat-text-muted)]">
            Pick someone you talk to often.
          </p>

          {/* Frequent Contacts Row */}
          {frequentContacts.length > 0 ? (
            <div className="mt-6 flex flex-wrap items-start gap-5">
              {frequentContacts.map((contact) => {
                const selected = pickedThread?.peerId === contact.peerId;
                const firstName = contact.name.split(" ")[0] || contact.name;
                return (
                  <button
                    key={contact.id}
                    type="button"
                    onClick={() => setSelectedPeerId(contact.peerId)}
                    className="group flex flex-col items-center gap-2 text-center focus:outline-none"
                  >
                    <div
                      className={`flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br ${contact.avatarBg || getAvatarGradient(contact.peerId)
                        } text-sm font-bold text-[#232234] transition ${selected
                          ? "ring-2 ring-[var(--chat-accent)] ring-offset-2 ring-offset-[var(--chat-panel-bg,var(--chat-bg))]"
                          : "group-hover:scale-105"
                        }`}
                    >
                      <AvatarContent
                        avatarUrl={contact.avatarUrl}
                        name={contact.name}
                        initials={contact.initials}
                      />
                    </div>
                    <span
                      className={`max-w-16 truncate text-xs ${selected
                        ? "font-bold text-[var(--chat-text)]"
                        : "font-medium text-[var(--chat-text-muted)]"
                        }`}
                    >
                      {firstName}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="mt-6 text-xs text-[var(--chat-text-muted)]">
              Add contacts from the People tab to start voice or video calls.
            </p>
          )}

          {/* Selected Contact Hint + Voice / Video Action Pills */}
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={!pickedThread}
              onClick={() => {
                if (pickedThread) onStartCall(pickedThread, "audio");
              }}
              className="inline-flex items-center gap-2 rounded-full bg-[var(--chat-surface)] px-5 py-2.5 text-sm font-semibold text-[var(--chat-text)] transition hover:bg-[var(--chat-surface-hover)] disabled:opacity-50"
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
                <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z" />
              </svg>
              <span>Voice call</span>
            </button>

            <button
              type="button"
              disabled={!pickedThread}
              onClick={() => {
                if (pickedThread) onStartCall(pickedThread, "video");
              }}
              className="inline-flex items-center gap-2 rounded-full bg-[var(--chat-accent)] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[var(--chat-accent-hover)] disabled:opacity-50"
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
                <polygon points="23 7 16 12 23 17 23 7" />
                <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
              </svg>
              <span>Video call</span>
            </button>
          </div>

          {/* Create a Call Link Card */}
          <button
            type="button"
            onClick={() => void handleCopyCallLink()}
            className="mt-7 w-full rounded-2xl bg-[var(--chat-card-olive,rgba(232,235,204,0.85))] px-5 py-4 text-left transition hover:brightness-[0.98]"
          >
            <p className="text-sm font-bold text-[var(--chat-text)]">
              Create a call link
            </p>
            <p className="mt-1 text-xs text-[var(--chat-text-muted)]">
              {linkCopied
                ? "Call link copied! Share it with anyone to invite them."
                : "Share a link so anyone can join your call."}
            </p>
          </button>
        </div>
      </section>
    </>
  );
}
