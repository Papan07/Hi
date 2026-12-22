"use client";

import type { AuthUser } from "@/components/auth-portal";
import { ChatTopMenu } from "@/components/chat/chat-top-menu";
import { AvatarContent } from "@/components/chat/user-avatar";
import type { SerializedMessage } from "@/lib/chat/server";

interface ChatProfilePanelProps {
  user: AuthUser;
  onUserUpdated: (nextUser: AuthUser) => void;
  displayName: string;
  displaySubtitle: string;
  initials: string;
  avatarGradient: string;
  avatarUrl?: string | null;
  onViewAvatar?: (url: string) => void;
  isContactView: boolean;
  messageCount: number;
  chatCount: number;
  mediaItems: SerializedMessage[];
  soundEnabled: boolean;
  onToggleSound: () => void;
  mediaVisible: boolean;
  onToggleMediaVisible: () => void;
  isFavorited: boolean;
  onToggleFavorite: () => void;
  bookmarkedCount: number;
  onOpenBookmarks: () => void;
  isLocked: boolean;
  onToggleLock: () => void;
  onOpenEditProfile: () => void;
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
  initials,
  avatarGradient,
  avatarUrl = null,
  onViewAvatar,
  isContactView,
  messageCount,
  chatCount,
  mediaItems,
  soundEnabled,
  onToggleSound,
  mediaVisible,
  onToggleMediaVisible,
  isFavorited,
  onToggleFavorite,
  bookmarkedCount,
  onOpenBookmarks,
  isLocked,
  onToggleLock,
  onOpenEditProfile,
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
  return (
    <div className="relative flex h-full w-full flex-col overflow-y-auto bg-[var(--chat-bg)] pb-24 text-[var(--chat-text)] md:pb-6">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background: profileGlow,
        }}
      />

      {/* Top Bar */}
      <div className="relative z-10 flex items-center justify-between px-4 pt-5 pb-2">
        {onBack ? (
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
        ) : (
          <span className="text-xs font-semibold uppercase tracking-wider text-[var(--chat-text-muted)]">
            {isContactView ? "Contact Info" : "My Profile"}
          </span>
        )}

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
      </div>

      {/* 3-Column Glass Stats Cards */}
      <div className="relative z-10 mt-6 grid grid-cols-3 gap-2.5 px-4">
        <div className="rounded-2xl border border-[var(--chat-border)] bg-[var(--chat-surface)] px-3 py-3 backdrop-blur-md">
          <p className="text-[11px] text-[var(--chat-text-muted)]">Message</p>
          <p className="mt-1 text-xl font-bold text-[var(--chat-text)]">
            {messageCount}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--chat-border)] bg-[var(--chat-surface)] px-3 py-3 backdrop-blur-md">
          <p className="text-[11px] text-[var(--chat-text-muted)]">Chats</p>
          <p className="mt-1 text-xl font-bold text-[var(--chat-text)]">
            {chatCount}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--chat-border)] bg-[var(--chat-surface)] px-3 py-3 backdrop-blur-md">
          <p className="text-[11px] text-[var(--chat-text-muted)]">Media</p>
          <p className="mt-1 text-xl font-bold text-[var(--chat-text)]">
            {mediaItems.length}
          </p>
        </div>
      </div>

      {/* Media and Photos Strip */}
      <div className="relative z-10 mt-6 px-4">
        <div className="mb-2.5 flex items-center justify-between">
          <span className="text-sm font-semibold text-[var(--chat-text)]">
            Media and photos
          </span>
          <span className="text-xs text-[var(--chat-text-muted)]">&rsaquo;</span>
        </div>
        <div className="grid grid-cols-4 gap-2">
          {mediaItems.length > 0
            ? mediaItems.slice(0, 4).map((item, idx) => (
                <div
                  key={item.id}
                  className="relative flex aspect-square items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-[#8B2B58]/80 via-[#D66870]/60 to-[#E39B4B]/70 text-center"
                >
                  {item.attachmentType === "image" && item.attachmentUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.attachmentUrl}
                      alt={item.attachmentLabel || "Shared photo"}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="truncate px-1.5 text-[10px] font-semibold text-[#FCE6CF]">
                      {item.attachmentType === "audio"
                        ? "🎤 Voice"
                        : item.attachmentType === "video"
                          ? "🎥 Video"
                          : item.attachmentLabel || "Media"}
                    </span>
                  )}
                  {idx === 3 && mediaItems.length > 4 && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/55 text-xs font-bold text-white">
                      +{mediaItems.length - 4}
                    </div>
                  )}
                </div>
              ))
            : [0, 1, 2, 3].map((slot) => (
                <div
                  key={slot}
                  className="flex aspect-square items-center justify-center rounded-xl border border-[var(--chat-border)] bg-[var(--chat-surface)] text-[var(--chat-text-faint)]"
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    className="h-5 w-5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                  >
                    <rect x="3" y="3" width="18" height="18" rx="2" />
                    <circle cx="8.5" cy="8.5" r="1.5" />
                    <polyline points="21 15 16 10 5 21" />
                  </svg>
                </div>
              ))}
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
          onClick={isContactView ? onToggleFavorite : onOpenBookmarks}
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
    </div>
  );
}
