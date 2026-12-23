"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { logoutAndNavigate } from "@/lib/auth/client-logout";
import type { AuthUser } from "@/components/auth-portal";
import { getAppTheme } from "@/lib/chat/themes";
import type { SerializedThread } from "@/lib/chat/server";

export type SettingsTab = "general" | "profile" | "privacy" | "account";

interface SavedDeviceAccount {
  id: string;
  name: string;
  username: string | null;
  email: string;
  statusNote: string | null;
  avatarUrl: string | null;
  isCurrent: boolean;
}

interface ChatSettingsModalProps {
  open: boolean;
  initialTab?: SettingsTab;
  user: AuthUser;
  onUserUpdated: (nextUser: AuthUser) => void;
  onOpenProfilePhoto?: () => void;
  onOpenFullSettings?: () => void;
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
  onOpenFullSettings,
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

  const isDedicatedProfile = initialTab === "profile";
  const isDedicatedSwitch = initialTab === "account";

  // Profile fields
  const [name, setName] = useState(user.name);
  const [username, setUsername] = useState(user.username ?? "");
  const [number, setNumber] = useState(user.phoneNumber);
  const [noteInput, setNoteInput] = useState(statusNote);
  const [saving, setSaving] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileNotice, setProfileNotice] = useState<string | null>(null);
  const [copiedUserId, setCopiedUserId] = useState(false);
  const [markedReadNotice, setMarkedReadNotice] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  // Switch account state
  const [savedAccounts, setSavedAccounts] = useState<SavedDeviceAccount[]>([]);
  const [loadingAccounts, setLoadingAccounts] = useState(false);
  const [switchingUserId, setSwitchingUserId] = useState<string | null>(null);
  const [switchError, setSwitchError] = useState<string | null>(null);
  const [switchNotice, setSwitchNotice] = useState<string | null>(null);

  // Inline "Add account" login flow inside Switch Account
  const [addAccountOpen, setAddAccountOpen] = useState(false);
  const [loginStep, setLoginStep] = useState<"credentials" | "otp">(
    "credentials"
  );
  const [loginIdentifier, setLoginIdentifier] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginOtp, setLoginOtp] = useState("");
  const [loginHint, setLoginHint] = useState<string | null>(null);
  const [loginBusy, setLoginBusy] = useState(false);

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

  useEffect(() => {
    if (!open || tab !== "account") return;
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (cancelled) return;
      setLoadingAccounts(true);
      setSwitchError(null);
      void fetch("/api/auth/switch", { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { accounts?: SavedDeviceAccount[] } | null) => {
          if (cancelled || !data?.accounts) return;
          setSavedAccounts(data.accounts);
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setLoadingAccounts(false);
        });
    });
    return () => {
      cancelled = true;
    };
  }, [open, tab]);

  if (!open) return null;

  const currentTheme = getAppTheme(appThemeId);
  const mutedThreads = threads.filter((t) => mutedThreadIds.has(t.id));
  const blockedThreads = threads.filter((t) => blockedThreadIds.has(t.id));
  const otherAccounts = savedAccounts.filter((acc) => !acc.isCurrent);

  const hasProfileChanges =
    name.trim() !== user.name ||
    username.trim() !== (user.username ?? "") ||
    number.trim() !== user.phoneNumber ||
    noteInput.trim() !== statusNote.trim();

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

      setProfileNotice("Profile saved ✓");
      router.refresh();
    } catch (err) {
      setProfileError(
        err instanceof Error ? err.message : "Failed to save profile."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleInstantSwitch(targetUserId: string) {
    setSwitchError(null);
    setSwitchNotice(null);
    setSwitchingUserId(targetUserId);
    try {
      const res = await fetch("/api/auth/switch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetUserId }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Could not switch account.");
      }
      window.location.replace("/chat");
    } catch (err) {
      setSwitchError(
        err instanceof Error ? err.message : "Could not switch account."
      );
      setSwitchingUserId(null);
    }
  }

  async function handleRemoveSavedAccount(targetUserId: string) {
    setSwitchError(null);
    try {
      const res = await fetch("/api/auth/switch", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetUserId }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Could not remove account.");
      }
      setSavedAccounts((prev) => prev.filter((a) => a.id !== targetUserId));
    } catch (err) {
      setSwitchError(
        err instanceof Error ? err.message : "Could not remove account."
      );
    }
  }

  async function handleRequestAccountOtp(event: React.FormEvent) {
    event.preventDefault();
    setSwitchError(null);
    setSwitchNotice(null);
    setLoginBusy(true);
    try {
      const res = await fetch("/api/auth/login/request-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: loginIdentifier.trim(),
          password: loginPassword,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        emailHint?: string;
        message?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || "Could not verify credentials.");
      }
      setLoginHint(data.emailHint ?? null);
      setLoginStep("otp");
      setSwitchNotice(data.message || "Verification OTP sent to your email.");
    } catch (err) {
      setSwitchError(
        err instanceof Error ? err.message : "Could not verify credentials."
      );
    } finally {
      setLoginBusy(false);
    }
  }

  async function handleVerifyAccountOtp(event: React.FormEvent) {
    event.preventDefault();
    setSwitchError(null);
    setLoginBusy(true);
    try {
      const res = await fetch("/api/auth/login/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: loginIdentifier.trim(),
          otp: loginOtp.trim(),
          rememberMe: true,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Invalid verification code.");
      }
      window.location.replace("/chat");
    } catch (err) {
      setSwitchError(
        err instanceof Error ? err.message : "Invalid verification code."
      );
      setLoginBusy(false);
    }
  }

  async function handleLogoutAndRedirect(target = "/") {
    setLoggingOut(true);
    try {
      await logoutAndNavigate(router, target);
    } finally {
      setLoggingOut(false);
    }
  }

  const pageTitle = isDedicatedProfile
    ? "Profile Settings"
    : isDedicatedSwitch
      ? "Switch Account"
      : "Settings";

  return (
    <div
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="chat-settings-title"
      className="fixed inset-0 z-50 flex flex-col bg-[var(--chat-panel-bg,var(--chat-bg))] md:items-center md:justify-center md:bg-black/50 md:p-4 md:backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="auth-fade-up relative flex h-full w-full flex-col overflow-hidden bg-[var(--chat-panel-bg,var(--chat-bg))] text-[var(--chat-text)] md:h-auto md:max-h-[88dvh] md:max-w-xl md:rounded-[26px] md:border md:border-[var(--chat-border)] md:shadow-[0_24px_64px_rgba(0,0,0,0.28)]"
      >
        {/* Top Navigation Bar matching Profile & Settings design */}
        <div className="relative z-10 flex shrink-0 items-center justify-between border-b border-[var(--chat-border)] px-4 pt-5 pb-3.5 md:px-6">
          <button
            type="button"
            onClick={onClose}
            aria-label="Back"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--chat-border)] bg-[var(--chat-surface)] text-[var(--chat-text)] transition hover:bg-[var(--chat-surface-hover)]"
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

          <div className="text-center">
            <h2
              id="chat-settings-title"
              className="text-base font-extrabold tracking-tight text-[var(--chat-text)]"
            >
              {pageTitle}
            </h2>
            {!isDedicatedProfile && !isDedicatedSwitch && (
              <p className="text-[11px] text-[var(--chat-text-muted)]">
                Hiee! preferences
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--chat-surface)] text-sm text-[var(--chat-text-muted)] transition hover:bg-[var(--chat-surface-hover)] hover:text-[var(--chat-text)] md:flex"
          >
            ✕
          </button>
        </div>

        {/* Optional Tabs (only when opened as generic Settings modal) */}
        {!isDedicatedProfile && !isDedicatedSwitch && (
          <div className="mx-5 mt-4 flex shrink-0 gap-1.5 overflow-x-auto rounded-2xl bg-[var(--chat-surface)] p-1 md:mx-6">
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
        )}

        {/* Scrollable Page Content */}
        <div className="flex-1 space-y-6 overflow-y-auto overscroll-y-contain px-5 py-6 pb-20 md:px-7 md:py-6 md:pb-8">
          {tab === "general" && (
            <>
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
            <form onSubmit={handleSaveProfile} className="space-y-6">
              {/* Profile Hero matching Settings -> Account & Profile Page */}
              <div className="flex flex-col items-center rounded-[24px] border border-[var(--chat-border)] bg-[var(--chat-surface)] px-5 py-6 text-center">
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => onOpenProfilePhoto?.()}
                    aria-label="Change, edit, or remove profile photo"
                    className="group relative flex h-22 w-22 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-[#8B2B58] to-[#5A1C46] text-2xl font-bold text-[#FCE6CF] ring-4 ring-[var(--chat-border)] transition hover:opacity-95"
                  >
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
                  </button>
                  {onOpenProfilePhoto && (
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
                  )}
                </div>

                <h3 className="mt-3 text-lg font-extrabold tracking-tight text-[var(--chat-text)]">
                  {user.name}
                </h3>
                <p className="text-xs font-medium text-[var(--chat-text-muted)]">
                  {user.username ? `@${user.username} · ` : ""}
                  {user.email}
                </p>

                {onOpenProfilePhoto && (
                  <button
                    type="button"
                    onClick={onOpenProfilePhoto}
                    className="mt-3 rounded-full border border-[var(--chat-border)] bg-[var(--chat-panel-bg,var(--chat-bg))] px-4 py-1.5 text-xs font-semibold text-[var(--chat-accent)] transition hover:bg-[var(--chat-surface-hover)]"
                  >
                    {user.avatarUrl ? "Change or edit photo" : "Add profile photo"}
                  </button>
                )}
              </div>

              {profileError && (
                <div className="rounded-xl border border-red-400/35 bg-red-500/15 px-3.5 py-2.5 text-xs font-medium text-red-500">
                  {profileError}
                </div>
              )}

              {profileNotice && (
                <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/15 px-3.5 py-2.5 text-xs font-medium text-emerald-600">
                  {profileNotice}
                </div>
              )}

              {/* IDENTITY section */}
              <div className="space-y-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--chat-text-muted)]">
                  PROFILE IDENTITY
                </p>

                <div>
                  <label
                    htmlFor="settings-name"
                    className="mb-1.5 block text-xs font-bold text-[var(--chat-text)]"
                  >
                    Display name
                  </label>
                  <input
                    id="settings-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      setProfileNotice(null);
                    }}
                    className="w-full rounded-xl border border-[var(--chat-border)] bg-[var(--chat-input-bg)] px-3.5 py-2.5 text-sm text-[var(--chat-text)] outline-none focus:border-[var(--chat-accent)]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="settings-username"
                    className="mb-1.5 block text-xs font-bold text-[var(--chat-text)]"
                  >
                    Username
                  </label>
                  <input
                    id="settings-username"
                    type="text"
                    value={username}
                    onChange={(e) => {
                      setUsername(
                        e.target.value.replace(/[^a-zA-Z0-9_.-]/g, "").slice(0, 24)
                      );
                      setProfileNotice(null);
                    }}
                    placeholder="papan_07"
                    className="w-full rounded-xl border border-[var(--chat-border)] bg-[var(--chat-input-bg)] px-3.5 py-2.5 text-sm text-[var(--chat-text)] outline-none focus:border-[var(--chat-accent)]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="settings-note"
                    className="mb-1.5 block text-xs font-bold text-[var(--chat-text)]"
                  >
                    About / Status note
                  </label>
                  <input
                    id="settings-note"
                    type="text"
                    maxLength={60}
                    value={noteInput}
                    onChange={(e) => {
                      setNoteInput(e.target.value);
                      setProfileNotice(null);
                    }}
                    placeholder="Available to chat ✨"
                    className="w-full rounded-xl border border-[var(--chat-border)] bg-[var(--chat-input-bg)] px-3.5 py-2.5 text-sm text-[var(--chat-text)] outline-none focus:border-[var(--chat-accent)]"
                  />
                </div>
              </div>

              {/* CONTACT & ACCOUNT DETAILS */}
              <div className="space-y-4 border-t border-[var(--chat-border)] pt-5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--chat-text-muted)]">
                  CONTACT &amp; ACCOUNT
                </p>

                <div>
                  <label
                    htmlFor="settings-number"
                    className="mb-1.5 block text-xs font-bold text-[var(--chat-text)]"
                  >
                    Phone number
                  </label>
                  <input
                    id="settings-number"
                    type="tel"
                    required
                    value={number}
                    onChange={(e) => {
                      setNumber(e.target.value);
                      setProfileNotice(null);
                    }}
                    className="w-full rounded-xl border border-[var(--chat-border)] bg-[var(--chat-input-bg)] px-3.5 py-2.5 text-sm text-[var(--chat-text)] outline-none focus:border-[var(--chat-accent)]"
                  />
                </div>

                <div className="rounded-2xl border border-[var(--chat-border)] bg-[var(--chat-surface)] px-4 py-3">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--chat-text-muted)]">
                    Verified email
                  </p>
                  <p className="mt-0.5 text-sm font-semibold text-[var(--chat-text)]">
                    {user.email}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--chat-border)] bg-[var(--chat-surface)] px-4 py-3">
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--chat-text-muted)]">
                      Hiee! Handle
                    </p>
                    <p className="truncate text-xs font-semibold text-[var(--chat-text)]">
                      {user.username ? `@${user.username}` : user.email}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard
                        .writeText(
                          user.username ? `@${user.username}` : user.email
                        )
                        .catch(() => {});
                      setCopiedUserId(true);
                      setTimeout(() => setCopiedUserId(false), 2000);
                    }}
                    className="rounded-xl border border-[var(--chat-border)] bg-[var(--chat-panel-bg,var(--chat-bg))] px-3 py-1.5 text-xs font-semibold text-[var(--chat-text)] transition hover:bg-[var(--chat-surface-hover)]"
                  >
                    {copiedUserId ? "Copied ✓" : "Copy"}
                  </button>
                </div>
              </div>

              {/* Actions */}
              <div className="flex flex-col gap-2.5 pt-2 sm:flex-row sm:items-center sm:justify-between">
                {onOpenFullSettings && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenFullSettings();
                    }}
                    className="rounded-full border border-[var(--chat-border)] bg-[var(--chat-surface)] px-4 py-2.5 text-xs font-bold text-[var(--chat-text)] transition hover:bg-[var(--chat-surface-hover)]"
                  >
                    Open all settings
                  </button>
                )}

                <button
                  type="submit"
                  disabled={saving || !hasProfileChanges}
                  className="rounded-full bg-[var(--chat-accent)] px-6 py-2.5 text-sm font-bold text-white transition hover:opacity-90 disabled:opacity-45 sm:ml-auto"
                >
                  {saving ? "Saving..." : "Save changes"}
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
            <div className="space-y-6">
              {/* Active Account Hero Card */}
              <div>
                <p className="mb-2.5 text-[11px] font-bold uppercase tracking-wider text-[var(--chat-text-muted)]">
                  CURRENT ACCOUNT
                </p>
                <div className="flex items-center gap-3.5 rounded-[22px] border border-[var(--chat-border)] bg-[var(--chat-surface)] p-4">
                  <div className="flex h-13 w-13 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-[#8B2B58] to-[#5A1C46] text-base font-bold text-[#FCE6CF] ring-2 ring-[var(--chat-border)]">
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
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-extrabold text-[var(--chat-text)]">
                      {user.name}
                    </p>
                    <p className="truncate text-xs text-[var(--chat-text-muted)]">
                      {user.username ? `@${user.username} · ` : ""}
                      {user.email}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-[var(--chat-text-faint)]">
                      {statusNote}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-emerald-500/15 px-3 py-1 text-[11px] font-bold text-emerald-600">
                    Active
                  </span>
                </div>
              </div>

              {(switchError || switchNotice) && (
                <p
                  className={`rounded-xl px-3.5 py-2.5 text-xs font-medium ${
                    switchError
                      ? "border border-red-400/35 bg-red-500/12 text-red-500"
                      : "border border-emerald-500/35 bg-emerald-500/12 text-emerald-600"
                  }`}
                >
                  {switchError || switchNotice}
                </p>
              )}

              {/* Saved Accounts on This Device */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--chat-text-muted)]">
                    SAVED ACCOUNTS ON THIS DEVICE
                  </p>
                  {loadingAccounts && (
                    <span className="text-[11px] text-[var(--chat-text-muted)]">
                      Checking...
                    </span>
                  )}
                </div>

                {otherAccounts.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[var(--chat-border)] bg-[var(--chat-surface-muted)] px-4 py-4 text-xs text-[var(--chat-text-muted)]">
                    No other accounts saved on this device yet. Add an existing
                    account below to switch between accounts in one tap.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {otherAccounts.map((acc) => {
                      const isSwitching = switchingUserId === acc.id;
                      return (
                        <div
                          key={acc.id}
                          className="flex items-center gap-3 rounded-2xl border border-[var(--chat-border)] bg-[var(--chat-surface)] p-3.5"
                        >
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-[#D6E0EF] via-[#E4E9E6] to-[#EAECC9] text-sm font-bold text-[#232234]">
                            {acc.avatarUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={acc.avatarUrl}
                                alt={acc.name}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              acc.name.slice(0, 2).toUpperCase()
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-bold text-[var(--chat-text)]">
                              {acc.name}
                            </p>
                            <p className="truncate text-xs text-[var(--chat-text-muted)]">
                              {acc.username ? `@${acc.username} · ` : ""}
                              {acc.email}
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={Boolean(switchingUserId)}
                            onClick={() => void handleInstantSwitch(acc.id)}
                            className="shrink-0 rounded-full bg-[var(--chat-accent)] px-4 py-1.5 text-xs font-bold text-white transition hover:opacity-90 disabled:opacity-50"
                          >
                            {isSwitching ? "Switching..." : "Switch"}
                          </button>
                          <button
                            type="button"
                            aria-label={`Remove ${acc.name} from device`}
                            title="Remove from device"
                            onClick={() => void handleRemoveSavedAccount(acc.id)}
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs text-[var(--chat-text-muted)] transition hover:bg-red-500/12 hover:text-[#D93848]"
                          >
                            ✕
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Add Existing Account (Inline Functional Login) */}
              <div className="space-y-3 border-t border-[var(--chat-border)] pt-5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--chat-text-muted)]">
                  ADD OR SWITCH ACCOUNT
                </p>

                <button
                  type="button"
                  onClick={() => {
                    setSwitchError(null);
                    setSwitchNotice(null);
                    setLoginStep("credentials");
                    setAddAccountOpen((prev) => !prev);
                  }}
                  className="flex w-full items-center justify-between rounded-2xl border border-[var(--chat-border)] bg-[var(--chat-surface)] px-4 py-3.5 text-left transition hover:bg-[var(--chat-surface-hover)]"
                >
                  <div>
                    <p className="text-sm font-bold text-[var(--chat-text)]">
                      Sign in to another account
                    </p>
                    <p className="text-xs text-[var(--chat-text-muted)]">
                      Keep {user.name} saved so you can switch back anytime
                    </p>
                  </div>
                  <span className="rounded-full bg-[var(--chat-pill-bg)] px-3.5 py-1 text-xs font-bold text-[var(--chat-pill-text)]">
                    {addAccountOpen ? "Close" : "Add"}
                  </span>
                </button>

                {addAccountOpen &&
                  (loginStep === "credentials" ? (
                    <form
                      onSubmit={handleRequestAccountOtp}
                      className="space-y-3 rounded-2xl border border-[var(--chat-border)] bg-[var(--chat-surface-muted)] p-4"
                    >
                      <div>
                        <label className="mb-1 block text-xs font-bold text-[var(--chat-text)]">
                          Username or Email
                        </label>
                        <input
                          type="text"
                          required
                          value={loginIdentifier}
                          onChange={(e) => setLoginIdentifier(e.target.value)}
                          placeholder="@username or email@example.com"
                          className="w-full rounded-xl border border-[var(--chat-border)] bg-[var(--chat-input-bg)] px-3.5 py-2.5 text-sm text-[var(--chat-text)] outline-none focus:border-[var(--chat-accent)]"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-bold text-[var(--chat-text)]">
                          Password
                        </label>
                        <input
                          type="password"
                          required
                          value={loginPassword}
                          onChange={(e) => setLoginPassword(e.target.value)}
                          placeholder="Enter account password"
                          className="w-full rounded-xl border border-[var(--chat-border)] bg-[var(--chat-input-bg)] px-3.5 py-2.5 text-sm text-[var(--chat-text)] outline-none focus:border-[var(--chat-accent)]"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={loginBusy}
                        className="w-full rounded-full bg-[var(--chat-accent)] px-4 py-2.5 text-xs font-bold text-white transition hover:opacity-90 disabled:opacity-50"
                      >
                        {loginBusy
                          ? "Verifying..."
                          : "Verify password & send OTP"}
                      </button>
                    </form>
                  ) : (
                    <form
                      onSubmit={handleVerifyAccountOtp}
                      className="space-y-3 rounded-2xl border border-[var(--chat-border)] bg-[var(--chat-surface-muted)] p-4"
                    >
                      <p className="text-xs text-[var(--chat-text-muted)]">
                        Enter the 6-digit login code sent to{" "}
                        <span className="font-bold text-[var(--chat-text)]">
                          {loginHint || loginIdentifier}
                        </span>
                      </p>

                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        required
                        value={loginOtp}
                        onChange={(e) =>
                          setLoginOtp(e.target.value.replace(/\D/g, ""))
                        }
                        placeholder="6-digit OTP"
                        className="w-full rounded-xl border border-[var(--chat-border)] bg-[var(--chat-input-bg)] px-3.5 py-2.5 text-center text-base font-bold tracking-[0.35em] text-[var(--chat-text)] outline-none focus:border-[var(--chat-accent)]"
                      />

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setLoginStep("credentials");
                            setLoginOtp("");
                          }}
                          className="rounded-full border border-[var(--chat-border)] bg-[var(--chat-panel-bg,var(--chat-bg))] px-4 py-2 text-xs font-semibold text-[var(--chat-text)]"
                        >
                          Back
                        </button>
                        <button
                          type="submit"
                          disabled={loginBusy || loginOtp.length < 6}
                          className="flex-1 rounded-full bg-[var(--chat-accent)] px-4 py-2 text-xs font-bold text-white transition hover:opacity-90 disabled:opacity-50"
                        >
                          {loginBusy ? "Signing in..." : "Verify & switch"}
                        </button>
                      </div>
                    </form>
                  ))}

                <button
                  type="button"
                  disabled={loggingOut}
                  onClick={() => void handleLogoutAndRedirect("/signup")}
                  className="w-full rounded-full border border-[var(--chat-border)] bg-[var(--chat-surface)] px-4 py-2.5 text-sm font-semibold text-[var(--chat-text)] transition hover:bg-[var(--chat-surface-hover)] disabled:opacity-60"
                >
                  Create a new account
                </button>

                <button
                  type="button"
                  disabled={loggingOut}
                  onClick={() => void handleLogoutAndRedirect("/")}
                  className="w-full rounded-full bg-red-500/12 px-4 py-2.5 text-sm font-bold text-[#D93848] transition hover:bg-red-500/20 disabled:opacity-60"
                >
                  {loggingOut ? "Signing out..." : "Sign out of this account"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
