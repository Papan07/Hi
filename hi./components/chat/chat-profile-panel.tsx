"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { AuthUser } from "@/components/auth-portal";
import { ChatTopMenu } from "@/components/chat/chat-top-menu";
import type { DocumentOpenPayload } from "@/components/chat/document-attachment";
import { AvatarContent } from "@/components/chat/user-avatar";
import { logoutAndNavigate } from "@/lib/auth/client-logout";
import { getFileExtension, resolveMimeForExtension } from "@/lib/chat/media-types";
import type { SerializedMessage } from "@/lib/chat/server";

interface ChatProfilePanelProps {
  user: AuthUser;
  onUserUpdated: (nextUser: AuthUser) => void;
  displayName: string;
  displaySubtitle: string;
  statusNote?: string | null;
  initials: string;
  avatarGradient: string;
  avatarUrl?: string | null;
  onViewAvatar?: (url: string) => void;
  onOpenDocument?: (doc: DocumentOpenPayload) => void;
  isContactView: boolean;
  messageCount: number;
  chatCount: number;
  mediaItems: SerializedMessage[];
  loadingMedia?: boolean;
  soundEnabled: boolean;
  onToggleSound: () => void;
  mediaVisible: boolean;
  onToggleMediaVisible: () => void;
  isFavorited: boolean;
  onToggleFavorite: () => void;
  bookmarkedCount: number;
  bookmarkedMessages?: SerializedMessage[];
  onToggleBookmark?: (messageId: string) => void;
  onOpenBookmarks: () => void;
  isLocked: boolean;
  onToggleLock: () => void;
  onOpenEditProfile: () => void;
  onOpenEditNote?: () => void;
  onOpenChats?: () => void;
  onOpenProfilePhoto?: () => void;
  onMarkAllRead: () => void;
  onBack?: () => void;
  appThemeId: string;
  onSelectAppTheme: (themeId: string) => void;
  profileGlow: string;
  externalModal?: "profile" | "switch" | "theme" | null;
  onClearExternalModal?: () => void;
  onOpenModal?: (modal: "profile" | "settings" | "switch" | "theme") => void;
}

export function ChatProfilePanel({
  user,
  onUserUpdated,
  displayName,
  displaySubtitle,
  statusNote = null,
  initials,
  avatarGradient,
  avatarUrl = null,
  onViewAvatar,
  onOpenDocument,
  isContactView,
  messageCount,
  chatCount,
  mediaItems,
  loadingMedia = false,
  soundEnabled,
  onToggleSound,
  mediaVisible,
  onToggleMediaVisible,
  isFavorited,
  onToggleFavorite,
  bookmarkedCount,
  bookmarkedMessages = [],
  onToggleBookmark,
  onOpenBookmarks,
  isLocked,
  onToggleLock,
  onOpenEditProfile,
  onOpenEditNote,
  onOpenChats,
  onOpenProfilePhoto,
  onMarkAllRead,
  onBack,
  appThemeId,
  onSelectAppTheme,
  profileGlow,
  externalModal = null,
  onClearExternalModal,
  onOpenModal,
}: ChatProfilePanelProps) {
  const router = useRouter();
  const [mediaModalOpen, setMediaModalOpen] = useState(false);
  const [bookmarksModalOpen, setBookmarksModalOpen] = useState(false);
  const [markedAllNotice, setMarkedAllNotice] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  function handleOpenMediaItem(item: SerializedMessage) {
    if (item.attachmentType === "image" && item.attachmentUrl && onViewAvatar) {
      onViewAvatar(item.attachmentUrl);
      return;
    }
    if (item.attachmentType === "file" && item.attachmentUrl && onOpenDocument) {
      const label = item.attachmentLabel || "Document";
      const ext = getFileExtension(label, item.attachmentUrl);
      const mimeType = resolveMimeForExtension(ext);
      setMediaModalOpen(false);
      onOpenDocument({
        url: item.attachmentUrl,
        label,
        size: item.attachmentSize ?? null,
        ext,
        mimeType,
      });
      return;
    }
    setMediaModalOpen(true);
  }

  return (
    <div className="relative h-full min-h-0 w-full overflow-hidden bg-[var(--chat-bg)] text-[var(--chat-text)]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background: profileGlow,
        }}
      />

      <div className="relative z-10 h-full w-full overflow-y-auto overscroll-y-contain pb-28 md:pb-8">

      {/* Top Bar */}
      <div className="relative z-10 flex items-center justify-between px-4 pt-5 pb-2">
        {onBack ? (
          <>
            <button
              type="button"
              onClick={onBack}
              aria-label="Back"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--chat-border)] bg-[var(--chat-surface)] text-[var(--chat-text)] backdrop-blur-md transition hover:bg-[var(--chat-surface-hover)]"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M15 18l-6-6 6-6" />
              </svg>
            </button>
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--chat-text-muted)] md:hidden">
              {isContactView ? "Contact Info" : "My Profile"}
            </span>
          </>
        ) : (
          <span className="text-xs font-semibold uppercase tracking-wider text-[var(--chat-text-muted)]">
            {isContactView ? "Contact Info" : "My Profile"}
          </span>
        )}

        <div className="hidden md:block">
          <ChatTopMenu
            user={user}
            onUserUpdated={onUserUpdated}
            soundEnabled={soundEnabled}
            onToggleSound={onToggleSound}
            onMarkAllRead={onMarkAllRead}
            appThemeId={appThemeId}
            onSelectAppTheme={onSelectAppTheme}
            externalModal={externalModal}
            onClearExternalModal={onClearExternalModal}
            onOpenModal={onOpenModal}
            triggerClassName="h-10 w-10 border border-[var(--chat-border)] bg-[var(--chat-surface)] text-[var(--chat-text)] backdrop-blur-md hover:bg-[var(--chat-surface-hover)]"
          />
        </div>
        {onBack && <div aria-hidden="true" className="h-10 w-10 md:hidden" />}
      </div>

      {/* Centered Avatar + Name + Subtitle */}
      <div className="relative z-10 mt-2 flex flex-col items-center px-6 text-center">
        <div className="relative">
          {!isContactView && onOpenProfilePhoto ? (
            <button
              type="button"
              onClick={onOpenProfilePhoto}
              aria-label="Change, edit, or remove profile photo"
              title="Change profile photo"
              className="group relative flex h-22 w-22 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-[#8B2B58] to-[#5A1C46] text-2xl font-bold text-[#FCE6CF] ring-4 ring-[var(--chat-border)] transition hover:opacity-95"
            >
              {user.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={user.avatarUrl}
                  alt={displayName}
                  className="h-full w-full object-cover"
                />
              ) : (
                initials
              )}
              <span className="absolute inset-0 flex items-center justify-center bg-black/35 text-xs font-semibold text-white opacity-0 transition group-hover:opacity-100">
                Change
              </span>
            </button>
          ) : isContactView && avatarUrl && onViewAvatar ? (
            <button
              type="button"
              onClick={() => onViewAvatar(avatarUrl)}
              aria-label={`View ${displayName}'s profile photo`}
              title="View profile photo"
              className={`flex h-22 w-22 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br ${avatarGradient} text-2xl font-bold text-[#232234] ring-4 ring-[var(--chat-border)] transition hover:opacity-95`}
            >
              <AvatarContent
                avatarUrl={avatarUrl}
                name={displayName}
                initials={initials}
              />
            </button>
          ) : (
            <div
              className={`flex h-22 w-22 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br ${avatarGradient} text-2xl font-bold text-[#232234] ring-4 ring-[var(--chat-border)]`}
            >
              <AvatarContent
                avatarUrl={isContactView ? avatarUrl : user.avatarUrl}
                name={displayName}
                initials={initials}
              />
            </div>
          )}

          {!isContactView && onOpenProfilePhoto ? (
            <button
              type="button"
              onClick={onOpenProfilePhoto}
              aria-label="Edit profile photo"
              className="absolute -right-0.5 -bottom-0.5 flex h-7 w-7 items-center justify-center rounded-full border-2 border-[var(--chat-bg)] bg-[var(--chat-pill-bg)] text-[var(--chat-pill-text)] shadow-sm transition hover:scale-105"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-3.5 w-3.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                <circle cx="12" cy="13" r="4" />
              </svg>
            </button>
          ) : (
            <span className="absolute right-1 bottom-1 h-4 w-4 rounded-full border-2 border-[var(--chat-bg)] bg-[var(--chat-accent-soft)]" />
          )}
        </div>
        <h2 className="mt-3 text-xl font-bold tracking-tight text-[var(--chat-text)]">
          {displayName}
        </h2>
        <p className="mt-0.5 text-sm text-[var(--chat-text-muted)]">
          {displaySubtitle}
        </p>
        {!isContactView && onOpenEditNote ? (
          <button
            type="button"
            onClick={onOpenEditNote}
            className="mt-2.5 inline-flex max-w-full items-center gap-1.5 rounded-full border border-[var(--chat-border)] bg-[var(--chat-surface)] px-3 py-1 text-xs font-medium text-[var(--chat-text-muted)] backdrop-blur-md transition hover:bg-[var(--chat-surface-hover)] hover:text-[var(--chat-text)]"
          >
            <span className="truncate">{statusNote || "Add status note..."}</span>
            <span aria-hidden="true" className="text-[10px] opacity-70">
              ✎
            </span>
          </button>
        ) : statusNote ? (
          <p className="mt-2 rounded-full border border-[var(--chat-border)] bg-[var(--chat-surface)] px-3 py-1 text-xs text-[var(--chat-text-muted)]">
            {statusNote}
          </p>
        ) : null}
      </div>

      {/* 3-Column Glass Stats Cards */}
      <div className="relative z-10 mt-6 grid grid-cols-3 gap-2.5 px-4">
        <button
          type="button"
          onClick={() => onOpenChats?.()}
          className="rounded-2xl border border-[var(--chat-border)] bg-[var(--chat-surface)] px-3 py-3 text-left backdrop-blur-md transition hover:bg-[var(--chat-surface-hover)]"
        >
          <p className="text-[11px] text-[var(--chat-text-muted)]">Message</p>
          <p className="mt-1 text-xl font-bold text-[var(--chat-text)]">
            {messageCount}
          </p>
        </button>
        <button
          type="button"
          onClick={() => onOpenChats?.()}
          className="rounded-2xl border border-[var(--chat-border)] bg-[var(--chat-surface)] px-3 py-3 text-left backdrop-blur-md transition hover:bg-[var(--chat-surface-hover)]"
        >
          <p className="text-[11px] text-[var(--chat-text-muted)]">Chats</p>
          <p className="mt-1 text-xl font-bold text-[var(--chat-text)]">
            {chatCount}
          </p>
        </button>
        <button
          type="button"
          onClick={() => setMediaModalOpen(true)}
          className="rounded-2xl border border-[var(--chat-border)] bg-[var(--chat-surface)] px-3 py-3 text-left backdrop-blur-md transition hover:bg-[var(--chat-surface-hover)]"
        >
          <p className="text-[11px] text-[var(--chat-text-muted)]">Media</p>
          <p className="mt-1 text-xl font-bold text-[var(--chat-text)]">
            {mediaItems.length}
          </p>
        </button>
      </div>

      {/* Media and Photos Strip */}
      <div className="relative z-10 mt-6 px-4">
        <button
          type="button"
          onClick={() => setMediaModalOpen(true)}
          className="mb-2.5 flex w-full items-center justify-between text-left transition hover:opacity-80"
        >
          <span className="text-sm font-semibold text-[var(--chat-text)]">
            Media and photos
          </span>
          <span className="text-xs font-semibold text-[var(--chat-text-muted)]">
            {mediaItems.length > 0 ? `${mediaItems.length} ›` : "›"}
          </span>
        </button>
        <div className="grid grid-cols-4 gap-2">
          {loadingMedia ? (
            [0, 1, 2, 3].map((slot) => (
              <div
                key={slot}
                className="aspect-square animate-pulse rounded-xl border border-[var(--chat-border)] bg-[var(--chat-surface)]"
              />
            ))
          ) : mediaItems.length > 0 ? (
            mediaItems.slice(0, 4).map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (idx === 3 && mediaItems.length > 4) {
                    setMediaModalOpen(true);
                  } else {
                    handleOpenMediaItem(item);
                  }
                }}
                className="relative flex aspect-square items-center justify-center overflow-hidden rounded-xl border border-[var(--chat-border)] bg-gradient-to-br from-[#8B2B58]/80 via-[#D66870]/60 to-[#E39B4B]/70 text-center transition hover:opacity-95 active:scale-95"
              >
                {item.attachmentType === "image" && item.attachmentUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={item.attachmentUrl}
                    alt={item.attachmentLabel || "Shared photo"}
                    className="h-full w-full object-cover"
                  />
                ) : item.attachmentType === "video" && item.attachmentUrl ? (
                  <div className="relative h-full w-full bg-black/80">
                    <video
                      src={item.attachmentUrl}
                      muted
                      playsInline
                      preload="metadata"
                      className="h-full w-full object-cover opacity-85"
                    />
                    <span className="absolute inset-0 flex items-center justify-center text-sm font-bold text-white drop-shadow">
                      ▶
                    </span>
                  </div>
                ) : (
                  <span className="truncate px-1.5 text-[10px] font-semibold text-[#FCE6CF]">
                    {item.attachmentType === "audio"
                      ? "🎤 Voice"
                      : item.attachmentLabel || "📎 File"}
                  </span>
                )}
                {idx === 3 && mediaItems.length > 4 && (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/55 text-xs font-bold text-white">
                    +{mediaItems.length - 4}
                  </div>
                )}
              </button>
            ))
          ) : (
            <button
              type="button"
              onClick={() => setMediaModalOpen(true)}
              className="col-span-4 rounded-2xl border border-dashed border-[var(--chat-border)] bg-[var(--chat-surface)] px-4 py-5 text-center text-xs text-[var(--chat-text-muted)] transition hover:bg-[var(--chat-surface-hover)]"
            >
              No photos, videos, voice notes, or files shared yet
            </button>
          )}
        </div>
      </div>

      {/* Frosted Settings Rows */}
      <div className="relative z-10 mx-4 mt-6 divide-y divide-[var(--chat-border)] overflow-hidden rounded-3xl border border-[var(--chat-border)] bg-[var(--chat-surface)] backdrop-blur-md">
        <button
          type="button"
          onClick={onToggleSound}
          className="flex w-full items-center justify-between px-4 py-3.5 text-left text-sm transition hover:bg-[var(--chat-surface-hover)]"
        >
          <span className="flex items-center gap-3 text-[var(--chat-text)]">
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="h-5 w-5 text-[var(--chat-text-muted)]"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
            >
              <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
              <path d="M13.73 21a2 2 0 0 1-3.46 0" />
            </svg>
            Notification
          </span>
          <span className="text-xs font-semibold text-[var(--chat-text-muted)]">
            {soundEnabled ? "On ›" : "Muted ›"}
          </span>
        </button>

        <button
          type="button"
          onClick={onToggleMediaVisible}
          className="flex w-full items-center justify-between px-4 py-3.5 text-left text-sm transition hover:bg-[var(--chat-surface-hover)]"
        >
          <span className="flex items-center gap-3 text-[var(--chat-text)]">
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="h-5 w-5 text-[var(--chat-text-muted)]"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
            >
              <rect x="3" y="3" width="18" height="18" rx="2" />
              <circle cx="8.5" cy="8.5" r="1.5" />
              <polyline points="21 15 16 10 5 21" />
            </svg>
            Media visibility
          </span>
          <span className="text-xs font-semibold text-[var(--chat-text-muted)]">
            {mediaVisible ? "Shown ›" : "Hidden ›"}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (isContactView) {
              onToggleFavorite();
            } else if (onToggleBookmark) {
              setBookmarksModalOpen(true);
            } else {
              onOpenBookmarks();
            }
          }}
          className="flex w-full items-center justify-between px-4 py-3.5 text-left text-sm transition hover:bg-[var(--chat-surface-hover)]"
        >
          <span className="flex items-center gap-3 text-[var(--chat-text)]">
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="h-5 w-5 text-[var(--chat-text-muted)]"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
            >
              <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
            </svg>
            {isContactView ? "Favorite Chat" : "Bookmarked"}
          </span>
          <span className="text-xs font-semibold text-[var(--chat-text-muted)]">
            {isContactView
              ? isFavorited
                ? "Saved ›"
                : "Add ›"
              : `${bookmarkedCount} ›`}
          </span>
        </button>

        {isContactView ? (
          <div className="flex items-center justify-between px-4 py-3.5 text-sm">
            <span className="flex items-center gap-3 text-[var(--chat-text)]">
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-5 w-5 text-[var(--chat-text-muted)]"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
              >
                <rect x="3" y="11" width="18" height="11" rx="2" />
                <path d="M7 11V7a5 5 0 0 1 10 0v4" />
              </svg>
              Lock Chat
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={isLocked}
              onClick={onToggleLock}
              className={`relative h-6 w-11 rounded-full transition ${
                isLocked ? "bg-[var(--chat-accent)]" : "bg-[var(--chat-surface-strong)]"
              }`}
            >
              <span
                className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white transition ${
                  isLocked ? "translate-x-5" : "translate-x-0"
                }`}
              />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onOpenEditProfile}
            className="flex w-full items-center justify-between px-4 py-3.5 text-left text-sm transition hover:bg-[var(--chat-surface-hover)]"
          >
            <span className="flex items-center gap-3 text-[var(--chat-text)]">
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-5 w-5 text-[var(--chat-text-muted)]"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
              >
                <circle cx="12" cy="8" r="4" />
                <path d="M4 20c0-3.5 3.6-6 8-6s8 2.5 8 6" />
              </svg>
              Edit Profile Settings
            </span>
            <span className="text-xs font-semibold text-[var(--chat-text-muted)]">
              Edit &rsaquo;
            </span>
          </button>
        )}
      </div>

      {/* Account, Settings & Logout Card (Self Profile) */}
      {!isContactView && (
        <div className="relative z-10 mx-4 mt-4 divide-y divide-[var(--chat-border)] overflow-hidden rounded-3xl border border-[var(--chat-border)] bg-[var(--chat-surface)] backdrop-blur-md">
          {onOpenModal && (
            <>
              <button
                type="button"
                onClick={() => onOpenModal("settings")}
                className="flex w-full items-center justify-between px-4 py-3.5 text-left text-sm transition hover:bg-[var(--chat-surface-hover)]"
              >
                <span className="flex items-center gap-3 text-[var(--chat-text)]">
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    className="h-5 w-5 text-[var(--chat-text-muted)]"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.9"
                  >
                    <circle cx="12" cy="12" r="3" />
                    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
                  </svg>
                  App Settings
                </span>
                <span className="text-xs font-semibold text-[var(--chat-text-muted)]">
                  &rsaquo;
                </span>
              </button>

              <button
                type="button"
                onClick={() => onOpenModal("theme")}
                className="flex w-full items-center justify-between px-4 py-3.5 text-left text-sm transition hover:bg-[var(--chat-surface-hover)]"
              >
                <span className="flex items-center gap-3 text-[var(--chat-text)]">
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    className="h-5 w-5 text-[var(--chat-text-muted)]"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.9"
                  >
                    <circle cx="13.5" cy="6.5" r="0.5" fill="currentColor" />
                    <circle cx="17.5" cy="10.5" r="0.5" fill="currentColor" />
                    <circle cx="8.5" cy="7.5" r="0.5" fill="currentColor" />
                    <circle cx="6.5" cy="12.5" r="0.5" fill="currentColor" />
                    <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z" />
                  </svg>
                  Theme &amp; Appearance
                </span>
                <span className="text-xs font-semibold text-[var(--chat-text-muted)]">
                  &rsaquo;
                </span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => {
              onMarkAllRead();
              setMarkedAllNotice(true);
              setTimeout(() => setMarkedAllNotice(false), 1800);
            }}
            className="flex w-full items-center justify-between px-4 py-3.5 text-left text-sm transition hover:bg-[var(--chat-surface-hover)]"
          >
            <span className="flex items-center gap-3 text-[var(--chat-text)]">
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-5 w-5 text-[var(--chat-text-muted)]"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
              >
                <polyline points="20 6 9 17 4 12" />
              </svg>
              Mark all chats read
            </span>
            <span className="text-xs font-semibold text-[var(--chat-accent-soft)]">
              {markedAllNotice ? "Done ✓" : "›"}
            </span>
          </button>

          {onOpenModal && (
            <button
              type="button"
              onClick={() => onOpenModal("switch")}
              className="flex w-full items-center justify-between px-4 py-3.5 text-left text-sm transition hover:bg-[var(--chat-surface-hover)]"
            >
              <span className="flex items-center gap-3 text-[var(--chat-text)]">
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="h-5 w-5 text-[var(--chat-text-muted)]"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.9"
                >
                  <path d="M16 3l4 4-4 4" />
                  <path d="M20 7H4" />
                  <path d="M8 21l-4-4 4-4" />
                  <path d="M4 17h16" />
                </svg>
                Switch Account
              </span>
              <span className="text-xs font-semibold text-[var(--chat-text-muted)]">
                &rsaquo;
              </span>
            </button>
          )}

          <button
            type="button"
            disabled={loggingOut}
            onClick={() => {
              setLoggingOut(true);
              void logoutAndNavigate(router);
            }}
            className="flex w-full items-center justify-between px-4 py-3.5 text-left text-sm text-[#E5484D] transition hover:bg-red-500/12 disabled:opacity-50"
          >
            <span className="flex items-center gap-3 font-semibold">
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" y1="12" x2="9" y2="12" />
              </svg>
              {loggingOut ? "Logging out..." : "Log out"}
            </span>
          </button>
        </div>
      )}
      </div>

      {/* Shared Media & Photos Modal */}
      {mediaModalOpen && (
        <div
          onClick={() => setMediaModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="auth-fade-up flex max-h-[82dvh] w-full max-w-md flex-col overflow-hidden rounded-3xl border border-[var(--chat-border)] bg-[var(--chat-modal-bg)] p-5 text-[var(--chat-text)] shadow-2xl"
          >
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-[var(--chat-text)]">
                  Media &amp; Photos
                </h3>
                <p className="text-xs text-[var(--chat-text-muted)]">
                  {mediaItems.length} shared item{mediaItems.length === 1 ? "" : "s"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMediaModalOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--chat-surface)] text-xs text-[var(--chat-text-muted)] hover:bg-[var(--chat-surface-hover)]"
              >
                ✕
              </button>
            </div>

            <div className="flex-1 space-y-2.5 overflow-y-auto pr-1">
              {mediaItems.length === 0 ? (
                <p className="py-10 text-center text-xs text-[var(--chat-text-muted)]">
                  No photos, videos, voice notes, or files shared yet.
                </p>
              ) : (
                mediaItems.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-[var(--chat-border)] bg-[var(--chat-surface)] p-2.5"
                  >
                    {item.attachmentType === "image" && item.attachmentUrl ? (
                      <button
                        type="button"
                        onClick={() => {
                          setMediaModalOpen(false);
                          onViewAvatar?.(item.attachmentUrl!);
                        }}
                        className="block w-full overflow-hidden rounded-xl"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={item.attachmentUrl}
                          alt={item.attachmentLabel || "Photo"}
                          className="max-h-56 w-full object-cover"
                        />
                      </button>
                    ) : item.attachmentType === "video" &&
                      item.attachmentUrl ? (
                      <video
                        src={item.attachmentUrl}
                        controls
                        playsInline
                        className="max-h-56 w-full rounded-xl bg-black"
                      />
                    ) : item.attachmentType === "audio" &&
                      item.attachmentUrl ? (
                      <div className="space-y-1">
                        <p className="text-xs font-semibold text-[var(--chat-text)]">
                          🎤 {item.attachmentLabel || "Voice message"}
                        </p>
                        <audio
                          src={item.attachmentUrl}
                          controls
                          className="w-full"
                        />
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleOpenMediaItem(item)}
                        className="flex w-full items-center justify-between text-left text-xs font-semibold text-[var(--chat-text)]"
                      >
                        <span className="truncate">
                          📎 {item.attachmentLabel || "Attachment"}
                        </span>
                        <span className="ml-2 text-[var(--chat-accent-soft)]">
                          Open ›
                        </span>
                      </button>
                    )}
                    <p className="mt-1.5 text-[10px] text-[var(--chat-text-faint)]">
                      {item.senderName} • {item.time}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Bookmarked Messages Modal */}
      {bookmarksModalOpen && (
        <div
          onClick={() => setBookmarksModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="auth-fade-up flex max-h-[82dvh] w-full max-w-md flex-col overflow-hidden rounded-3xl border border-[var(--chat-border)] bg-[var(--chat-modal-bg)] p-5 text-[var(--chat-text)] shadow-2xl"
          >
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-[var(--chat-text)]">
                  Bookmarked Messages
                </h3>
                <p className="text-xs text-[var(--chat-text-muted)]">
                  {bookmarkedMessages.length} saved message
                  {bookmarkedMessages.length === 1 ? "" : "s"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBookmarksModalOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--chat-surface)] text-xs text-[var(--chat-text-muted)] hover:bg-[var(--chat-surface-hover)]"
              >
                ✕
              </button>
            </div>

            <div className="flex-1 space-y-2 overflow-y-auto pr-1">
              {bookmarkedMessages.length === 0 ? (
                <p className="py-10 text-center text-xs text-[var(--chat-text-muted)]">
                  No bookmarked messages yet. Hover a message on desktop and click
                  the bookmark icon to save it here.
                </p>
              ) : (
                bookmarkedMessages.map((bm) => (
                  <div
                    key={bm.id}
                    className="flex items-start justify-between gap-3 rounded-2xl border border-[var(--chat-border)] bg-[var(--chat-surface)] p-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-bold text-[var(--chat-accent-soft)]">
                        {bm.senderName} • {bm.time}
                      </p>
                      <p className="mt-1 text-xs whitespace-pre-wrap break-words text-[var(--chat-text)]">
                        {bm.text || bm.attachmentLabel || "Attachment"}
                      </p>
                    </div>
                    {onToggleBookmark && (
                      <button
                        type="button"
                        onClick={() => onToggleBookmark(bm.id)}
                        className="shrink-0 rounded-full bg-[var(--chat-surface-strong)] px-2.5 py-1 text-[10px] font-semibold text-[#E5484D]"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
