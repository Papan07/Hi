"use client";

import { useEffect, useState } from "react";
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

const DAY_MS = 24 * 60 * 60 * 1000;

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
  onUpdateMyStatusQuick,
  onReplyToStatus,
  onOpenChatThread,
  showMobileViewer,
  onSetShowMobileViewer,
}: ChatStatusPanelProps) {
  const directThreads = threads.filter((t) => !t.isSelf);
  const storageKey = `hi_my_statuses_${user.id}`;

  const [selectedKey, setSelectedKey] = useState<string>(
    () => directThreads[0]?.id ?? "self"
  );
  const [viewedIds, setViewedIds] = useState<Set<string>>(() => new Set());
  const [slideIndex, setSlideIndex] = useState(0);
  const [replyText, setReplyText] = useState("");
  const [sendingReply, setSendingReply] = useState(false);
  const [replyNotice, setReplyNotice] = useState<string | null>(null);

  const [isAddingDesktop, setIsAddingDesktop] = useState(false);
  const [mobileAddStep, setMobileAddStep] = useState<
    "gallery" | "text" | "camera" | null
  >(null);

  const [myStatuses, setMyStatuses] = useState<PostedStatusItem[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as unknown;
      if (!Array.isArray(parsed)) return [];
      const cutoff = Date.now() - DAY_MS;
      return parsed.filter(
        (item): item is PostedStatusItem =>
          Boolean(item) &&
          typeof item === "object" &&
          typeof (item as PostedStatusItem).id === "string" &&
          typeof (item as PostedStatusItem).createdAt === "number" &&
          (item as PostedStatusItem).createdAt > cutoff
      );
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(
        storageKey,
        JSON.stringify(myStatuses.slice(0, 20))
      );
    } catch {
      // Ignore storage write failures.
    }
  }, [myStatuses, storageKey]);

  const selectedThread =
    selectedKey === "self"
      ? null
      : directThreads.find((t) => t.id === selectedKey) ??
      directThreads[0] ??
      null;

  const isViewingSelf = !selectedThread;

  const recentThreads = directThreads.filter((t) => !viewedIds.has(t.id));
  const viewedThreads = directThreads.filter((t) => viewedIds.has(t.id));

  // Build slides for the active status viewer
  const selfSlides: PostedStatusItem[] =
    myStatuses.length > 0
      ? myStatuses
      : [
        {
          id: "self-note",
          kind: "text",
          text: myNote || "Available to chat ✨",
          bgStyle: STORY_GRADIENTS[0],
          audience: "My contacts",
          createdAt: 0,
          timeLabel: "Active status",
        },
      ];

  const peerSlides: PostedStatusItem[] = selectedThread
    ? [
      {
        id: `${selectedThread.id}-note`,
        kind: "text",
        text:
          selectedThread.noteText ||
          `${selectedThread.name} is active on Hiee! ✨`,
        bgStyle: getStoryGradient(selectedThread.id),
        audience: "My contacts",
        createdAt: 0,
        timeLabel: selectedThread.lastMessageTime || "Recently",
      },
      {
        id: `${selectedThread.id}-handle`,
        kind: "text",
        text: selectedThread.handle
          ? `Connect with ${selectedThread.name} (${selectedThread.handle})`
          : `Say hello to ${selectedThread.name}!`,
        bgStyle: getStoryGradient(selectedThread.id),
        audience: "My contacts",
        createdAt: 0,
        timeLabel: selectedThread.lastMessageTime || "Recently",
      },
    ]
    : selfSlides;

  const slides = isViewingSelf ? selfSlides : peerSlides;
  const activeSlide = slides[slideIndex % slides.length] ?? slides[0];
  const viewerName = isViewingSelf ? "My status" : selectedThread.name;
  const viewerInitials = isViewingSelf
    ? user.name.slice(0, 2).toUpperCase()
    : selectedThread.initials;
  const viewerAvatarBg = isViewingSelf
    ? "from-[#D6E0EF] via-[#E4E9E6] to-[#EAECC9]"
    : selectedThread.avatarBg;
  const viewerTime = activeSlide?.timeLabel || "Recently";
  const storyBg = activeSlide?.bgStyle || STORY_GRADIENTS[0];

  function handleSelectStatus(threadId: string) {
    if (selectedKey !== "self" && selectedKey !== threadId) {
      setViewedIds((prev) => {
        const next = new Set(prev);
        next.add(selectedKey);
        return next;
      });
    }
    setIsAddingDesktop(false);
    setSelectedKey(threadId);
    setSlideIndex(0);
    setReplyText("");
    setReplyNotice(null);
    onSetShowMobileViewer(true);
  }

  function handleOpenAddStatus() {
    setSelectedKey("self");
    setIsAddingDesktop(true);
    setMobileAddStep("gallery");
  }

  async function handlePublishStatus(item: PostedStatusItem) {
    setMyStatuses((prev) => [item, ...prev].slice(0, 20));
    const noteSummary =
      item.caption?.trim() || item.text?.trim() || "Shared a status update";
    await onUpdateMyStatusQuick(noteSummary.slice(0, 60));
    setSelectedKey("self");
    setSlideIndex(0);
    setIsAddingDesktop(false);
    setMobileAddStep(null);
  }

  async function handleSubmitReply(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = replyText.trim();
    if (!trimmed || sendingReply) return;

    setSendingReply(true);
    setReplyNotice(null);
    try {
      if (isViewingSelf) {
        await onUpdateMyStatusQuick(trimmed);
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

  return (
    <>
      {/* Middle Column: Status List Card (addsts.png left card on desktop, sts1.png on mobile) */}
      <section
        className={`relative flex h-full w-full shrink-0 flex-col overflow-hidden bg-[var(--chat-bg)] shadow-[0_12px_32px_rgba(35,34,52,0.06)] md:w-[240px] md:rounded-[26px] md:bg-[var(--chat-panel-bg,var(--chat-bg))] lg:w-[270px] xl:w-[300px] ${showMobileViewer ? "hidden md:flex" : "flex"
          }`}
      >
        {/* Header: "Status" + mobile top-right camera button (sts1.png) */}
        <div className="flex items-center justify-between px-5 pt-4 pb-3.5 md:pt-5 md:pb-3">
          <h1 className="text-[26px] font-extrabold tracking-tight text-[var(--chat-text)] md:text-2xl">
            Status
          </h1>

          <button
            type="button"
            onClick={() => setMobileAddStep("camera")}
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

        {/* Rounded White Card Body on Mobile (sts1.png) */}
        <div className="flex min-h-0 flex-1 flex-col rounded-t-[26px] bg-[var(--chat-panel-bg,#FFFFFF)] pt-3 md:rounded-none md:bg-transparent md:pt-0">
          {/* My status Row */}
          <div className="px-4 pb-3">
            <div
              className={`flex items-center justify-between gap-2.5 rounded-2xl px-1.5 py-2 md:px-2.5 transition ${
                isAddingDesktop
                  ? "md:bg-[var(--chat-surface-strong)]"
                  : ""
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  if (myStatuses.length === 0 && typeof window !== "undefined" && window.innerWidth < 768) {
                    setMobileAddStep("gallery");
                  } else {
                    handleSelectStatus("self");
                  }
                }}
                className="flex min-w-0 flex-1 items-center gap-3.5 text-left md:gap-3"
              >
                <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#D6E0EF] via-[#E4E9E6] to-[#EAECC9] text-sm font-bold text-[#232234] md:h-11 md:w-11 md:text-xs">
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
                  <span className="absolute -right-0.5 -bottom-0.5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-[var(--chat-panel-bg,#FFFFFF)] bg-[#36558F] text-xs font-bold text-white md:hidden">
                    +
                  </span>
                </div>
                <div className="min-w-0">
                  <p className="truncate text-[15px] font-bold text-[var(--chat-text)] md:text-sm">
                    My status
                  </p>
                  <p className="truncate text-xs text-[var(--chat-text-muted)]">
                    {isAddingDesktop
                      ? "Adding a new update"
                      : myStatuses[0]?.caption ||
                        myStatuses[0]?.text ||
                        myNote ||
                        "Tap to add a status update"}
                  </p>
                </div>
              </button>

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

          {/* Scrollable Recent Updates & Viewed Sections */}
          <div className="flex-1 space-y-4 overflow-y-auto px-4 pb-28 md:pb-4">
            {/* RECENT UPDATES */}
            <div>
              <p className="px-1 pb-2 text-[11px] font-bold uppercase tracking-wider text-[var(--chat-text-muted)]">
                Recent Updates
              </p>

              {recentThreads.length === 0 ? (
                <p className="px-1 py-2 text-xs text-[var(--chat-text-muted)]">
                  {directThreads.length === 0
                    ? "Start chatting with someone in People to see their status updates."
                    : "All recent updates viewed."}
                </p>
              ) : (
                <div className="space-y-1.5 md:space-y-2">
                  {recentThreads.map((t) => {
                    const isSelected = !isAddingDesktop && selectedKey === t.id;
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
                          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${t.avatarBg} text-sm font-bold text-[#232234] ring-[2.5px] ring-[#4B6396] ring-offset-2 ring-offset-[var(--chat-panel-bg,#FFFFFF)] md:h-10 md:w-10 md:text-xs`}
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
                            {t.lastMessageTime || "Recently"}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* VIEWED */}
            {viewedThreads.length > 0 && (
              <div>
                <p className="px-1 pb-2 text-[11px] font-bold uppercase tracking-wider text-[var(--chat-text-muted)]">
                  Viewed
                </p>
                <div className="space-y-1.5 md:space-y-2">
                  {viewedThreads.map((t) => {
                    const isSelected = !isAddingDesktop && selectedKey === t.id;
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
                          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${t.avatarBg} text-sm font-bold text-[#232234] ring-2 ring-[#9AA6B8] ring-offset-2 ring-offset-[var(--chat-panel-bg,#FFFFFF)] md:h-10 md:w-10 md:text-xs`}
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
                            {t.lastMessageTime || "Viewed"}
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

        {/* Mobile Floating Pen + Camera Action Buttons (sts1.png) */}
        {!mobileAddStep && (
          <div className="fixed right-4 bottom-[108px] z-30 flex flex-col items-center gap-3 md:hidden">
            <button
              type="button"
              onClick={() => setMobileAddStep("text")}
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
              onClick={() => setMobileAddStep("gallery")}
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

      {/* Right Column on Desktop: EITHER Add Status (addsts.png) OR Status Viewer */}
      {isAddingDesktop ? (
        <AddStatusDesktop
          onCancel={() => setIsAddingDesktop(false)}
          onPublish={handlePublishStatus}
        />
      ) : (
        <section
          style={{
            background:
              activeSlide?.kind === "text" ? storyBg : "#15151E",
          }}
          className={`relative flex h-full flex-1 flex-col justify-between overflow-hidden p-4 text-white shadow-[0_14px_36px_rgba(35,34,52,0.14)] sm:p-6 md:rounded-[26px] ${showMobileViewer ? "flex" : "hidden md:flex"
            }`}
        >
          {/* Fullscreen image/video background when viewing a media status */}
          {activeSlide?.kind === "image" && activeSlide.mediaUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={activeSlide.mediaUrl}
              alt={activeSlide.caption || "Status media"}
              className="pointer-events-none absolute inset-0 h-full w-full object-contain"
            />
          )}
          {activeSlide?.kind === "video" && activeSlide.mediaUrl && (
            <video
              src={activeSlide.mediaUrl}
              autoPlay
              loop
              muted
              playsInline
              className="pointer-events-none absolute inset-0 h-full w-full object-contain"
            />
          )}

          {/* Top Progress Segments + Contact Info */}
          <div className="relative z-10">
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
                    className={`block h-full rounded-full transition-all duration-300 ${idx <= slideIndex % slides.length
                      ? "w-full bg-white"
                      : "w-0 bg-white"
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
                  </p>
                </div>
              </div>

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
                  onClick={() => setIsAddingDesktop(true)}
                  className="shrink-0 rounded-full bg-white/18 px-3.5 py-1.5 text-xs font-semibold text-white backdrop-blur-sm transition hover:bg-white/28"
                >
                  + Add status
                </button>
              )}
            </div>
          </div>

          {/* Center Status Message or Caption */}
          <div
            onClick={() =>
              setSlideIndex((prev) => (prev + 1) % Math.max(1, slides.length))
            }
            className="relative z-10 my-auto flex cursor-pointer items-center justify-center px-4 py-8 text-center sm:px-12"
          >
            {activeSlide?.kind === "text" && (
              <p
                className={`max-w-xl text-2xl leading-snug tracking-tight text-white drop-shadow-xs sm:text-3xl lg:text-[34px] ${activeSlide.fontClass ?? "font-extrabold"
                  }`}
              >
                {activeSlide.text}
              </p>
            )}
          </div>

          {/* Bottom Caption (for media) + White Reply Pill */}
          <div className="relative z-10">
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
                    ? "Update your status..."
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

      {/* Mobile Fullscreen Add Status Flow (sts2.png, sts3.png, sts4.png) */}
      {mobileAddStep && (
        <AddStatusMobileFlow
          initialStep={mobileAddStep}
          onClose={() => setMobileAddStep(null)}
          onPublish={handlePublishStatus}
        />
      )}
    </>
  );
}
