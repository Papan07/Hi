"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { AuthUser } from "@/components/auth-portal";
import { getAppTheme, type AppThemeMode } from "@/lib/chat/themes";
import type { SerializedThread } from "@/lib/chat/server";

export type SettingsSection =
  | "account"
  | "privacy"
  | "notifications"
  | "chats"
  | "appearance"
  | "help";

export type ChatTextSize = "Small" | "Medium" | "Large";
export type ChatBubbleStyle = "Rounded" | "Compact" | "Pill";

interface ChatSettingsPanelProps {
  user: AuthUser;
  onUserUpdated: (nextUser: AuthUser) => void;
  onOpenProfilePhoto?: () => void;
  statusNote: string;
  onStatusNoteUpdated: (nextNote: string) => void;
  appThemeId: string;
  appMode: AppThemeMode;
  onSelectAppTheme: (themeId: string) => void;
  onOpenThemes: () => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  readReceiptsEnabled: boolean;
  onToggleReadReceipts: () => void;
  showOnlineStatus: boolean;
  onToggleShowOnlineStatus: () => void;
  enterKeySends: boolean;
  onToggleEnterKeySends: () => void;
  chatTextSize: ChatTextSize;
  onChangeChatTextSize: (size: ChatTextSize) => void;
  bubbleStyle: ChatBubbleStyle;
  onChangeBubbleStyle: (style: ChatBubbleStyle) => void;
  threads: SerializedThread[];
  mutedThreadIds: Set<string>;
  onUnmuteThread: (threadId: string) => void;
  blockedThreadIds: Set<string>;
  onUnblockThread: (threadId: string) => void;
  showMobileDetail: boolean;
  onSetShowMobileDetail: (show: boolean) => void;
}

const SETTINGS_CATEGORIES: Array<{ id: SettingsSection; label: string }> = [
  { id: "account", label: "Account" },
  { id: "privacy", label: "Privacy" },
  { id: "notifications", label: "Notifications" },
  { id: "chats", label: "Chats" },
  { id: "appearance", label: "Appearance" },
  { id: "help", label: "Help" },
];

const HELP_ARTICLES = [
  {
    id: "getting-started",
    title: "Getting started",
    subtitle: "Create your account and add contacts",
    detail:
      "Open the People tab to search registered Hiee! users by name, @username, or phone number, view their User ID, and start chatting right away.",
  },
  {
    id: "chats-groups",
    title: "Chats and groups",
    subtitle: "Messages, media and group tools",
    detail:
      "Send text, photos, camera captures, voice notes, and files inside any conversation. Double-click or tap any message to react, reply, edit, or pin.",
  },
  {
    id: "calls",
    title: "Calls",
    subtitle: "Voice and video call help",
    detail:
      "Use the video or phone icons in the top chat header or the Calls tab to place live WebRTC voice and video calls when your contact is online.",
  },
  {
    id: "privacy-safety",
    title: "Privacy and safety",
    subtitle: "Control who sees what",
    detail:
      "Adjust visibility controls, read receipts, online status, and blocked contacts from Settings → Privacy, or mute/block directly from the chat menu.",
  },
  {
    id: "report-problem",
    title: "Report a problem",
    subtitle: "Tell us what went wrong",
    detail:
      "Use the three-dot menu inside any chat to report spam or abuse, or contact support below with your User ID so we can inspect the issue.",
  },
] as const;

function SquareCheckbox({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-[5px] border transition ${checked
        ? "border-[#36558F] bg-[#36558F] text-white"
        : "border-[var(--chat-text-faint)] bg-transparent text-transparent hover:border-[var(--chat-accent)]"
        }`}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className="h-3.5 w-3.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <polyline points="20 6 9 17 4 12" />
      </svg>
    </button>
  );
}

function SelectPill({
  value,
  options,
  onChange,
  ariaLabel,
}: {
  value: string;
  options: readonly string[];
  onChange: (value: string) => void;
  ariaLabel: string;
}) {
  return (
    <select
      aria-label={ariaLabel}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="cursor-pointer rounded-xl border border-[var(--chat-border)] bg-[var(--chat-panel-bg,#FFFFFF)] px-3 py-1.5 text-xs font-semibold text-[var(--chat-text)] outline-none transition focus:border-[var(--chat-accent)]"
    >
      {options.map((opt) => (
        <option key={opt} value={opt}>
          {opt}
        </option>
      ))}
    </select>
  );
}

function ChevronRight() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-4 w-4 shrink-0 text-[var(--chat-text-muted)]"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <polyline points="9 18 15 12 9 6" />
    </svg>
  );
}

export function ChatSettingsPanel({
  user,
  onUserUpdated,
  onOpenProfilePhoto,
  statusNote,
  onStatusNoteUpdated,
  appThemeId,
  appMode,
  onSelectAppTheme,
  onOpenThemes,
  soundEnabled,
  onToggleSound,
  readReceiptsEnabled,
  onToggleReadReceipts,
  showOnlineStatus,
  onToggleShowOnlineStatus,
  enterKeySends,
  onToggleEnterKeySends,
  chatTextSize,
  onChangeChatTextSize,
  bubbleStyle,
  onChangeBubbleStyle,
  threads,
  mutedThreadIds,
  onUnmuteThread,
  blockedThreadIds,
  onUnblockThread,
  showMobileDetail,
  onSetShowMobileDetail,
}: ChatSettingsPanelProps) {
  const router = useRouter();
  const [section, setSection] = useState<SettingsSection>("account");
  const [editingFullProfile, setEditingFullProfile] = useState(false);

  // Account fields
  const [displayName, setDisplayName] = useState(user.name);
  const [aboutText, setAboutText] = useState(statusNote);
  const [username, setUsername] = useState(user.username ?? "");
  const [phoneNumber, setPhoneNumber] = useState(user.phoneNumber);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);

  // Privacy controls
  const [lastSeenVis, setLastSeenVis] = useState("Everyone");
  const [photoVis, setPhotoVis] = useState("Everyone");
  const [aboutVis, setAboutVis] = useState("Everyone");
  const [statusVis, setStatusVis] = useState("Everyone");
  const [twoStepPin, setTwoStepPin] = useState(false);
  const [appLock, setAppLock] = useState(false);
  const [showBlockedList, setShowBlockedList] = useState(false);

  // Notification controls
  const [showMsgPreview, setShowMsgPreview] = useState(true);
  const [notifSound, setNotifSound] = useState("Chime");
  const [groupNotifs, setGroupNotifs] = useState(true);
  const [onlyMentioned, setOnlyMentioned] = useState(false);
  const [callNotifs, setCallNotifs] = useState(true);
  const [ringtone, setRingtone] = useState("Sunrise");
  const [quietHours, setQuietHours] = useState(false);

  // Chats controls
  const [autoDownloadPhotos, setAutoDownloadPhotos] = useState("Wi-Fi only");
  const [autoDownloadVideos, setAutoDownloadVideos] = useState("Wi-Fi only");
  const [keepArchived, setKeepArchived] = useState(true);
  const [language, setLanguage] = useState("English");
  const [backupNotice, setBackupNotice] = useState<string | null>(null);

  // Appearance controls
  const [largeEmoji, setLargeEmoji] = useState(true);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [showLinkPreviews, setShowLinkPreviews] = useState(true);

  // Help controls
  const [helpQuery, setHelpQuery] = useState("");
  const [expandedArticle, setExpandedArticle] = useState<string | null>(null);
  const [showTerms, setShowTerms] = useState(false);
  const [supportNotice, setSupportNotice] = useState<string | null>(null);

  const currentTheme = getAppTheme(appThemeId);
  const isDarkMode = currentTheme.mode === "dark";
  const mutedThreads = threads.filter((t) => mutedThreadIds.has(t.id));
  const blockedThreads = threads.filter((t) => blockedThreadIds.has(t.id));

  const hasUnsavedAccountChanges =
    displayName.trim() !== user.name ||
    aboutText.trim() !== statusNote.trim() ||
    username.trim() !== (user.username ?? "") ||
    phoneNumber.trim() !== user.phoneNumber;

  async function handleSaveAccount(event?: React.FormEvent) {
    event?.preventDefault();
    setSaveError(null);
    setSaveMessage(null);
    setSaving(true);

    try {
      const nextName = displayName.trim() || user.name;
      const nextPhone = phoneNumber.trim() || user.phoneNumber;
      const nextUsername = username.trim();

      if (
        nextName !== user.name ||
        nextUsername !== (user.username ?? "") ||
        nextPhone !== user.phoneNumber
      ) {
        const res = await fetch("/api/auth/profile", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: nextName,
            username: nextUsername,
            number: nextPhone,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          user?: AuthUser;
          error?: string;
        };
        if (!res.ok || !data.user) {
          throw new Error(data.error || "Could not update profile.");
        }
        onUserUpdated(data.user);
      }

      if (aboutText.trim() !== statusNote.trim()) {
        const noteRes = await fetch("/api/chat/note", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ statusNote: aboutText }),
        });
        const noteData = (await noteRes.json().catch(() => ({}))) as {
          statusNote?: string | null;
        };
        if (noteRes.ok) {
          onStatusNoteUpdated(noteData.statusNote || "Available to chat ✨");
        }
      }

      setSaveMessage("Saved");
      setEditingFullProfile(false);
      router.refresh();
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : "Failed to save changes."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleLogout(target = "/login") {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push(target);
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  function toggleDarkMode() {
    onSelectAppTheme(isDarkMode ? "hiee-daylight" : "hiee-midnight");
  }

  function handleExportBackup() {
    const payload = {
      exportedAt: new Date().toISOString(),
      user: {
        id: user.id,
        name: user.name,
        username: user.username,
        email: user.email,
      },
      threadCount: threads.length,
      threads: threads.map((t) => ({
        id: t.id,
        name: t.name,
        handle: t.handle,
        lastMessageText: t.lastMessageText,
        lastMessageTime: t.lastMessageTime,
      })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "hiee-chats-backup.json";
    link.click();
    URL.revokeObjectURL(url);
    setBackupNotice("Backup downloaded just now");
  }

  const filteredArticles = HELP_ARTICLES.filter((article) => {
    const q = helpQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      article.title.toLowerCase().includes(q) ||
      article.subtitle.toLowerCase().includes(q) ||
      article.detail.toLowerCase().includes(q)
    );
  });

  return (
    <>
      {/* Middle Column: Settings Categories Card */}
      <section
        className={`relative flex h-full w-full shrink-0 flex-col overflow-hidden bg-[var(--chat-panel-bg,var(--chat-bg))] shadow-[0_12px_32px_rgba(35,34,52,0.06)] md:w-[220px] md:rounded-[26px] xl:w-[250px] ${showMobileDetail ? "hidden md:flex" : "flex"
          }`}
      >
        <div className="px-5 pt-6 pb-4">
          <h1 className="text-2xl font-extrabold tracking-tight text-[var(--chat-text)]">
            Settings
          </h1>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3.5 pb-24 md:pb-4">
          {SETTINGS_CATEGORIES.map((item) => {
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSection(item.id);
                  onSetShowMobileDetail(true);
                }}
                className={`flex w-full items-center rounded-2xl px-4 py-2.5 text-left text-sm font-semibold transition ${active
                  ? "bg-[var(--chat-surface-strong)] text-[var(--chat-text)]"
                  : "text-[var(--chat-text)] hover:bg-[var(--chat-surface)]"
                  }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </section>

      {/* Right Column: Settings Detail White Card */}
      <section
        className={`relative flex h-full flex-1 flex-col overflow-y-auto bg-[var(--chat-panel-bg,var(--chat-bg))] text-[var(--chat-text)] shadow-[0_12px_32px_rgba(35,34,52,0.06)] md:rounded-[26px] ${showMobileDetail ? "flex" : "hidden md:flex"
          }`}
      >
        <div className="flex w-full flex-col px-6 py-6 sm:px-9 sm:py-8">
          {/* Mobile Back Button */}
          <button
            type="button"
            onClick={() => onSetShowMobileDetail(false)}
            className="mb-4 inline-flex w-fit items-center gap-1.5 rounded-full bg-[var(--chat-surface)] px-3.5 py-1.5 text-xs font-semibold text-[var(--chat-text)] md:hidden"
          >
            &larr; Settings
          </button>

          {/* 1. ACCOUNT */}
          {section === "account" && (
            <div>
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <button
                    type="button"
                    onClick={() => onOpenProfilePhoto?.()}
                    aria-label="Change, edit, or remove profile photo"
                    title="Change profile photo"
                    className="group relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-[#D6E0EF] via-[#E4E9E6] to-[#EAECC9] text-sm font-bold text-[#232234] ring-2 ring-[var(--chat-border)] transition hover:opacity-95"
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
                    <span className="absolute inset-x-0 bottom-0 flex h-5 items-center justify-center bg-black/45 text-white opacity-0 transition group-hover:opacity-100">
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 24 24"
                        className="h-3 w-3"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                        <circle cx="12" cy="13" r="4" />
                      </svg>
                    </span>
                  </button>
                  <div>
                    <h2 className="text-lg font-extrabold tracking-tight text-[var(--chat-text)]">
                      {user.name}
                    </h2>
                    <div className="flex items-center gap-2.5">
                      <p className="text-xs text-[var(--chat-text-muted)]">
                        {showOnlineStatus ? "Online" : "Status hidden"}
                      </p>
                      {onOpenProfilePhoto && (
                        <button
                          type="button"
                          onClick={onOpenProfilePhoto}
                          className="text-xs font-semibold text-[var(--chat-accent)] hover:underline"
                        >
                          {user.avatarUrl ? "Change / Edit photo" : "Add photo"}
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setEditingFullProfile((prev) => !prev)}
                  className="rounded-full bg-[var(--chat-surface)] px-4 py-2 text-xs font-bold text-[var(--chat-text)] transition hover:bg-[var(--chat-surface-hover)]"
                >
                  {editingFullProfile ? "Close edit" : "Edit profile"}
                </button>
              </div>

              <form
                onSubmit={handleSaveAccount}
                className="mt-5 border-b border-[var(--chat-border)] pb-5"
              >
                <div className="flex flex-wrap items-end gap-3">
                  <div className="w-full sm:w-44">
                    <label
                      htmlFor="settings-display-name"
                      className="mb-1.5 block text-xs font-bold text-[var(--chat-text)]"
                    >
                      Display name
                    </label>
                    <input
                      id="settings-display-name"
                      type="text"
                      value={displayName}
                      onChange={(e) => {
                        setDisplayName(e.target.value);
                        setSaveMessage(null);
                      }}
                      placeholder="Your name"
                      className="w-full rounded-xl border border-[var(--chat-border)] bg-[var(--chat-panel-bg,#FFFFFF)] px-3.5 py-2 text-sm text-[var(--chat-text)] outline-none transition placeholder:text-[var(--chat-text-faint)] focus:border-[var(--chat-accent)]"
                    />
                  </div>

                  <div className="w-full sm:w-48">
                    <label
                      htmlFor="settings-about"
                      className="mb-1.5 block text-xs font-bold text-[var(--chat-text)]"
                    >
                      About
                    </label>
                    <input
                      id="settings-about"
                      type="text"
                      maxLength={60}
                      value={aboutText}
                      onChange={(e) => {
                        setAboutText(e.target.value);
                        setSaveMessage(null);
                      }}
                      placeholder="Say something"
                      className="w-full rounded-xl border border-[var(--chat-border)] bg-[var(--chat-panel-bg,#FFFFFF)] px-3.5 py-2 text-sm text-[var(--chat-text)] outline-none transition placeholder:text-[var(--chat-text-faint)] focus:border-[var(--chat-accent)]"
                    />
                  </div>

                  {(hasUnsavedAccountChanges || editingFullProfile) && (
                    <button
                      type="submit"
                      disabled={saving}
                      className="rounded-full bg-[var(--chat-pill-bg)] px-4 py-2 text-xs font-bold text-[var(--chat-pill-text)] transition hover:opacity-90 disabled:opacity-60"
                    >
                      {saving ? "Saving..." : "Save"}
                    </button>
                  )}

                  {saveMessage && !hasUnsavedAccountChanges && (
                    <span className="pb-2 text-xs font-semibold text-[#36C575]">
                      {saveMessage} ✓
                    </span>
                  )}
                </div>

                {editingFullProfile && (
                  <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label
                        htmlFor="settings-username-edit"
                        className="mb-1 block text-xs font-semibold text-[var(--chat-text-muted)]"
                      >
                        Username
                      </label>
                      <input
                        id="settings-username-edit"
                        type="text"
                        value={username}
                        onChange={(e) =>
                          setUsername(
                            e.target.value
                              .replace(/[^a-zA-Z0-9_.-]/g, "")
                              .slice(0, 24)
                          )
                        }
                        placeholder="papan07"
                        className="w-full rounded-xl border border-[var(--chat-border)] bg-[var(--chat-panel-bg,#FFFFFF)] px-3.5 py-2 text-sm text-[var(--chat-text)] outline-none focus:border-[var(--chat-accent)]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="settings-phone-edit"
                        className="mb-1 block text-xs font-semibold text-[var(--chat-text-muted)]"
                      >
                        Phone number
                      </label>
                      <input
                        id="settings-phone-edit"
                        type="tel"
                        value={phoneNumber}
                        onChange={(e) => setPhoneNumber(e.target.value)}
                        className="w-full rounded-xl border border-[var(--chat-border)] bg-[var(--chat-panel-bg,#FFFFFF)] px-3.5 py-2 text-sm text-[var(--chat-text)] outline-none focus:border-[var(--chat-accent)]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[var(--chat-text-muted)]">
                        Email
                      </label>
                      <input
                        type="email"
                        disabled
                        value={user.email}
                        className="w-full rounded-xl border border-[var(--chat-border)] bg-[var(--chat-surface)] px-3.5 py-2 text-sm text-[var(--chat-text-faint)]"
                      />
                    </div>
                  </div>
                )}

                {saveError && (
                  <p className="mt-2.5 text-xs font-medium text-red-500">
                    {saveError}
                  </p>
                )}
              </form>

              <div className="mt-5 space-y-5">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-bold text-[var(--chat-text)]">
                      Message notifications
                    </p>
                    <p className="text-xs text-[var(--chat-text-muted)]">
                      Sounds and banners for new messages
                    </p>
                  </div>
                  <SquareCheckbox
                    checked={soundEnabled}
                    onChange={onToggleSound}
                    label="Message notifications"
                  />
                </div>

                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-bold text-[var(--chat-text)]">
                      Read receipts
                    </p>
                    <p className="text-xs text-[var(--chat-text-muted)]">
                      Let people see when you read their messages
                    </p>
                  </div>
                  <SquareCheckbox
                    checked={readReceiptsEnabled}
                    onChange={onToggleReadReceipts}
                    label="Read receipts"
                  />
                </div>

                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-bold text-[var(--chat-text)]">
                      Show online status
                    </p>
                    <p className="text-xs text-[var(--chat-text-muted)]">
                      Let contacts see when you are online
                    </p>
                  </div>
                  <SquareCheckbox
                    checked={showOnlineStatus}
                    onChange={onToggleShowOnlineStatus}
                    label="Show online status"
                  />
                </div>

                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-bold text-[var(--chat-text)]">
                      Dark mode
                    </p>
                    <p className="text-xs text-[var(--chat-text-muted)]">
                      Use a darker look at night
                    </p>
                  </div>
                  <SquareCheckbox
                    checked={isDarkMode}
                    onChange={toggleDarkMode}
                    label="Dark mode"
                  />
                </div>
              </div>

              <div className="mt-7">
                <button
                  type="button"
                  disabled={loggingOut}
                  onClick={() => void handleLogout("/login")}
                  className="rounded-full bg-[var(--chat-surface)] px-5 py-2.5 text-xs font-bold text-[var(--chat-text)] transition hover:bg-[var(--chat-surface-hover)] disabled:opacity-60"
                >
                  {loggingOut ? "Logging out..." : "Log out"}
                </button>
              </div>
            </div>
          )}

          {/* 2. PRIVACY (matches design/privacy.png) */}
          {section === "privacy" && (
            <div className="space-y-6">
              <div>
                <h2 className="text-2xl font-extrabold tracking-tight text-[var(--chat-text)]">
                  Privacy
                </h2>
                <p className="mt-1 text-xs text-[var(--chat-text-muted)]">
                  Choose who can see your information.
                </p>
              </div>

              <div className="space-y-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--chat-text-muted)]">
                  WHO CAN SEE MY INFO
                </p>

                {(
                  [
                    {
                      label: "Last seen and online",
                      value: lastSeenVis,
                      onChange: setLastSeenVis,
                    },
                    {
                      label: "Profile photo",
                      value: photoVis,
                      onChange: setPhotoVis,
                    },
                    {
                      label: "About",
                      value: aboutVis,
                      onChange: setAboutVis,
                    },
                    {
                      label: "Status",
                      value: statusVis,
                      onChange: setStatusVis,
                    },
                  ] as const
                ).map((row) => (
                  <div
                    key={row.label}
                    className="flex items-center justify-between gap-4"
                  >
                    <span className="text-sm font-bold text-[var(--chat-text)]">
                      {row.label}
                    </span>
                    <SelectPill
                      ariaLabel={row.label}
                      value={row.value}
                      options={["Everyone", "My contacts", "Nobody"]}
                      onChange={row.onChange}
                    />
                  </div>
                ))}
              </div>

              <div className="space-y-4 pt-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--chat-text-muted)]">
                  SECURITY
                </p>

                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-bold text-[var(--chat-text)]">
                      Read receipts
                    </p>
                    <p className="text-xs text-[var(--chat-text-muted)]">
                      Show blue ticks when you read messages
                    </p>
                  </div>
                  <SquareCheckbox
                    checked={readReceiptsEnabled}
                    onChange={onToggleReadReceipts}
                    label="Read receipts"
                  />
                </div>

                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-bold text-[var(--chat-text)]">
                      Two-step verification
                    </p>
                    <p className="text-xs text-[var(--chat-text-muted)]">
                      Ask for a PIN when you sign in
                    </p>
                  </div>
                  <SquareCheckbox
                    checked={twoStepPin}
                    onChange={() => setTwoStepPin((prev) => !prev)}
                    label="Two-step verification"
                  />
                </div>

                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-bold text-[var(--chat-text)]">
                      App lock
                    </p>
                    <p className="text-xs text-[var(--chat-text-muted)]">
                      Ask for your fingerprint to open the app
                    </p>
                  </div>
                  <SquareCheckbox
                    checked={appLock}
                    onChange={() => setAppLock((prev) => !prev)}
                    label="App lock"
                  />
                </div>

                <div>
                  <button
                    type="button"
                    onClick={() => setShowBlockedList((prev) => !prev)}
                    className="flex w-full items-center justify-between gap-4 rounded-2xl py-1 text-left transition hover:opacity-85"
                  >
                    <div>
                      <p className="text-sm font-bold text-[var(--chat-text)]">
                        Blocked contacts
                      </p>
                      <p className="text-xs text-[var(--chat-text-muted)]">
                        {blockedThreads.length === 1
                          ? "1 person"
                          : `${blockedThreads.length} people`}
                      </p>
                    </div>
                    <ChevronRight />
                  </button>

                  {showBlockedList && (
                    <div className="mt-3 space-y-2 rounded-2xl bg-[var(--chat-surface)] p-3.5">
                      {blockedThreads.length === 0 &&
                        mutedThreads.length === 0 ? (
                        <p className="text-xs text-[var(--chat-text-muted)]">
                          No blocked or muted contacts.
                        </p>
                      ) : (
                        <>
                          {blockedThreads.map((t) => (
                            <div
                              key={t.id}
                              className="flex items-center justify-between rounded-xl bg-[var(--chat-panel-bg,#FFFFFF)] px-3 py-2"
                            >
                              <span className="text-xs font-bold text-[var(--chat-text)]">
                                {t.name}
                              </span>
                              <button
                                type="button"
                                onClick={() => onUnblockThread(t.id)}
                                className="rounded-full bg-[var(--chat-pill-bg)] px-3 py-1 text-[11px] font-bold text-[var(--chat-pill-text)]"
                              >
                                Unblock
                              </button>
                            </div>
                          ))}
                          {mutedThreads.map((t) => (
                            <div
                              key={t.id}
                              className="flex items-center justify-between rounded-xl bg-[var(--chat-panel-bg,#FFFFFF)] px-3 py-2"
                            >
                              <span className="text-xs font-semibold text-[var(--chat-text)]">
                                {t.name} (Muted)
                              </span>
                              <button
                                type="button"
                                onClick={() => onUnmuteThread(t.id)}
                                className="rounded-full bg-[var(--chat-surface)] px-3 py-1 text-[11px] font-semibold text-[var(--chat-text)]"
                              >
                                Unmute
                              </button>
                            </div>
                          ))}
                        </>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* 3. NOTIFICATIONS (matches design/notifications.png) */}
          {section === "notifications" && (
            <div className="space-y-6">
              <div>
                <h2 className="text-2xl font-extrabold tracking-tight text-[var(--chat-text)]">
                  Notifications
                </h2>
                <p className="mt-1 text-xs text-[var(--chat-text-muted)]">
                  Control how Hiee! alerts you.
                </p>
              </div>

              <div className="space-y-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--chat-text-muted)]">
                  MESSAGES
                </p>

                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-bold text-[var(--chat-text)]">
                      Message notifications
                    </p>
                    <p className="text-xs text-[var(--chat-text-muted)]">
                      Banners for new messages
                    </p>
                  </div>
                  <SquareCheckbox
                    checked={soundEnabled}
                    onChange={onToggleSound}
                    label="Message notifications"
                  />
                </div>

                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-bold text-[var(--chat-text)]">
                      Show message preview
                    </p>
                    <p className="text-xs text-[var(--chat-text-muted)]">
                      Display text in the banner
                    </p>
                  </div>
                  <SquareCheckbox
                    checked={showMsgPreview}
                    onChange={() => setShowMsgPreview((prev) => !prev)}
                    label="Show message preview"
                  />
                </div>

                <div className="flex items-center justify-between gap-4">
                  <span className="text-sm font-bold text-[var(--chat-text)]">
                    Notification sound
                  </span>
                  <SelectPill
                    ariaLabel="Notification sound"
                    value={notifSound}
                    options={["Chime", "Pop", "Soft Bell", "Silent"]}
                    onChange={setNotifSound}
                  />
                </div>
              </div>

              <div className="space-y-4 pt-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--chat-text-muted)]">
                  GROUPS
                </p>

                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-bold text-[var(--chat-text)]">
                      Group notifications
                    </p>
                    <p className="text-xs text-[var(--chat-text-muted)]">
                      Banners for group messages
                    </p>
                  </div>
                  <SquareCheckbox
                    checked={groupNotifs}
                    onChange={() => setGroupNotifs((prev) => !prev)}
                    label="Group notifications"
                  />
                </div>

                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-bold text-[var(--chat-text)]">
                      Only when mentioned
                    </p>
                    <p className="text-xs text-[var(--chat-text-muted)]">
                      Mute everything except @mentions
                    </p>
                  </div>
                  <SquareCheckbox
                    checked={onlyMentioned}
                    onChange={() => setOnlyMentioned((prev) => !prev)}
                    label="Only when mentioned"
                  />
                </div>
              </div>

              <div className="space-y-4 pt-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--chat-text-muted)]">
                  CALLS
                </p>

                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-bold text-[var(--chat-text)]">
                      Call notifications
                    </p>
                    <p className="text-xs text-[var(--chat-text-muted)]">
                      Ring for incoming calls
                    </p>
                  </div>
                  <SquareCheckbox
                    checked={callNotifs}
                    onChange={() => setCallNotifs((prev) => !prev)}
                    label="Call notifications"
                  />
                </div>

                <div className="flex items-center justify-between gap-4">
                  <span className="text-sm font-bold text-[var(--chat-text)]">
                    Ringtone
                  </span>
                  <SelectPill
                    ariaLabel="Ringtone"
                    value={ringtone}
                    options={["Sunrise", "Horizon", "Classic", "Echo"]}
                    onChange={setRingtone}
                  />
                </div>
              </div>

              <div className="space-y-4 pt-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--chat-text-muted)]">
                  QUIET HOURS
                </p>

                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-bold text-[var(--chat-text)]">
                      Do not disturb at night
                    </p>
                    <p className="text-xs text-[var(--chat-text-muted)]">
                      Mute notifications from 10 PM to 7 AM
                    </p>
                  </div>
                  <SquareCheckbox
                    checked={quietHours}
                    onChange={() => setQuietHours((prev) => !prev)}
                    label="Do not disturb at night"
                  />
                </div>
              </div>
            </div>
          )}

          {/* 4. CHATS (matches design/chats.png) */}
          {section === "chats" && (
            <div className="space-y-6">
              <div>
                <h2 className="text-2xl font-extrabold tracking-tight text-[var(--chat-text)]">
                  Chats
                </h2>
                <p className="mt-1 text-xs text-[var(--chat-text-muted)]">
                  Wallpaper, media and chat history.
                </p>
              </div>

              <div className="space-y-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--chat-text-muted)]">
                  DISPLAY
                </p>

                <button
                  type="button"
                  onClick={onOpenThemes}
                  className="flex w-full items-center justify-between gap-4 text-left transition hover:opacity-85"
                >
                  <div>
                    <p className="text-sm font-bold text-[var(--chat-text)]">
                      Chat wallpaper
                    </p>
                    <p className="text-xs text-[var(--chat-text-muted)]">
                      {currentTheme.name}
                    </p>
                  </div>
                  <ChevronRight />
                </button>

                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-bold text-[var(--chat-text)]">
                      Enter key sends
                    </p>
                    <p className="text-xs text-[var(--chat-text-muted)]">
                      Press Enter to send a message
                    </p>
                  </div>
                  <SquareCheckbox
                    checked={enterKeySends}
                    onChange={onToggleEnterKeySends}
                    label="Enter key sends"
                  />
                </div>
              </div>

              <div className="space-y-4 pt-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--chat-text-muted)]">
                  MEDIA
                </p>

                <div className="flex items-center justify-between gap-4">
                  <span className="text-sm font-bold text-[var(--chat-text)]">
                    Auto-download photos
                  </span>
                  <SelectPill
                    ariaLabel="Auto-download photos"
                    value={autoDownloadPhotos}
                    options={["Wi-Fi only", "Always", "Never"]}
                    onChange={setAutoDownloadPhotos}
                  />
                </div>

                <div className="flex items-center justify-between gap-4">
                  <span className="text-sm font-bold text-[var(--chat-text)]">
                    Auto-download videos
                  </span>
                  <SelectPill
                    ariaLabel="Auto-download videos"
                    value={autoDownloadVideos}
                    options={["Wi-Fi only", "Always", "Never"]}
                    onChange={setAutoDownloadVideos}
                  />
                </div>
              </div>

              <div className="space-y-4 pt-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--chat-text-muted)]">
                  HISTORY
                </p>

                <button
                  type="button"
                  onClick={handleExportBackup}
                  className="flex w-full items-center justify-between gap-4 text-left transition hover:opacity-85"
                >
                  <div>
                    <p className="text-sm font-bold text-[var(--chat-text)]">
                      Back up chats
                    </p>
                    <p className="text-xs text-[var(--chat-text-muted)]">
                      {backupNotice ?? `${threads.length} conversations ready to export`}
                    </p>
                  </div>
                  <ChevronRight />
                </button>

                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-bold text-[var(--chat-text)]">
                      Keep chats archived
                    </p>
                    <p className="text-xs text-[var(--chat-text-muted)]">
                      Archived chats stay archived on new messages
                    </p>
                  </div>
                  <SquareCheckbox
                    checked={keepArchived}
                    onChange={() => setKeepArchived((prev) => !prev)}
                    label="Keep chats archived"
                  />
                </div>

                <div className="flex items-center justify-between gap-4">
                  <span className="text-sm font-bold text-[var(--chat-text)]">
                    Language
                  </span>
                  <SelectPill
                    ariaLabel="Language"
                    value={language}
                    options={["English", "Hindi", "Bengali", "Spanish"]}
                    onChange={setLanguage}
                  />
                </div>
              </div>
            </div>
          )}

          {/* 5. APPEARANCE (matches design/appearance.png) */}
          {section === "appearance" && (
            <div className="space-y-6">
              <div>
                <h2 className="text-2xl font-extrabold tracking-tight text-[var(--chat-text)]">
                  Appearance
                </h2>
                <p className="mt-1 text-xs text-[var(--chat-text-muted)]">
                  Make Hiee! look the way you like.
                </p>
              </div>

              {/* Theme Banner matching appearance.png */}
              <button
                type="button"
                onClick={onOpenThemes}
                style={{
                  background:
                    appMode === "dark"
                      ? "linear-gradient(90deg, #252134 0%, #2B263B 54%, #352938 100%)"
                      : "linear-gradient(90deg, #DCE4E1 0%, #E7EBE4 54%, #F4EAE0 100%)",
                }}
                className="flex w-full items-center justify-between gap-4 rounded-2xl px-4 py-3.5 text-left transition hover:opacity-95"
              >
                <div className="flex items-center gap-3.5">
                  {/* Two mini stacked pill bubbles matching appearance.png */}
                  <div className="flex flex-col gap-1">
                    <span className="h-2 w-8 rounded-full bg-white shadow-xs" />
                    <span
                      style={{
                        background: currentTheme.vars["--chat-bubble-me-bg"],
                      }}
                      className="ml-3 h-2 w-6 rounded-full"
                    />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-[var(--chat-text)]">
                      Theme: {currentTheme.name}
                    </p>
                    <p className="text-xs text-[var(--chat-text-muted)]">
                      Change colors and accent
                    </p>
                  </div>
                </div>
                <ChevronRight />
              </button>

              <div className="space-y-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--chat-text-muted)]">
                  CHAT LOOK
                </p>

                <div className="flex items-center justify-between gap-4">
                  <span className="text-sm font-bold text-[var(--chat-text)]">
                    Text size
                  </span>
                  <SelectPill
                    ariaLabel="Text size"
                    value={chatTextSize}
                    options={["Small", "Medium", "Large"]}
                    onChange={(v) => onChangeChatTextSize(v as ChatTextSize)}
                  />
                </div>

                <div className="flex items-center justify-between gap-4">
                  <span className="text-sm font-bold text-[var(--chat-text)]">
                    Bubble style
                  </span>
                  <SelectPill
                    ariaLabel="Bubble style"
                    value={bubbleStyle}
                    options={["Rounded", "Compact", "Pill"]}
                    onChange={(v) => onChangeBubbleStyle(v as ChatBubbleStyle)}
                  />
                </div>

                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-bold text-[var(--chat-text)]">
                      Large emoji
                    </p>
                    <p className="text-xs text-[var(--chat-text-muted)]">
                      Show emoji bigger in messages
                    </p>
                  </div>
                  <SquareCheckbox
                    checked={largeEmoji}
                    onChange={() => setLargeEmoji((prev) => !prev)}
                    label="Large emoji"
                  />
                </div>
              </div>

              <div className="space-y-4 pt-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--chat-text-muted)]">
                  MOTION
                </p>

                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-bold text-[var(--chat-text)]">
                      Reduce motion
                    </p>
                    <p className="text-xs text-[var(--chat-text-muted)]">
                      Fewer animations
                    </p>
                  </div>
                  <SquareCheckbox
                    checked={reduceMotion}
                    onChange={() => setReduceMotion((prev) => !prev)}
                    label="Reduce motion"
                  />
                </div>

                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-bold text-[var(--chat-text)]">
                      Show link previews
                    </p>
                    <p className="text-xs text-[var(--chat-text-muted)]">
                      Show a card for links in chat
                    </p>
                  </div>
                  <SquareCheckbox
                    checked={showLinkPreviews}
                    onChange={() => setShowLinkPreviews((prev) => !prev)}
                    label="Show link previews"
                  />
                </div>
              </div>
            </div>
          )}

          {/* 6. HELP (matches design/help.png) */}
          {section === "help" && (
            <div className="space-y-5">
              <div>
                <h2 className="text-2xl font-extrabold tracking-tight text-[var(--chat-text)]">
                  Help
                </h2>
                <p className="mt-1 text-xs text-[var(--chat-text-muted)]">
                  Find answers or reach our team.
                </p>
              </div>

              {/* Search help articles pill */}
              <input
                type="search"
                value={helpQuery}
                onChange={(e) => setHelpQuery(e.target.value)}
                placeholder="Search help articles"
                className="w-full rounded-full bg-[var(--chat-input-bg)] px-5 py-2.5 text-sm text-[var(--chat-text)] outline-none transition placeholder:text-[var(--chat-text-faint)] focus:ring-2 focus:ring-[var(--chat-accent)]/25"
              />

              {/* Article Rows */}
              <div className="space-y-3.5 pt-1">
                {filteredArticles.map((article) => {
                  const open = expandedArticle === article.id;
                  return (
                    <div key={article.id}>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedArticle(open ? null : article.id)
                        }
                        className="flex w-full items-center justify-between gap-4 text-left transition hover:opacity-85"
                      >
                        <div>
                          <p className="text-sm font-bold text-[var(--chat-text)]">
                            {article.title}
                          </p>
                          <p className="text-xs text-[var(--chat-text-muted)]">
                            {article.subtitle}
                          </p>
                        </div>
                        <ChevronRight />
                      </button>
                      {open && (
                        <p className="mt-2 rounded-2xl bg-[var(--chat-surface)] px-4 py-3 text-xs leading-relaxed text-[var(--chat-text-muted)]">
                          {article.detail}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* ABOUT */}
              <div className="space-y-3 pt-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--chat-text-muted)]">
                  ABOUT
                </p>

                <button
                  type="button"
                  onClick={() => setShowTerms((prev) => !prev)}
                  className="flex w-full items-center justify-between gap-4 text-left transition hover:opacity-85"
                >
                  <span className="text-sm font-bold text-[var(--chat-text)]">
                    Terms and privacy policy
                  </span>
                  <ChevronRight />
                </button>

                {showTerms && (
                  <div className="rounded-2xl bg-[var(--chat-surface)] px-4 py-3 text-xs leading-relaxed text-[var(--chat-text-muted)]">
                    Hiee! uses verified email OTP authentication and private
                    peer-to-peer WebRTC calls. Your User ID:{" "}
                    <code className="font-mono font-semibold text-[var(--chat-text)]">
                      {user.id}
                    </code>
                  </div>
                )}
              </div>

              {/* Still stuck? Olive Card */}
              <div
                className={`rounded-2xl p-5 ${appMode === "dark"
                  ? "border border-[var(--chat-border)] bg-[#2C3325] text-[#F1F5DC]"
                  : "bg-[#EAECC9] text-[#232234]"
                  }`}
              >
                <p className="text-xs font-bold">Still stuck?</p>
                <p className="mt-1 text-xs opacity-80">
                  Our team answers within a day.
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard
                        .writeText(`User ID: ${user.id} (${user.email})`)
                        .catch(() => { });
                      setSupportNotice(
                        `Copied your User ID (${user.id}) for support!`
                      );
                    }}
                    className="rounded-full bg-[var(--chat-pill-bg)] px-5 py-2 text-xs font-bold text-[var(--chat-pill-text)] transition hover:opacity-90"
                  >
                    Contact support
                  </button>
                  {supportNotice && (
                    <span className="text-xs font-semibold">
                      {supportNotice}
                    </span>
                  )}
                </div>
              </div>

              <p className="text-xs text-[var(--chat-text-muted)]">
                Version 1.0
              </p>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
