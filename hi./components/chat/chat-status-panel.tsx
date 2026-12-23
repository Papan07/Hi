"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import type { AuthUser } from "@/components/auth-portal";
import {
  AddStatusDesktop,
  AddStatusMobileFlow,
  type PostedStatusItem,
} from "@/components/chat/add-status-views";
import { AvatarContent } from "@/components/chat/user-avatar";
import type { SerializedThread } from "@/lib/chat/server";

interface ChatStatusPanelProps {
  user: AuthUser;
  myNote: string;
  threads: SerializedThread[];
  myStatuses: PostedStatusItem[];
  peerStatuses: Record<string, PostedStatusItem[]>;
  onStatusCreated: (status: PostedStatusItem) => void;
  onStatusDeleted: (statusId: string) => void;
  onMarkStatusViewed: (peerUserId: string, statusId: string) => void;
  onRefreshStatuses: () => void;
  mobileAddStep: "gallery" | "text" | "camera" | null;
  onSetMobileAddStep: (step: "gallery" | "text" | "camera" | null) => void;
  onEditMyStatus: () => void;
  onUpdateMyStatusQuick: (nextNote: string) => Promise<void>;
  onReplyToStatus: (thread: SerializedThread, replyText: string) => Promise<void>;
  onOpenChatThread: (threadId: string) => void;
  showMobileViewer: boolean;
  onSetShowMobileViewer: (show: boolean) => void;
}

const STORY_GRADIENTS = [
  "linear-gradient(150deg, #6E5278 0%, #9E6870 46%, #DB9B77 100%)",
  "linear-gradient(150deg, #3D4E7A 0%, #5B6B9B 48%, #9BB3D8 100%)",
  "linear-gradient(150deg, #2D5248 0%, #4E7B6D 48%, #B2C9A8 100%)",
  "linear-gradient(150deg, #5A355B 0%, #8E4F71 48%, #E2A28D 100%)",
] as const;

function getStoryGradient(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return STORY_GRADIENTS[hash % STORY_GRADIENTS.length];
}

export function ChatStatusPanel({
  user,
  myNote,
  threads,
  myStatuses,
  peerStatuses,
  onStatusCreated,
  onStatusDeleted,
  onMarkStatusViewed,
  onRefreshStatuses,
  mobileAddStep,
  onSetMobileAddStep,
  onUpdateMyStatusQuick,
  onReplyToStatus,
  onOpenChatThread,
  showMobileViewer,
  onSetShowMobileViewer,
}: ChatStatusPanelProps) {
  const directThreads = threads.filter((t) => !t.isSelf);
  const isClient = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );

  function formatLocalStatusTime(createdAt: number, fallback: string): string {
    if (!isClient || !createdAt || createdAt <= 0) return fallback;
    const d = new Date(createdAt);
    if (Number.isNaN(d.getTime())) return fallback;
    return d.toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit",
    });
  }

  const [selectedKey, setSelectedKey] = useState<string>("self");
  const [hasActivatedPeerViewer, setHasActivatedPeerViewer] = useState(false);
  const [slideIndex, setSlideIndex] = useState(0);
  const [replyText, setReplyText] = useState("");
  const [sendingReply, setSendingReply] = useState(false);
  const [replyNotice, setReplyNotice] = useState<string | null>(null);
  const [deletingStatus, setDeletingStatus] = useState(false);

  const [isAddingDesktop, setIsAddingDesktop] = useState(false);

  useEffect(() => {
    onRefreshStatuses();
  }, [onRefreshStatuses]);

  const selectedThread =
    selectedKey === "self"
      ? null
      : directThreads.find((t) => t.id === selectedKey) ?? null;

  const isViewingSelf = !selectedThread;

  // Separate contacts into:
  // 1. Recent Updates: active 24h status with at least 1 unseen slide
  // 2. Viewed: active 24h status where all slides have been seen
  // 3. Contacts without active 24h status updates
  const recentThreads = directThreads
    .filter((t) => {
      const items = peerStatuses[t.peerId] ?? [];
      return items.length > 0 && items.some((s) => !s.viewedByMe);
    })
    .sort((a, b) => {
      const aLatest = peerStatuses[a.peerId]?.[0]?.createdAt ?? 0;
      const bLatest = peerStatuses[b.peerId]?.[0]?.createdAt ?? 0;
      return bLatest - aLatest;
    });

  const viewedThreads = directThreads
    .filter((t) => {
      const items = peerStatuses[t.peerId] ?? [];
      return items.length > 0 && items.every((s) => s.viewedByMe);
    })
    .sort((a, b) => {
      const aLatest = peerStatuses[a.peerId]?.[0]?.createdAt ?? 0;
      const bLatest = peerStatuses[b.peerId]?.[0]?.createdAt ?? 0;
      return bLatest - aLatest;
    });

  const idleThreads = directThreads.filter(
    (t) => (peerStatuses[t.peerId]?.length ?? 0) === 0
  );

  // Build chronological slides (oldest -> newest) for viewer
  const orderedMyStatuses = [...myStatuses].sort(
    (a, b) => a.createdAt - b.createdAt
  );
  const selfSlides: PostedStatusItem[] =
    orderedMyStatuses.length > 0
      ? orderedMyStatuses
      : [
          {
            id: "self-note",
            kind: "text",
            text: myNote || "Available to chat ✨",
            bgStyle: STORY_GRADIENTS[0],
            audience: "My contacts",
            createdAt: 0,
            timeLabel: "Active status",
            viewedByMe: true,
          },
        ];

  const peerRealSlides = selectedThread
    ? [...(peerStatuses[selectedThread.peerId] ?? [])].sort(
        (a, b) => a.createdAt - b.createdAt
      )
    : [];

  const peerSlides: PostedStatusItem[] = selectedThread
    ? peerRealSlides.length > 0
      ? peerRealSlides
      : [
          {
            id: `${selectedThread.id}-note`,
            kind: "text",
            text:
              selectedThread.noteText ||
              `${selectedThread.name} hasn't posted a status yet.`,
            bgStyle: getStoryGradient(selectedThread.id),
            audience: "My contacts",
            createdAt: 0,
            timeLabel: selectedThread.lastMessageTime || "Recently",
            viewedByMe: true,
          },
        ]
    : selfSlides;

  const slides = isViewingSelf ? selfSlides : peerSlides;
  const safeSlideIdx = Math.min(slideIndex, Math.max(0, slides.length - 1));
  const activeSlide = slides[safeSlideIdx] ?? slides[0];
  const viewerName = isViewingSelf ? "My status" : selectedThread.name;
  const viewerInitials = isViewingSelf
    ? user.name.slice(0, 2).toUpperCase()
    : selectedThread.initials;
  const viewerAvatarBg = isViewingSelf
    ? "from-[#D6E0EF] via-[#E4E9E6] to-[#EAECC9]"
    : selectedThread.avatarBg;
  const viewerTime = activeSlide
    ? formatLocalStatusTime(activeSlide.createdAt, activeSlide.timeLabel)
    : "Recently";
  const storyBg = activeSlide?.bgStyle || STORY_GRADIENTS[0];

  // Mark the currently displayed real peer status slide as seen
  useEffect(() => {
    if (isViewingSelf || !selectedThread || !activeSlide) return;
    if (activeSlide.id.endsWith("-note") || activeSlide.viewedByMe) return;
    const viewerIsOpen = showMobileViewer || hasActivatedPeerViewer;
    if (!viewerIsOpen) return;

    onMarkStatusViewed(selectedThread.peerId, activeSlide.id);
  }, [
    activeSlide,
    hasActivatedPeerViewer,
    isViewingSelf,
    onMarkStatusViewed,
    selectedThread,
    showMobileViewer,
  ]);

  function handleSelectStatus(threadId: string) {
    setIsAddingDesktop(false);
    setSelectedKey(threadId);
    if (threadId === "self") {
      setHasActivatedPeerViewer(false);
      setSlideIndex(0);
    } else {
      setHasActivatedPeerViewer(true);
      const t = directThreads.find((item) => item.id === threadId);
      const ordered = t
        ? [...(peerStatuses[t.peerId] ?? [])].sort(
            (a, b) => a.createdAt - b.createdAt
          )
        : [];
      const firstUnseen = ordered.findIndex((s) => !s.viewedByMe);
      setSlideIndex(firstUnseen >= 0 ? firstUnseen : 0);
    }
    setReplyText("");
    setReplyNotice(null);
    onSetShowMobileViewer(true);
  }

  function handleAdvanceSlide(delta: 1 | -1) {
    if (slides.length <= 1) {
      if (delta === 1 && showMobileViewer) {
        onSetShowMobileViewer(false);
      }
      return;
    }
    const nextIdx = safeSlideIdx + delta;
    if (nextIdx < 0) {
      setSlideIndex(0);
      return;
    }
    if (nextIdx >= slides.length) {
      if (showMobileViewer) {
        onSetShowMobileViewer(false);
      } else {
        setSlideIndex(0);
      }
      return;
    }
    setSlideIndex(nextIdx);
  }

  function handleOpenAddStatus() {
    setSelectedKey("self");
    setHasActivatedPeerViewer(false);
    setIsAddingDesktop(true);
    onSetMobileAddStep("gallery");
  }

  async function handlePublishStatus(item: PostedStatusItem) {
    const res = await fetch("/api/chat/statuses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: item.kind,
        text: item.text,
        caption: item.caption,
        mediaUrl: item.mediaUrl,
        bgStyle: item.bgStyle,
        fontClass: item.fontClass,
        audience: item.audience,
      }),
    });

    const data = (await res.json().catch(() => ({}))) as {
      status?: PostedStatusItem;
      error?: string;
    };

    if (!res.ok || !data.status) {
      throw new Error(data.error || "Failed to post status.");
    }

    const saved = data.status;
    onStatusCreated(saved);
    const noteSummary =
      saved.caption?.trim() || saved.text?.trim() || "Shared a status update";
    await onUpdateMyStatusQuick(noteSummary.slice(0, 60));
    setSelectedKey("self");
    setHasActivatedPeerViewer(false);
    setSlideIndex(0);
    setIsAddingDesktop(false);
    onSetMobileAddStep(null);
  }

  async function handleDeleteMyStatus(statusId: string) {
    if (deletingStatus || statusId === "self-note") return;
    setDeletingStatus(true);
    try {
      const res = await fetch(
        `/api/chat/statuses?id=${encodeURIComponent(statusId)}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        onStatusDeleted(statusId);
        setSlideIndex(0);
      }
    } finally {
      setDeletingStatus(false);
    }
  }

  async function handleSubmitReply(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = replyText.trim();
    if (!trimmed || sendingReply) return;

    setSendingReply(true);
    setReplyNotice(null);
    try {
      if (isViewingSelf) {
        await handlePublishStatus({
          id: "quick",
          kind: "text",
          text: trimmed,
          bgStyle: STORY_GRADIENTS[0],
          audience: "My contacts",
          createdAt: Date.now(),
          timeLabel: "Just now",
        });
        setReplyText("");
        setReplyNotice("Status updated ✓");
      } else {
        await onReplyToStatus(selectedThread, trimmed);
        setReplyText("");
        setReplyNotice(`Sent to ${selectedThread.name} ✓`);
      }
    } finally {
      setSendingReply(false);
    }
  }

  const latestMyStatus = myStatuses[0] ?? null;

  return (
    <>
      {/* Middle Column: Status List Card */}
      <section
        className={`relative flex h-full w-full shrink-0 flex-col overflow-hidden bg-[var(--chat-bg)] shadow-[0_12px_32px_rgba(35,34,52,0.06)] md:w-[240px] md:rounded-[26px] md:bg-[var(--chat-panel-bg,var(--chat-bg))] lg:w-[270px] xl:w-[300px] ${
          showMobileViewer ? "hidden md:flex" : "flex"
        }`}
      >
        {/* Header: "Status" + mobile top-right camera button */}
        <div className="flex items-center justify-between px-5 pt-4 pb-3.5 md:pt-5 md:pb-3">
          <h1 className="text-[26px] font-extrabold tracking-tight text-[var(--chat-text)] md:text-2xl">
            Status
          </h1>

          <button
            type="button"
            onClick={() => onSetMobileAddStep("camera")}
            aria-label="Add camera status"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--chat-header-btn-bg,#FFFFFF)] text-[var(--chat-text)] shadow-xs transition hover:opacity-90 md:hidden"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
              <circle cx="12" cy="13" r="4" />
            </svg>
          </button>
        </div>

        {/* Rounded White Card Body on Mobile */}
        <div className="flex min-h-0 flex-1 flex-col rounded-t-[26px] bg-[var(--chat-panel-bg,#FFFFFF)] pt-3 md:rounded-none md:bg-transparent md:pt-0">
          {/* My status Row */}
          <div className="px-4 pb-3">
            <div
              className={`flex items-center justify-between gap-2.5 rounded-2xl px-1.5 py-2 transition md:px-2.5 ${
                isAddingDesktop ? "md:bg-[var(--chat-surface-strong)]" : ""
              }`}
            >
              <div className="flex min-w-0 flex-1 items-center gap-3.5 md:gap-3">
                <div
                  className={`relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#D6E0EF] via-[#E4E9E6] to-[#EAECC9] text-sm font-bold text-[#232234] md:h-11 md:w-11 md:text-xs ${
                    myStatuses.length > 0
                      ? "ring-[2.5px] ring-[#25D366] ring-offset-2 ring-offset-[var(--chat-panel-bg,#FFFFFF)]"
                      : ""
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (
                        myStatuses.length === 0 &&
                        typeof window !== "undefined" &&
                        window.innerWidth < 768
                      ) {
                        onSetMobileAddStep("gallery");
                      } else {
                        handleSelectStatus("self");
                      }
                    }}
                    className="flex h-full w-full items-center justify-center overflow-hidden rounded-full"
                    aria-label="View my status"
                  >
                    {user.avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={user.avatarUrl}
                        alt={user.name}
                        className="h-full w-full rounded-full object-cover"
                      />
                    ) : (
                      user.name.slice(0, 2).toUpperCase()
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSetMobileAddStep("gallery");
                    }}
                    aria-label="Add new status"
                    className="absolute -right-0.5 -bottom-0.5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-[var(--chat-panel-bg,#FFFFFF)] bg-[#36558F] text-xs font-bold text-white md:hidden"
                  >
                    +
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (
                      myStatuses.length === 0 &&
                      typeof window !== "undefined" &&
                      window.innerWidth < 768
                    ) {
                      onSetMobileAddStep("gallery");
                    } else {
                      handleSelectStatus("self");
                    }
                  }}
                  className="min-w-0 flex-1 text-left"
                >
                  <p className="truncate text-[15px] font-bold text-[var(--chat-text)] md:text-sm">
                    My status
                  </p>
                  <p className="truncate text-xs text-[var(--chat-text-muted)]">
                    {isAddingDesktop
                      ? "Adding a new update"
                      : latestMyStatus
                        ? `${myStatuses.length} update${myStatuses.length > 1 ? "s" : ""} · ${formatLocalStatusTime(latestMyStatus.createdAt, latestMyStatus.timeLabel)}`
                        : myNote || "Tap to add a status update"}
                  </p>
                </button>
              </div>

              <button
                type="button"
                onClick={handleOpenAddStatus}
                aria-label="Add status update"
                title="Add status"
                className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--chat-surface-strong)] text-lg font-medium text-[var(--chat-accent)] transition hover:opacity-85 md:flex"
              >
                +
              </button>
            </div>
          </div>

          {/* Scrollable Recent Updates, Viewed & Contacts */}
          <div className="flex-1 space-y-4 overflow-y-auto px-4 pb-28 md:pb-4">
            <div>
              <p className="px-1 pb-2 text-[11px] font-bold uppercase tracking-wider text-[var(--chat-text-muted)]">
                Recent Updates
              </p>

              {recentThreads.length === 0 ? (
                <p className="px-1 py-2 text-xs text-[var(--chat-text-muted)]">
                  {directThreads.length === 0
                    ? "Start chatting with someone in People to see their status updates."
                    : viewedThreads.length > 0
                      ? "All updates viewed."
                      : "No recent status updates yet."}
                </p>
              ) : (
                <div className="space-y-1.5 md:space-y-2">
                  {recentThreads.map((t) => {
                    const isSelected = !isAddingDesktop && selectedKey === t.id;
                    const peerItems = peerStatuses[t.peerId] ?? [];
                    const latestPeer = peerItems[0];
                    const unseenCount = peerItems.filter(
                      (s) => !s.viewedByMe
                    ).length;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => handleSelectStatus(t.id)}
                        className={`flex w-full items-center gap-3.5 rounded-2xl px-2 py-2.5 text-left transition md:gap-3 md:px-3 ${
                          isSelected
                            ? "md:bg-[var(--chat-surface-strong)]"
                            : "bg-transparent hover:bg-[var(--chat-surface)]/55 md:bg-[var(--chat-surface)]/55 md:hover:bg-[var(--chat-surface)]"
                        }`}
                      >
                        <div
                          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${t.avatarBg} text-sm font-bold text-[#232234] ring-[2.5px] ring-[#25D366] ring-offset-2 ring-offset-[var(--chat-panel-bg,#FFFFFF)] md:h-10 md:w-10 md:text-xs`}
                        >
                          <AvatarContent
                            avatarUrl={t.avatarUrl}
                            name={t.name}
                            initials={t.initials}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="truncate text-[15px] font-bold text-[var(--chat-text)] md:text-sm">
                              {t.name}
                            </p>
                            {unseenCount > 0 && (
                              <span className="h-2 w-2 shrink-0 rounded-full bg-[#25D366]" />
                            )}
                          </div>
                          <p className="truncate text-xs text-[var(--chat-text-muted)]">
                            {latestPeer
                              ? `${peerItems.length} update${peerItems.length > 1 ? "s" : ""} · ${formatLocalStatusTime(latestPeer.createdAt, latestPeer.timeLabel)}`
                              : "Recently"}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {viewedThreads.length > 0 && (
              <div>
                <p className="px-1 pb-2 text-[11px] font-bold uppercase tracking-wider text-[var(--chat-text-muted)]">
                  Viewed Updates
                </p>
                <div className="space-y-1.5 md:space-y-2">
                  {viewedThreads.map((t) => {
                    const isSelected = !isAddingDesktop && selectedKey === t.id;
                    const peerItems = peerStatuses[t.peerId] ?? [];
                    const latestPeer = peerItems[0];
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => handleSelectStatus(t.id)}
                        className={`flex w-full items-center gap-3.5 rounded-2xl px-2 py-2.5 text-left transition md:gap-3 md:px-3 ${
                          isSelected
                            ? "md:bg-[var(--chat-surface-strong)]"
                            : "bg-transparent hover:bg-[var(--chat-surface)]/55 md:bg-[var(--chat-surface)]/55 md:hover:bg-[var(--chat-surface)]"
                        }`}
                      >
                        <div
                          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${t.avatarBg} text-sm font-bold text-[#232234] ring-2 ring-[#9AA6B8]/65 ring-offset-2 ring-offset-[var(--chat-panel-bg,#FFFFFF)] md:h-10 md:w-10 md:text-xs`}
                        >
                          <AvatarContent
                            avatarUrl={t.avatarUrl}
                            name={t.name}
                            initials={t.initials}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[15px] font-bold text-[var(--chat-text)] md:text-sm">
                            {t.name}
                          </p>
                          <p className="truncate text-xs text-[var(--chat-text-muted)]">
                            {latestPeer
                              ? `Viewed · ${formatLocalStatusTime(latestPeer.createdAt, latestPeer.timeLabel)}`
                              : "Viewed"}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {idleThreads.length > 0 && (
              <div>
                <p className="px-1 pb-2 text-[11px] font-bold uppercase tracking-wider text-[var(--chat-text-faint)]">
                  Contacts
                </p>
                <div className="space-y-1 md:space-y-1.5">
                  {idleThreads.map((t) => {
                    const isSelected = !isAddingDesktop && selectedKey === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => handleSelectStatus(t.id)}
                        className={`flex w-full items-center gap-3.5 rounded-2xl px-2 py-2 text-left opacity-80 transition md:gap-3 md:px-3 ${
                          isSelected
                            ? "md:bg-[var(--chat-surface-strong)]"
                            : "hover:bg-[var(--chat-surface)]/45"
                        }`}
                      >
                        <div
                          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${t.avatarBg} text-sm font-bold text-[#232234] md:h-9 md:w-9 md:text-xs`}
                        >
                          <AvatarContent
                            avatarUrl={t.avatarUrl}
                            name={t.name}
                            initials={t.initials}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-[var(--chat-text)]">
                            {t.name}
                          </p>
                          <p className="truncate text-xs text-[var(--chat-text-faint)]">
                            No status updates
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Mobile Floating Pen + Camera Action Buttons */}
        {!mobileAddStep && (
          <div className="fixed right-4 bottom-[108px] z-30 flex flex-col items-center gap-3 md:hidden">
            <button
              type="button"
              onClick={() => onSetMobileAddStep("text")}
              aria-label="Create text status"
              className="flex h-11 w-11 items-center justify-center rounded-full bg-[#E6ECE9] text-[#232234] shadow-md transition active:scale-95"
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
                <path d="M12 20h9" />
                <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z" />
              </svg>
            </button>

            <button
              type="button"
              onClick={() => onSetMobileAddStep("gallery")}
              aria-label="Add photo or video status"
              className="flex h-14 w-14 items-center justify-center rounded-full bg-[#36558F] text-white shadow-[0_10px_24px_rgba(54,85,143,0.38)] transition active:scale-95"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-6 w-6"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                <circle cx="12" cy="13" r="4" />
              </svg>
            </button>
          </div>
        )}
      </section>

      {/* Right Column on Desktop: Add Status OR Status Viewer */}
      {isAddingDesktop ? (
        <AddStatusDesktop
          onCancel={() => setIsAddingDesktop(false)}
          onPublish={handlePublishStatus}
        />
      ) : (
        <section
          style={{
            background: activeSlide?.kind === "text" ? storyBg : "#15151E",
          }}
          className={`relative flex h-full flex-1 flex-col justify-between overflow-hidden p-4 text-white shadow-[0_14px_36px_rgba(35,34,52,0.14)] sm:p-6 md:rounded-[26px] ${
            showMobileViewer ? "flex" : "hidden md:flex"
          }`}
        >
          {activeSlide?.kind === "image" && activeSlide.mediaUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={activeSlide.mediaUrl}
              alt={activeSlide.caption || "Status media"}
              onClick={() => handleAdvanceSlide(1)}
              className="absolute inset-0 h-full w-full cursor-pointer object-contain"
            />
          )}
          {activeSlide?.kind === "video" && activeSlide.mediaUrl && (
            <video
              key={activeSlide.id}
              src={activeSlide.mediaUrl}
              autoPlay
              loop
              playsInline
              controls
              className="relative z-10 my-auto max-h-[65dvh] w-full rounded-2xl object-contain"
            />
          )}

          {/* Top Progress Segments + Contact Info */}
          <div className="relative z-20">
            <div className="flex gap-1.5">
              {slides.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  aria-label={`View status slide ${idx + 1}`}
                  onClick={() => setSlideIndex(idx)}
                  className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/30"
                >
                  <span
                    className={`block h-full rounded-full transition-all duration-300 ${
                      idx <= safeSlideIdx ? "w-full bg-white" : "w-0 bg-white"
                    }`}
                  />
                </button>
              ))}
            </div>

            <div className="mt-4 flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <button
                  type="button"
                  onClick={() => onSetShowMobileViewer(false)}
                  aria-label="Back to status list"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25 md:hidden"
                >
                  &larr;
                </button>

                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br ${viewerAvatarBg} text-xs font-bold text-[#232234]`}
                >
                  <AvatarContent
                    avatarUrl={
                      isViewingSelf ? user.avatarUrl : selectedThread?.avatarUrl
                    }
                    name={viewerName}
                    initials={viewerInitials}
                  />
                </div>

                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-white">
                    {viewerName}
                  </p>
                  <p className="truncate text-xs text-white/80">
                    {viewerTime}
                    {isViewingSelf &&
                    activeSlide &&
                    activeSlide.id !== "self-note"
                      ? ` · 👁 ${activeSlide.viewCount ?? 0} view${(activeSlide.viewCount ?? 0) === 1 ? "" : "s"}`
                      : ""}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {slides.length > 1 && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleAdvanceSlide(-1)}
                      aria-label="Previous status"
                      className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-xs font-bold text-white hover:bg-white/25"
                    >
                      ‹
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAdvanceSlide(1)}
                      aria-label="Next status"
                      className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-xs font-bold text-white hover:bg-white/25"
                    >
                      ›
                    </button>
                  </div>
                )}

                {isViewingSelf &&
                  activeSlide &&
                  activeSlide.id !== "self-note" && (
                    <button
                      type="button"
                      disabled={deletingStatus}
                      onClick={() => void handleDeleteMyStatus(activeSlide.id)}
                      className="shrink-0 rounded-full bg-red-500/80 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-sm transition hover:bg-red-600 disabled:opacity-50"
                    >
                      {deletingStatus ? "Deleting..." : "Delete"}
                    </button>
                  )}

                {!isViewingSelf ? (
                  <button
                    type="button"
                    onClick={() => onOpenChatThread(selectedThread.id)}
                    className="shrink-0 rounded-full bg-white/18 px-3.5 py-1.5 text-xs font-semibold text-white backdrop-blur-sm transition hover:bg-white/28"
                  >
                    Open chat
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleOpenAddStatus}
                    className="shrink-0 rounded-full bg-white/18 px-3.5 py-1.5 text-xs font-semibold text-white backdrop-blur-sm transition hover:bg-white/28"
                  >
                    + Add status
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Center Status Message (for text slides) */}
          {activeSlide?.kind === "text" && (
            <div
              onClick={() => handleAdvanceSlide(1)}
              className="relative z-10 my-auto flex cursor-pointer items-center justify-center px-4 py-8 text-center sm:px-12"
            >
              <p
                className={`max-w-xl text-2xl leading-snug tracking-tight text-white drop-shadow-xs sm:text-3xl lg:text-[34px] ${
                  activeSlide.fontClass ?? "font-extrabold"
                }`}
              >
                {activeSlide.text}
              </p>
            </div>
          )}

          {/* Bottom Caption + White Reply Pill */}
          <div className="relative z-20">
            {activeSlide?.kind !== "text" && activeSlide?.caption && (
              <p className="mb-3 text-center text-sm font-semibold text-white drop-shadow">
                {activeSlide.caption}
              </p>
            )}

            {replyNotice && (
              <div className="mb-2 flex justify-center">
                <span className="rounded-full bg-black/35 px-3.5 py-1 text-xs font-semibold text-white backdrop-blur-sm">
                  {replyNotice}
                </span>
              </div>
            )}

            <form
              onSubmit={handleSubmitReply}
              className="flex items-center gap-2 rounded-full bg-white py-1.5 pr-1.5 pl-5 shadow-[0_8px_24px_rgba(35,34,52,0.18)]"
            >
              <input
                type="text"
                value={replyText}
                onChange={(e) => {
                  setReplyText(e.target.value);
                  if (replyNotice) setReplyNotice(null);
                }}
                placeholder={
                  isViewingSelf
                    ? "Post a quick text status..."
                    : `Reply to ${selectedThread.name}`
                }
                className="min-w-0 flex-1 bg-transparent py-1.5 text-sm text-[#232234] outline-none placeholder:text-[#7D828C]"
              />
              <button
                type="submit"
                disabled={sendingReply || !replyText.trim()}
                aria-label={isViewingSelf ? "Save status" : "Send status reply"}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#36558F] text-white transition hover:bg-[#2B4677] disabled:opacity-55"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="h-4.5 w-4.5 translate-x-0.5"
                  fill="currentColor"
                >
                  <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
                </svg>
              </button>
            </form>
          </div>
        </section>
      )}

      {/* Mobile Fullscreen Add Status Flow */}
      {mobileAddStep && (
        <AddStatusMobileFlow
          initialStep={mobileAddStep}
          onClose={() => onSetMobileAddStep(null)}
          onPublish={handlePublishStatus}
        />
      )}
    </>
  );
}
