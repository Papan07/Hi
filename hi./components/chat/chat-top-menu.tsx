"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { AuthUser } from "@/components/auth-portal";
import {
  APP_THEMES,
  DEFAULT_APP_THEME_ID,
  getAppTheme,
} from "@/lib/chat/themes";

interface ChatTopMenuProps {
  user: AuthUser;
  onUserUpdated: (nextUser: AuthUser) => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onMarkAllRead: () => void;
  appThemeId?: string;
  onSelectAppTheme?: (themeId: string) => void;
  externalModal?: "profile" | "switch" | "theme" | null;
  onClearExternalModal?: () => void;
  onOpenModal?: (modal: "profile" | "settings" | "switch" | "theme") => void;
  menuDirection?: "down" | "up";
  triggerClassName?: string;
}

export function ChatTopMenu({
  user,
  onUserUpdated,
  soundEnabled,
  onToggleSound,
  onMarkAllRead,
  appThemeId = DEFAULT_APP_THEME_ID,
  onSelectAppTheme,
  externalModal = null,
  onClearExternalModal,
  onOpenModal,
  menuDirection = "down",
  triggerClassName = "h-10 w-10 border border-[var(--chat-border)] bg-[var(--chat-surface)] text-[var(--chat-text)] backdrop-blur-md hover:bg-[var(--chat-surface-hover)]",
}: ChatTopMenuProps) {
  const router = useRouter();
  const menuRef = useRef<HTMLDivElement>(null);

  const [menuOpen, setMenuOpen] = useState(false);
  const [activeModal, setActiveModal] = useState<
    "profile" | "switch" | "theme" | null
  >(null);
  const currentTheme = getAppTheme(appThemeId);

  // Profile form state
  const [name, setName] = useState(user.name);
  const [username, setUsername] = useState(user.username ?? "");
  const [number, setNumber] = useState(user.phoneNumber);
  const [saving, setSaving] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileNotice, setProfileNotice] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);

  const effectiveModal = onOpenModal ? null : (externalModal ?? activeModal);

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

  function openProfileModal() {
    setMenuOpen(false);
    if (onOpenModal) {
      onOpenModal("profile");
      return;
    }
    setName(user.name);
    setUsername(user.username ?? "");
    setNumber(user.phoneNumber);
    setProfileError(null);
    setProfileNotice(null);
    setActiveModal("profile");
  }

  function openSettingsModal() {
    setMenuOpen(false);
    if (onOpenModal) {
      onOpenModal("settings");
      return;
    }
    openProfileModal();
  }

  function openSwitchModal() {
    setMenuOpen(false);
    if (onOpenModal) {
      onOpenModal("switch");
      return;
    }
    setActiveModal("switch");
  }

  function openThemeModal() {
    setMenuOpen(false);
    if (onOpenModal) {
      onOpenModal("theme");
      return;
    }
    setActiveModal("theme");
  }

  function closeModal() {
    setActiveModal(null);
    onClearExternalModal?.();
  }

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
      setProfileNotice("Profile saved.");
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
    <>
      <div ref={menuRef} className="relative">
        <button
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-label="Account and chat menu"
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
          <div
            className={`auth-fade-up absolute z-50 w-68 overflow-hidden rounded-3xl border border-[var(--chat-border)] bg-[var(--chat-popover-bg)] text-[var(--chat-text)] shadow-[0_20px_50px_rgba(0,0,0,0.35)] backdrop-blur-xl ${
              menuDirection === "up"
                ? "bottom-11 left-0"
                : "top-12 right-0"
            }`}
          >
            <div className="border-b border-[var(--chat-border)] bg-[var(--chat-surface)] px-4 py-3">
              <p className="truncate text-sm font-bold text-[var(--chat-text)]">
                {user.name}
              </p>
              <p className="truncate text-xs font-medium text-[var(--chat-accent-soft)]">
                {user.username ? `@${user.username}` : user.email}
              </p>
              <p className="truncate text-[11px] text-[var(--chat-text-faint)]">
                {user.email}
              </p>
            </div>

            <div className="p-1.5 text-sm">
              <button
                type="button"
                onClick={openProfileModal}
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
                <span className="font-medium">Profile Settings</span>
              </button>

              <button
                type="button"
                onClick={openSettingsModal}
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
                  <line x1="4" y1="21" x2="4" y2="14" />
                  <line x1="4" y1="10" x2="4" y2="3" />
                  <line x1="12" y1="21" x2="12" y2="12" />
                  <line x1="12" y1="8" x2="12" y2="3" />
                  <line x1="20" y1="21" x2="20" y2="16" />
                  <line x1="20" y1="12" x2="20" y2="3" />
                  <line x1="1" y1="14" x2="7" y2="14" />
                  <line x1="9" y1="8" x2="15" y2="8" />
                  <line x1="17" y1="16" x2="23" y2="16" />
                </svg>
                <span className="font-medium">Settings</span>
              </button>

              <button
                type="button"
                onClick={openSwitchModal}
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
                  <path d="M16 3l4 4-4 4" />
                  <path d="M20 7H4" />
                  <path d="M8 21l-4-4 4-4" />
                  <path d="M4 17h16" />
                </svg>
                <span className="font-medium">Switch Account</span>
              </button>

              <button
                type="button"
                onClick={openThemeModal}
                className="flex w-full items-center justify-between gap-2 rounded-2xl px-3 py-2.5 text-left text-[var(--chat-text)] transition hover:bg-[var(--chat-surface-hover)]"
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
                    <circle cx="13.5" cy="6.5" r="0.5" fill="currentColor" />
                    <circle cx="17.5" cy="10.5" r="0.5" fill="currentColor" />
                    <circle cx="8.5" cy="7.5" r="0.5" fill="currentColor" />
                    <circle cx="6.5" cy="12.5" r="0.5" fill="currentColor" />
                    <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z" />
                  </svg>
                  <span className="font-medium">Theme</span>
                </span>
                <span className="flex items-center gap-1.5 rounded-full bg-[var(--chat-surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--chat-text-muted)]">
                  <span
                    className={`h-2.5 w-2.5 rounded-full bg-gradient-to-br ${currentTheme.swatch}`}
                  />
                  {currentTheme.mode === "light" ? "Light" : "Dark"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onToggleSound();
                  setMenuOpen(false);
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
                    <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
                    <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                  </svg>
                  <span className="font-medium">Notifications</span>
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                    soundEnabled
                      ? "bg-[var(--chat-notice-bg)] text-[var(--chat-notice-text)]"
                      : "bg-[var(--chat-surface)] text-[var(--chat-text-muted)]"
                  }`}
                >
                  {soundEnabled ? "On" : "Muted"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onMarkAllRead();
                  setMenuOpen(false);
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
                  <path d="M2 12l5 5L18 6" />
                  <path d="M9 12l5 5L22 6" />
                </svg>
                <span className="font-medium">Mark all as read</span>
              </button>

              <div className="my-1 border-t border-[var(--chat-border)]" />

              <button
                type="button"
                disabled={loggingOut}
                onClick={() => handleLogoutAndRedirect("/login")}
                className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-[#E5484D] transition hover:bg-red-500/15 disabled:opacity-60"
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
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                  <polyline points="16 17 21 12 16 7" />
                  <line x1="21" y1="12" x2="9" y2="12" />
                </svg>
                <span className="font-semibold">
                  {loggingOut ? "Signing out..." : "Sign out"}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Profile Settings Modal */}
      {effectiveModal === "profile" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm">
          <div className="auth-fade-up w-full max-w-md rounded-3xl border border-[var(--chat-border)] bg-[var(--chat-modal-bg)] p-6 text-[var(--chat-text)] shadow-2xl">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-[var(--chat-text)]">
                  Profile Settings
                </h2>
                <p className="text-xs text-[var(--chat-text-muted)]">
                  Update your Hiee! chat identity and contact details
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Close modal"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--chat-surface)] text-[var(--chat-text-muted)] transition hover:bg-[var(--chat-surface-hover)] hover:text-[var(--chat-text)]"
              >
                ✕
              </button>
            </div>

            {profileError && (
              <div className="mb-4 rounded-xl border border-red-400/35 bg-red-500/15 px-3.5 py-2.5 text-xs text-red-500">
                {profileError}
              </div>
            )}

            {profileNotice && (
              <div className="mb-4 rounded-xl border border-emerald-500/35 bg-emerald-500/15 px-3.5 py-2.5 text-xs text-emerald-500">
                {profileNotice}
              </div>
            )}

            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div>
                <label
                  htmlFor="profile-name"
                  className="mb-1 block text-xs font-medium text-[var(--chat-text-muted)]"
                >
                  Full Name
                </label>
                <input
                  id="profile-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-xl border border-[var(--chat-border)] bg-[var(--chat-input-bg)] px-3.5 py-2.5 text-sm text-[var(--chat-text)] outline-none focus:border-[var(--chat-accent-soft)]"
                />
              </div>

              <div>
                <label
                  htmlFor="profile-username"
                  className="mb-1 block text-xs font-medium text-[var(--chat-text-muted)]"
                >
                  Username
                </label>
                <input
                  id="profile-username"
                  type="text"
                  value={username}
                  onChange={(e) =>
                    setUsername(
                      e.target.value.replace(/[^a-zA-Z0-9_.-]/g, "").slice(0, 24)
                    )
                  }
                  placeholder="papan_07"
                  className="w-full rounded-xl border border-[var(--chat-border)] bg-[var(--chat-input-bg)] px-3.5 py-2.5 text-sm text-[var(--chat-text)] outline-none focus:border-[var(--chat-accent-soft)]"
                />
              </div>

              <div>
                <label
                  htmlFor="profile-number"
                  className="mb-1 block text-xs font-medium text-[var(--chat-text-muted)]"
                >
                  Phone Number
                </label>
                <input
                  id="profile-number"
                  type="tel"
                  required
                  value={number}
                  onChange={(e) => setNumber(e.target.value)}
                  className="w-full rounded-xl border border-[var(--chat-border)] bg-[var(--chat-input-bg)] px-3.5 py-2.5 text-sm text-[var(--chat-text)] outline-none focus:border-[var(--chat-accent-soft)]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--chat-text-muted)]">
                  Verified Email
                </label>
                <input
                  type="email"
                  disabled
                  value={user.email}
                  className="w-full rounded-xl border border-[var(--chat-border)] bg-[var(--chat-surface)] px-3.5 py-2.5 text-sm text-[var(--chat-text-faint)]"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={closeModal}
                  className="rounded-full px-4 py-2 text-xs font-semibold text-[var(--chat-text-muted)] transition hover:bg-[var(--chat-surface-hover)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-full bg-[var(--chat-pill-bg)] px-5 py-2 text-xs font-bold text-[var(--chat-pill-text)] transition hover:opacity-90 disabled:opacity-60"
                >
                  {saving ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Switch Account Modal */}
      {effectiveModal === "switch" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm">
          <div className="auth-fade-up w-full max-w-sm rounded-3xl border border-[var(--chat-border)] bg-[var(--chat-modal-bg)] p-6 text-[var(--chat-text)] shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-[var(--chat-text)]">
                Switch Account
              </h2>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Close modal"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--chat-surface)] text-[var(--chat-text-muted)] transition hover:bg-[var(--chat-surface-hover)] hover:text-[var(--chat-text)]"
              >
                ✕
              </button>
            </div>

            <div className="mb-5 flex items-center gap-3 rounded-2xl border border-[var(--chat-border)] bg-[var(--chat-surface)] p-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#8B2B58] to-[#5A1C46] text-sm font-bold text-white">
                {user.name.slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-[var(--chat-text)]">
                  {user.name}
                </p>
                <p className="truncate text-xs text-[var(--chat-accent-soft)]">
                  {user.username ? `@${user.username}` : user.email}
                </p>
              </div>
              <span className="rounded-full bg-[var(--chat-pill-bg)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--chat-pill-text)]">
                Active
              </span>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                disabled={loggingOut}
                onClick={() => handleLogoutAndRedirect("/login")}
                className="w-full rounded-full bg-[var(--chat-pill-bg)] px-4 py-2.5 text-sm font-bold text-[var(--chat-pill-text)] transition hover:opacity-90 disabled:opacity-60"
              >
                Log into another account
              </button>
              <button
                type="button"
                disabled={loggingOut}
                onClick={() => handleLogoutAndRedirect("/signup")}
                className="w-full rounded-full border border-[var(--chat-border)] bg-[var(--chat-surface)] px-4 py-2.5 text-sm font-semibold text-[var(--chat-text)] transition hover:bg-[var(--chat-surface-hover)] disabled:opacity-60"
              >
                Create a new account
              </button>
            </div>
          </div>
        </div>
      )}

      {/* App Theme Modal (Dark, Light, & Custom Themes) */}
      {effectiveModal === "theme" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm">
          <div className="auth-fade-up flex max-h-[86dvh] w-full max-w-md flex-col overflow-hidden rounded-3xl border border-[var(--chat-border)] bg-[var(--chat-modal-bg)] p-6 text-[var(--chat-text)] shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-[var(--chat-text)]">
                  Appearance &amp; Themes
                </h2>
                <p className="text-xs text-[var(--chat-text-muted)]">
                  Pick Dark, Light, or a custom color theme for Hiee!
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Close modal"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--chat-surface)] text-[var(--chat-text-muted)] transition hover:bg-[var(--chat-surface-hover)] hover:text-[var(--chat-text)]"
              >
                ✕
              </button>
            </div>

            {/* Quick Dark / Light Switcher */}
            <div className="mb-4 grid grid-cols-2 gap-2 rounded-2xl border border-[var(--chat-border)] bg-[var(--chat-surface)] p-1.5">
              <button
                type="button"
                onClick={() => onSelectAppTheme?.("hiee-midnight")}
                className={`flex items-center justify-center gap-2 rounded-xl py-2 text-xs font-bold transition ${
                  currentTheme.mode === "dark"
                    ? "bg-[var(--chat-pill-bg)] text-[var(--chat-pill-text)] shadow-sm"
                    : "text-[var(--chat-text-muted)] hover:text-[var(--chat-text)]"
                }`}
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="h-3.5 w-3.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                >
                  <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                </svg>
                Dark Mode
              </button>
              <button
                type="button"
                onClick={() => onSelectAppTheme?.("hiee-daylight")}
                className={`flex items-center justify-center gap-2 rounded-xl py-2 text-xs font-bold transition ${
                  currentTheme.mode === "light"
                    ? "bg-[var(--chat-pill-bg)] text-[var(--chat-pill-text)] shadow-sm"
                    : "text-[var(--chat-text-muted)] hover:text-[var(--chat-text)]"
                }`}
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="h-3.5 w-3.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                >
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2" />
                  <path d="M12 20v2" />
                  <path d="m4.93 4.93 1.41 1.41" />
                  <path d="m17.66 17.66 1.41 1.41" />
                  <path d="M2 12h2" />
                  <path d="M20 12h2" />
                  <path d="m6.34 17.66-1.41 1.41" />
                  <path d="m19.07 4.93-1.41 1.41" />
                </svg>
                Light Mode
              </button>
            </div>

            <div className="space-y-4 overflow-y-auto pr-1">
              {(["light", "dark"] as const).map((groupMode) => {
                const groupThemes = APP_THEMES.filter(
                  (t) => t.mode === groupMode
                );
                return (
                  <div key={groupMode}>
                    <p className="mb-2 px-1 text-[11px] font-bold uppercase tracking-wider text-[var(--chat-text-muted)]">
                      {groupMode === "light" ? "Light Themes" : "Dark Themes"}
                    </p>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {groupThemes.map((theme) => {
                        const selected = theme.id === currentTheme.id;
                        return (
                          <button
                            key={theme.id}
                            type="button"
                            onClick={() => {
                              onSelectAppTheme?.(theme.id);
                            }}
                            className={`flex items-center justify-between gap-2.5 rounded-2xl border p-3 text-left transition ${
                              selected
                                ? "border-[var(--chat-accent-soft)] bg-[var(--chat-surface-strong)]"
                                : "border-[var(--chat-border)] bg-[var(--chat-surface)] hover:bg-[var(--chat-surface-hover)]"
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span
                                className={`h-8 w-8 shrink-0 rounded-full bg-gradient-to-br ${theme.swatch} ring-2 ring-black/15`}
                              />
                              <div className="min-w-0">
                                <p className="truncate text-xs font-bold text-[var(--chat-text)]">
                                  {theme.name}
                                </p>
                                <p className="truncate text-[10px] text-[var(--chat-text-muted)]">
                                  {theme.tagline}
                                </p>
                              </div>
                            </div>
                            {selected && (
                              <span className="shrink-0 rounded-full bg-[var(--chat-pill-bg)] px-2 py-0.5 text-[10px] font-bold text-[var(--chat-pill-text)]">
                                Active
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
