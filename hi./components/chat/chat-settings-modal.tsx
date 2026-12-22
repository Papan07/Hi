"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { AuthUser } from "@/components/auth-portal";
import { getAppTheme } from "@/lib/chat/themes";
import type { SerializedThread } from "@/lib/chat/server";

export type SettingsTab = "general" | "profile" | "privacy" | "account";

interface ChatSettingsModalProps {
  open: boolean;
  initialTab?: SettingsTab;
  user: AuthUser;
  onUserUpdated: (nextUser: AuthUser) => void;
  onOpenProfilePhoto?: () => void;
  statusNote: string;
  onStatusNoteUpdated: (nextNote: string) => void;
  appThemeId: string;
  onOpenThemes: () => void;
  onQuickThemeMode: (mode: "light" | "dark") => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  mediaVisible: boolean;
  onToggleMediaVisible: () => void;
  onMarkAllRead: () => void;
  threads: SerializedThread[];
  mutedThreadIds: Set<string>;
  onUnmuteThread: (threadId: string) => void;
  blockedThreadIds: Set<string>;
  onUnblockThread: (threadId: string) => void;
  bookmarkedCount: number;
  onClose: () => void;
}

export function ChatSettingsModal({
  open,
  initialTab = "general",
  user,
  onUserUpdated,
  onOpenProfilePhoto,
  statusNote,
  onStatusNoteUpdated,
  appThemeId,
  onOpenThemes,
  onQuickThemeMode,
  soundEnabled,
  onToggleSound,
  mediaVisible,
  onToggleMediaVisible,
  onMarkAllRead,
  threads,
  mutedThreadIds,
  onUnmuteThread,
  blockedThreadIds,
  onUnblockThread,
  bookmarkedCount,
  onClose,
}: ChatSettingsModalProps) {
  const router = useRouter();
  const [tab, setTab] = useState<SettingsTab>(initialTab);

  // Profile fields
  const [name, setName] = useState(user.name);
  const [username, setUsername] = useState(user.username ?? "");
  const [number, setNumber] = useState(user.phoneNumber);
  const [noteInput, setNoteInput] = useState(statusNote);
  const [saving, setSaving] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileNotice, setProfileNotice] = useState<string | null>(null);
  const [markedReadNotice, setMarkedReadNotice] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  // Reset form fields on unmount/remount when modal opens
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

  const currentTheme = getAppTheme(appThemeId);
  const mutedThreads = threads.filter((t) => mutedThreadIds.has(t.id));
  const blockedThreads = threads.filter((t) => blockedThreadIds.has(t.id));

  async function handleSaveProfile(event: React.FormEvent) {
    event.preventDefault();
    setProfileError(null);
    setProfileNotice(null);
    setSaving(true);

    try {
      const response = await fetch("/api/auth/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, username, number }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        user?: AuthUser;
        error?: string;
      };

      if (!response.ok || !data.user) {
        throw new Error(data.error || "Failed to update profile.");
      }

      onUserUpdated(data.user);

      // Update status note if changed
      if (noteInput.trim() !== statusNote.trim()) {
        const noteRes = await fetch("/api/chat/note", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ statusNote: noteInput }),
        });
        const noteData = (await noteRes.json().catch(() => ({}))) as {
          statusNote?: string | null;
        };
        if (noteRes.ok) {
          onStatusNoteUpdated(noteData.statusNote || "Available to chat ✨");
        }
      }

      setProfileNotice("Profile & status saved.");
      router.refresh();
    } catch (err) {
      setProfileError(
        err instanceof Error ? err.message : "Failed to save profile."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleLogoutAndRedirect(target: string) {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push(target);
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <div
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="chat-settings-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="auth-fade-up flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-[26px] border border-[var(--chat-border)] bg-[var(--chat-modal-bg)] p-6 text-[var(--chat-text)] shadow-[0_24px_64px_rgba(0,0,0,0.28)]"
      >
        {/* Header */}
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2
              id="chat-settings-title"
              className="text-lg font-extrabold tracking-tight text-[var(--chat-text)]"
            >
              Settings
            </h2>
            <p className="mt-0.5 text-xs text-[var(--chat-text-muted)]">
              Manage your Hiee! preferences, profile, privacy &amp; account
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--chat-surface)] text-sm text-[var(--chat-text-muted)] transition hover:bg-[var(--chat-surface-hover)] hover:text-[var(--chat-text)]"
          >
            ✕
          </button>
        </div>

        {/* Settings Tabs */}
        <div className="mb-4 flex gap-1.5 overflow-x-auto rounded-2xl bg-[var(--chat-surface)] p-1">
          {(
            [
              { id: "general", label: "General" },
              { id: "profile", label: "Profile" },
              { id: "privacy", label: "Privacy" },
              { id: "account", label: "Account" },
            ] as const
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex-1 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                  active
                    ? "bg-[var(--chat-pill-bg)] text-[var(--chat-pill-text)] shadow-xs"
                    : "text-[var(--chat-text-muted)] hover:text-[var(--chat-text)]"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Tab Content */}
        <div className="flex-1 space-y-4 overflow-y-auto pr-1">
          {tab === "general" && (
            <>
              {/* Appearance Card */}
              <div className="rounded-2xl border border-[var(--chat-border)] bg-[var(--chat-surface)] p-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className={`h-9 w-9 shrink-0 rounded-full bg-gradient-to-br ${currentTheme.swatch} ring-2 ring-black/10`}
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[var(--chat-text)]">
                        Chat Theme
                      </p>
                      <p className="truncate text-[11px] text-[var(--chat-text-muted)]">
                        {currentTheme.name} ({currentTheme.mode})
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenThemes();
                    }}
                    className="shrink-0 rounded-full bg-[var(--chat-pill-bg)] px-4 py-1.5 text-xs font-semibold text-[var(--chat-pill-text)] transition hover:opacity-90"
                  >
                    Customize
                  </button>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onQuickThemeMode("light")}
                    className={`rounded-xl py-2 text-xs font-semibold transition ${
                      currentTheme.mode === "light"
                        ? "bg-[var(--chat-surface-strong)] text-[var(--chat-text)] ring-1 ring-[var(--chat-accent)]/40"
                        : "bg-[var(--chat-panel-bg,var(--chat-bg))] text-[var(--chat-text-muted)] hover:text-[var(--chat-text)]"
                    }`}
                  >
                    Light Mode
                  </button>
                  <button
                    type="button"
                    onClick={() => onQuickThemeMode("dark")}
                    className={`rounded-xl py-2 text-xs font-semibold transition ${
                      currentTheme.mode === "dark"
                        ? "bg-[var(--chat-surface-strong)] text-[var(--chat-text)] ring-1 ring-[var(--chat-accent)]/40"
                        : "bg-[var(--chat-panel-bg,var(--chat-bg))] text-[var(--chat-text-muted)] hover:text-[var(--chat-text)]"
                    }`}
                  >
                    Dark Mode
                  </button>
                </div>
              </div>

              {/* Notifications & Chat Preferences */}
              <div className="divide-y divide-[var(--chat-border)] rounded-2xl border border-[var(--chat-border)] bg-[var(--chat-surface)]">
                <button
                  type="button"
                  onClick={onToggleSound}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition hover:bg-[var(--chat-surface-hover)]"
                >
                  <div>
                    <p className="text-xs font-bold text-[var(--chat-text)]">
                      Notification Sounds
                    </p>
                    <p className="text-[11px] text-[var(--chat-text-muted)]">
                      Play chimes on incoming messages
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-[11px] font-bold ${
                      soundEnabled
                        ? "bg-[var(--chat-pill-bg)] text-[var(--chat-pill-text)]"
                        : "bg-[var(--chat-panel-bg,var(--chat-bg))] text-[var(--chat-text-muted)]"
                    }`}
                  >
                    {soundEnabled ? "On" : "Muted"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={onToggleMediaVisible}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition hover:bg-[var(--chat-surface-hover)]"
                >
                  <div>
                    <p className="text-xs font-bold text-[var(--chat-text)]">
                      Show Media in Chats
                    </p>
                    <p className="text-[11px] text-[var(--chat-text-muted)]">
                      Display photos, videos and file cards inline
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-[11px] font-bold ${
                      mediaVisible
                        ? "bg-[var(--chat-pill-bg)] text-[var(--chat-pill-text)]"
                        : "bg-[var(--chat-panel-bg,var(--chat-bg))] text-[var(--chat-text-muted)]"
                    }`}
                  >
                    {mediaVisible ? "Visible" : "Hidden"}
                  </span>
                </button>

                <div className="flex items-center justify-between gap-3 px-4 py-3.5">
                  <div>
                    <p className="text-xs font-bold text-[var(--chat-text)]">
                      Unread Conversations
                    </p>
                    <p className="text-[11px] text-[var(--chat-text-muted)]">
                      Clear all unread message counters
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onMarkAllRead();
                      setMarkedReadNotice(true);
                    }}
                    className="rounded-full bg-[var(--chat-panel-bg,var(--chat-bg))] px-3.5 py-1.5 text-xs font-semibold text-[var(--chat-text)] ring-1 ring-[var(--chat-border)] transition hover:bg-[var(--chat-surface-hover)]"
                  >
                    {markedReadNotice ? "All Read ✓" : "Mark All Read"}
                  </button>
                </div>
              </div>
            </>
          )}

          {tab === "profile" && (
            <form onSubmit={handleSaveProfile} className="space-y-3.5">
              {onOpenProfilePhoto && (
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--chat-border)] bg-[var(--chat-surface)] p-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-[#D6E0EF] via-[#E4E9E6] to-[#EAECC9] text-sm font-bold text-[#232234]">
                      {user.avatarUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={user.avatarUrl}
                          alt={user.name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        user.name.slice(0, 2).toUpperCase()
                      )}
                    </div>
                    <div>
                      <p className="text-xs font-bold text-[var(--chat-text)]">
                        Profile photo
                      </p>
                      <p className="text-[11px] text-[var(--chat-text-muted)]">
                        {user.avatarUrl
                          ? "View, crop, change, or remove"
                          : "Add a photo from camera or device"}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenProfilePhoto}
                    className="rounded-full bg-[var(--chat-pill-bg)] px-3.5 py-1.5 text-xs font-semibold text-[var(--chat-pill-text)] transition hover:opacity-90"
                  >
                    {user.avatarUrl ? "Edit photo" : "Add photo"}
                  </button>
                </div>
              )}

              {profileError && (
                <div className="rounded-xl border border-red-400/35 bg-red-500/15 px-3.5 py-2.5 text-xs text-red-500">
                  {profileError}
                </div>
              )}

              {profileNotice && (
                <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/15 px-3.5 py-2.5 text-xs text-emerald-600">
                  {profileNotice}
                </div>
              )}

              <div>
                <label
                  htmlFor="settings-name"
                  className="mb-1 block text-xs font-semibold text-[var(--chat-text-muted)]"
                >
                  Full Name
                </label>
                <input
                  id="settings-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-xl border border-[var(--chat-border)] bg-[var(--chat-input-bg)] px-3.5 py-2.5 text-sm text-[var(--chat-text)] outline-none focus:border-[var(--chat-accent)]"
                />
              </div>

              <div>
                <label
                  htmlFor="settings-username"
                  className="mb-1 block text-xs font-semibold text-[var(--chat-text-muted)]"
                >
                  Username
                </label>
                <input
                  id="settings-username"
                  type="text"
                  value={username}
                  onChange={(e) =>
                    setUsername(
                      e.target.value.replace(/[^a-zA-Z0-9_.-]/g, "").slice(0, 24)
                    )
                  }
                  placeholder="papan_07"
                  className="w-full rounded-xl border border-[var(--chat-border)] bg-[var(--chat-input-bg)] px-3.5 py-2.5 text-sm text-[var(--chat-text)] outline-none focus:border-[var(--chat-accent)]"
                />
              </div>

              <div>
                <label
                  htmlFor="settings-number"
                  className="mb-1 block text-xs font-semibold text-[var(--chat-text-muted)]"
                >
                  Phone Number
                </label>
                <input
                  id="settings-number"
                  type="tel"
                  required
                  value={number}
                  onChange={(e) => setNumber(e.target.value)}
                  className="w-full rounded-xl border border-[var(--chat-border)] bg-[var(--chat-input-bg)] px-3.5 py-2.5 text-sm text-[var(--chat-text)] outline-none focus:border-[var(--chat-accent)]"
                />
              </div>

              <div>
                <label
                  htmlFor="settings-note"
                  className="mb-1 block text-xs font-semibold text-[var(--chat-text-muted)]"
                >
                  Status Note
                </label>
                <input
                  id="settings-note"
                  type="text"
                  maxLength={60}
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder="Available to chat ✨"
                  className="w-full rounded-xl border border-[var(--chat-border)] bg-[var(--chat-input-bg)] px-3.5 py-2.5 text-sm text-[var(--chat-text)] outline-none focus:border-[var(--chat-accent)]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--chat-text-muted)]">
                  Verified Email
                </label>
                <input
                  type="email"
                  disabled
                  value={user.email}
                  className="w-full rounded-xl border border-[var(--chat-border)] bg-[var(--chat-surface)] px-3.5 py-2.5 text-sm text-[var(--chat-text-faint)]"
                />
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-full bg-[var(--chat-pill-bg)] px-5 py-2 text-xs font-bold text-[var(--chat-pill-text)] transition hover:opacity-90 disabled:opacity-60"
                >
                  {saving ? "Saving..." : "Save Profile"}
                </button>
              </div>
            </form>
          )}

          {tab === "privacy" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between rounded-2xl border border-[var(--chat-border)] bg-[var(--chat-surface)] px-4 py-3">
                <div>
                  <p className="text-xs font-bold text-[var(--chat-text)]">
                    Bookmarked Messages
                  </p>
                  <p className="text-[11px] text-[var(--chat-text-muted)]">
                    Messages saved in this session
                  </p>
                </div>
                <span className="rounded-full bg-[var(--chat-pill-bg)] px-3 py-1 text-xs font-bold text-[var(--chat-pill-text)]">
                  {bookmarkedCount}
                </span>
              </div>

              {/* Muted Conversations */}
              <div className="rounded-2xl border border-[var(--chat-border)] bg-[var(--chat-surface)] p-4">
                <p className="text-xs font-bold text-[var(--chat-text)]">
                  Muted Chats ({mutedThreads.length})
                </p>
                {mutedThreads.length === 0 ? (
                  <p className="mt-1.5 text-[11px] text-[var(--chat-text-muted)]">
                    No muted conversations.
                  </p>
                ) : (
                  <div className="mt-2.5 space-y-2">
                    {mutedThreads.map((t) => (
                      <div
                        key={t.id}
                        className="flex items-center justify-between gap-2 rounded-xl bg-[var(--chat-panel-bg,var(--chat-bg))] px-3 py-2"
                      >
                        <span className="truncate text-xs font-semibold text-[var(--chat-text)]">
                          {t.name}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUnmuteThread(t.id)}
                          className="rounded-full bg-[var(--chat-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--chat-text)] hover:bg-[var(--chat-surface-hover)]"
                        >
                          Unmute
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Blocked Contacts */}
              <div className="rounded-2xl border border-[var(--chat-border)] bg-[var(--chat-surface)] p-4">
                <p className="text-xs font-bold text-[var(--chat-text)]">
                  Blocked Contacts ({blockedThreads.length})
                </p>
                {blockedThreads.length === 0 ? (
                  <p className="mt-1.5 text-[11px] text-[var(--chat-text-muted)]">
                    You haven&apos;t blocked anyone.
                  </p>
                ) : (
                  <div className="mt-2.5 space-y-2">
                    {blockedThreads.map((t) => (
                      <div
                        key={t.id}
                        className="flex items-center justify-between gap-2 rounded-xl bg-[var(--chat-panel-bg,var(--chat-bg))] px-3 py-2"
                      >
                        <span className="truncate text-xs font-semibold text-[var(--chat-text)]">
                          {t.name}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUnblockThread(t.id)}
                          className="rounded-full bg-[var(--chat-pill-bg)] px-2.5 py-1 text-[11px] font-semibold text-[var(--chat-pill-text)]"
                        >
                          Unblock
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === "account" && (
            <div className="space-y-3">
              <div className="flex items-center gap-3 rounded-2xl border border-[var(--chat-border)] bg-[var(--chat-surface)] p-4">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#DCD9F8] text-sm font-bold text-[#2B267D]">
                  {user.name.slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-[var(--chat-text)]">
                    {user.name}
                  </p>
                  <p className="truncate text-xs text-[var(--chat-text-muted)]">
                    {user.username ? `@${user.username} · ` : ""}
                    {user.email}
                  </p>
                </div>
                <span className="rounded-full bg-[var(--chat-pill-bg)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--chat-pill-text)]">
                  Active
                </span>
              </div>

              <button
                type="button"
                disabled={loggingOut}
                onClick={() => handleLogoutAndRedirect("/login")}
                className="w-full rounded-full bg-[var(--chat-pill-bg)] px-4 py-2.5 text-sm font-bold text-[var(--chat-pill-text)] transition hover:opacity-90 disabled:opacity-60"
              >
                Switch to another account
              </button>

              <button
                type="button"
                disabled={loggingOut}
                onClick={() => handleLogoutAndRedirect("/signup")}
                className="w-full rounded-full border border-[var(--chat-border)] bg-[var(--chat-surface)] px-4 py-2.5 text-sm font-semibold text-[var(--chat-text)] transition hover:bg-[var(--chat-surface-hover)] disabled:opacity-60"
              >
                Create a new account
              </button>

              <button
                type="button"
                disabled={loggingOut}
                onClick={() => handleLogoutAndRedirect("/login")}
                className="w-full rounded-full bg-red-500/12 px-4 py-2.5 text-sm font-bold text-[#D93848] transition hover:bg-red-500/20 disabled:opacity-60"
              >
                {loggingOut ? "Signing out..." : "Sign out"}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
