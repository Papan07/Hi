"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { logoutAndNavigate } from "@/lib/auth/client-logout";
import type { AuthUser } from "@/components/auth-portal";
import type {
  PrivacySettingsData,
  VisibilityOption,
} from "@/lib/chat/privacy";
import {
  NOTIFICATION_SOUND_OPTIONS,
  RINGTONE_OPTIONS,
  isWithinQuietHours,
  type NotificationSettingsData,
  type NotificationSoundOption,
  type RingtoneOption,
} from "@/lib/chat/notifications";
import {
  getBrowserNotificationPermission,
  notifyIncomingMessage,
  playMessageNotificationSound,
  previewRingtone,
  requestNotificationPermissionExplicit,
} from "@/lib/chat/sound-effects";
import {
  AUTO_DOWNLOAD_OPTIONS,
  LANGUAGE_OPTIONS,
  getChatStrings,
  type AppLanguageOption,
  type AutoDownloadOption,
  type ChatSettingsData,
} from "@/lib/chat/chat-settings";
import {
  BUBBLE_STYLE_OPTIONS,
  TEXT_SIZE_OPTIONS,
  type AppearanceSettingsData,
} from "@/lib/chat/appearance";
import { getAppTheme, type AppThemeMode } from "@/lib/chat/themes";
import type { SerializedThread } from "@/lib/chat/server";
import {
  CURRENT_APP_VERSION,
  compareAppVersions,
} from "@/lib/app-version";

export type SettingsSection =
  | "account"
  | "privacy"
  | "notifications"
  | "chats"
  | "appearance"
  | "help"
  | "app-version";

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
  chatTextSize: ChatTextSize;
  onChangeChatTextSize: (size: ChatTextSize) => void;
  bubbleStyle: ChatBubbleStyle;
  onChangeBubbleStyle: (style: ChatBubbleStyle) => void;
  threads: SerializedThread[];
  mutedThreadIds: Set<string>;
  onUnmuteThread: (threadId: string) => void;
  blockedThreadIds: Set<string>;
  onBlockThread?: (threadId: string) => void;
  onUnblockThread: (threadId: string) => void;
  privacySettings: PrivacySettingsData;
  onUpdatePrivacy: (
    patch: Partial<PrivacySettingsData> & {
      twoStepAction?: "enable" | "disable";
      twoStepPin?: string;
    }
  ) => Promise<{ ok: boolean; error?: string }>;
  notificationSettings: NotificationSettingsData;
  onUpdateNotifications: (
    patch: Partial<NotificationSettingsData>
  ) => Promise<{ ok: boolean; error?: string }>;
  chatSettings: ChatSettingsData;
  onUpdateChatSettings: (
    patch: Partial<ChatSettingsData>
  ) => Promise<{ ok: boolean; error?: string }>;
  archivedCount: number;
  onOpenArchivedChats: () => void;
  onUnarchiveAllChats: () => void;
  onExportChatsBackup: () => Promise<{
    threadCount: number;
    messageCount: number;
  }>;
  appearanceSettings: AppearanceSettingsData;
  onUpdateAppearanceSettings: (
    patch: Partial<AppearanceSettingsData>
  ) => Promise<{ ok: boolean; error?: string }>;
  appLockEnabled: boolean;
  onSaveAppLock: (pin: string | null) => void;
  onLockNow: () => void;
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
  { id: "app-version", label: "App Version" },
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
      "Use the three-dot menu inside any chat to report spam or abuse, or contact our team at hieechatofficial@gmail.com with your User ID so we can inspect the issue.",
  },
] as const;

const SUPPORT_EMAIL = "hieechatofficial@gmail.com";
const SUPPORT_CATEGORIES = [
  "Bug report",
  "Account & Login",
  "Calls & Audio",
  "Notifications",
  "Safety & Abuse",
  "Other",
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
  chatTextSize,
  onChangeChatTextSize,
  bubbleStyle,
  onChangeBubbleStyle,
  threads,
  mutedThreadIds,
  onUnmuteThread,
  blockedThreadIds,
  onBlockThread,
  onUnblockThread,
  privacySettings,
  onUpdatePrivacy,
  notificationSettings,
  onUpdateNotifications,
  chatSettings,
  onUpdateChatSettings,
  archivedCount,
  onOpenArchivedChats,
  onUnarchiveAllChats,
  onExportChatsBackup,
  appearanceSettings,
  onUpdateAppearanceSettings,
  appLockEnabled,
  onSaveAppLock,
  onLockNow,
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

  // Security: change password via OTP
  const [passwordPanelOpen, setPasswordPanelOpen] = useState(false);
  const [pwStep, setPwStep] = useState<"idle" | "otp">("idle");
  const [pwOtp, setPwOtp] = useState("");
  const [pwNewPassword, setPwNewPassword] = useState("");
  const [pwLoading, setPwLoading] = useState(false);
  const [pwMessage, setPwMessage] = useState<string | null>(null);
  const [pwError, setPwError] = useState<string | null>(null);

  // Danger Zone: delete account
  const [deletePanelOpen, setDeletePanelOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Privacy controls
  const [privacyNotice, setPrivacyNotice] = useState<string | null>(null);
  const [privacyError, setPrivacyError] = useState<string | null>(null);
  const [twoStepPanelOpen, setTwoStepPanelOpen] = useState(false);
  const [twoStepPinInput, setTwoStepPinInput] = useState("");
  const [savingPrivacy, setSavingPrivacy] = useState(false);
  const [appLockPanelOpen, setAppLockPanelOpen] = useState(false);
  const [appLockPinInput, setAppLockPinInput] = useState("");
  const [showBlockedList, setShowBlockedList] = useState(false);
  const [blockCandidateId, setBlockCandidateId] = useState("");

  // Notification controls
  const [notifNotice, setNotifNotice] = useState<string | null>(null);
  const [notifError, setNotifError] = useState<string | null>(null);
  const [savingNotif, setSavingNotif] = useState(false);
  const [browserNotifPerm, setBrowserNotifPerm] = useState<
    NotificationPermission | "unsupported"
  >("default");
  const [hasNativeNotifyBridge, setHasNativeNotifyBridge] = useState(false);

  useEffect(() => {
    void Promise.resolve().then(() => {
      setBrowserNotifPerm(getBrowserNotificationPermission());
      setHasNativeNotifyBridge(
        typeof window !== "undefined" &&
          Boolean(window.HieeNativeNotify?.showMessageNotification)
      );
    });
  }, []);

  async function updateNotificationField(
    patch: Partial<NotificationSettingsData>
  ) {
    setNotifError(null);
    setNotifNotice(null);
    setSavingNotif(true);
    const res = await onUpdateNotifications(patch);
    setSavingNotif(false);
    if (res.ok) {
      setNotifNotice("Notification settings saved ✓");
    } else {
      setNotifError(res.error || "Failed to save notification settings.");
    }
  }

  // Chats controls
  const [chatsNotice, setChatsNotice] = useState<string | null>(null);
  const [chatsError, setChatsError] = useState<string | null>(null);
  const [savingChats, setSavingChats] = useState(false);
  const [backingUpChats, setBackingUpChats] = useState(false);
  const [backupNotice, setBackupNotice] = useState<string | null>(null);
  const chatStrings = getChatStrings(chatSettings.language);

  async function updateChatField(patch: Partial<ChatSettingsData>) {
    setChatsError(null);
    setChatsNotice(null);
    setSavingChats(true);
    const res = await onUpdateChatSettings(patch);
    setSavingChats(false);
    if (res.ok) {
      setChatsNotice("Chat settings saved ✓");
    } else {
      setChatsError(res.error || "Failed to save chat settings.");
    }
  }

  // Appearance controls
  const [appearanceNotice, setAppearanceNotice] = useState<string | null>(null);
  const [appearanceError, setAppearanceError] = useState<string | null>(null);
  const [savingAppearance, setSavingAppearance] = useState(false);

  async function updateAppearanceField(
    patch: Partial<AppearanceSettingsData>
  ) {
    setAppearanceError(null);
    setAppearanceNotice(null);
    setSavingAppearance(true);
    const res = await onUpdateAppearanceSettings(patch);
    setSavingAppearance(false);
    if (res.ok) {
      setAppearanceNotice("Appearance saved ✓");
    } else {
      setAppearanceError(res.error || "Failed to save appearance settings.");
    }
  }

  // Help controls
  const [helpQuery, setHelpQuery] = useState("");
  const [expandedArticle, setExpandedArticle] = useState<string | null>(null);
  const [showTerms, setShowTerms] = useState(false);
  const [supportFormOpen, setSupportFormOpen] = useState(false);
  const [supportCategory, setSupportCategory] =
    useState<(typeof SUPPORT_CATEGORIES)[number]>("Bug report");
  const [supportSubject, setSupportSubject] = useState("");
  const [supportMessage, setSupportMessage] = useState("");
  const [includeDiagnostics, setIncludeDiagnostics] = useState(true);
  const [sendingSupport, setSendingSupport] = useState(false);
  const [supportNotice, setSupportNotice] = useState<string | null>(null);
  const [supportError, setSupportError] = useState<string | null>(null);
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [copiedUserId, setCopiedUserId] = useState(false);

  // App version & update check
  const clientBuildId = process.env.NEXT_PUBLIC_BUILD_ID || CURRENT_APP_VERSION;
  const [isNativeCapacitor, setIsNativeCapacitor] = useState(false);
  const [installedAppVersion, setInstalledAppVersion] =
    useState<string>(CURRENT_APP_VERSION);
  const [latestAppVersion, setLatestAppVersion] =
    useState<string>(CURRENT_APP_VERSION);
  const [latestBuildId, setLatestBuildId] = useState<string>(clientBuildId);
  const [appUpdateUrl, setAppUpdateUrl] = useState<string | null>(null);
  const [checkingUpdates, setCheckingUpdates] = useState(false);
  const [updateCheckNotice, setUpdateCheckNotice] = useState<string | null>(
    null
  );

  const hasNewerVersion =
    compareAppVersions(latestAppVersion, installedAppVersion) > 0;
  const hasNewerBuild =
    !isNativeCapacitor &&
    Boolean(latestBuildId) &&
    Boolean(clientBuildId) &&
    latestBuildId !== clientBuildId;
  const updateAvailable = hasNewerVersion || hasNewerBuild;

  async function checkForAppUpdates(manual = false) {
    if (manual) {
      setCheckingUpdates(true);
      setUpdateCheckNotice(null);
    }
    try {
      const res = await fetch("/api/app/version", { cache: "no-store" });
      if (!res.ok) {
        if (manual) setUpdateCheckNotice("Could not check for updates.");
        return;
      }
      const data = (await res.json()) as {
        latestVersion?: string;
        latestApkVersion?: string;
        latestBuildId?: string;
        updateUrl?: string | null;
      };
      const resolvedLatestRaw = isNativeCapacitor
        ? data.latestApkVersion || data.latestVersion
        : data.latestVersion;
      const resolvedLatest =
        typeof resolvedLatestRaw === "string" && resolvedLatestRaw.trim()
          ? resolvedLatestRaw.trim()
          : CURRENT_APP_VERSION;
      const resolvedBuildId =
        typeof data.latestBuildId === "string" && data.latestBuildId.trim()
          ? data.latestBuildId.trim()
          : resolvedLatest;
      setLatestAppVersion(resolvedLatest);
      setLatestBuildId(resolvedBuildId);
      setAppUpdateUrl(data.updateUrl ?? null);
      if (manual) {
        const isNewer =
          compareAppVersions(resolvedLatest, installedAppVersion) > 0 ||
          (!isNativeCapacitor && resolvedBuildId !== clientBuildId);
        setUpdateCheckNotice(
          isNewer
            ? `New update available (v${resolvedLatest})!`
            : `You are on the latest version (v${installedAppVersion}) ✓`
        );
      }
    } catch {
      if (manual) setUpdateCheckNotice("Could not check for updates.");
    } finally {
      if (manual) setCheckingUpdates(false);
    }
  }

  useEffect(() => {
    let active = true;
    let nativeBridgeAvailable = false;
    void Promise.resolve().then(() => {
      if (!active || typeof window === "undefined") return;
      const bridge = (
        window as unknown as {
          HieeNativeCall?: { getAppVersion?: () => string };
        }
      ).HieeNativeCall;
      nativeBridgeAvailable = Boolean(bridge?.getAppVersion);
      if (nativeBridgeAvailable) {
        setIsNativeCapacitor(true);
      }
      const nativeVer = bridge?.getAppVersion?.();
      if (typeof nativeVer === "string" && nativeVer.trim()) {
        setInstalledAppVersion(nativeVer.trim());
      }
    });
    void fetch("/api/app/version", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            latestVersion?: string;
            latestApkVersion?: string;
            latestBuildId?: string;
            updateUrl?: string | null;
          } | null
        ) => {
          if (!active || !data) return;
          const resolvedRaw = nativeBridgeAvailable
            ? data.latestApkVersion || data.latestVersion
            : data.latestVersion;
          if (typeof resolvedRaw === "string" && resolvedRaw.trim()) {
            setLatestAppVersion(resolvedRaw.trim());
          }
          if (typeof data.latestBuildId === "string" && data.latestBuildId.trim()) {
            setLatestBuildId(data.latestBuildId.trim());
          }
          setAppUpdateUrl(data.updateUrl ?? null);
        }
      )
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  async function handleApplyAppUpdate() {
    if (appUpdateUrl && typeof window !== "undefined") {
      window.open(appUpdateUrl, "_blank", "noopener,noreferrer");
      return;
    }
    if (isNativeCapacitor) {
      setUpdateCheckNotice(
        `v${latestAppVersion} is available, but no APK download link is published yet.`
      );
      return;
    }
    if (typeof window !== "undefined") {
      if ("serviceWorker" in navigator) {
        try {
          const regs = await navigator.serviceWorker.getRegistrations();
          await Promise.all(regs.map((r) => r.update()));
        } catch {
          // Ignore SW update errors.
        }
      }
      window.location.reload();
    }
  }

  async function handleSubmitSupport(event: React.FormEvent) {
    event.preventDefault();
    setSupportError(null);
    setSupportNotice(null);
    setSendingSupport(true);
    try {
      const diagnostics = includeDiagnostics
        ? [
            `App Version: Hiee! v${CURRENT_APP_VERSION}`,
            `Theme: ${appThemeId}`,
            typeof navigator !== "undefined"
              ? `Platform: ${navigator.platform || "unknown"}`
              : null,
            typeof navigator !== "undefined"
              ? `UserAgent: ${navigator.userAgent.slice(0, 140)}`
              : null,
          ]
            .filter(Boolean)
            .join("\n")
        : null;

      const res = await fetch("/api/support", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category: supportCategory,
          subject: supportSubject.trim(),
          message: supportMessage.trim(),
          diagnostics,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        sentTo?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || "Could not send support message.");
      }
      setSupportSubject("");
      setSupportMessage("");
      setSupportFormOpen(false);
      setSupportNotice(
        `Support request sent to ${data.sentTo || SUPPORT_EMAIL} ✓`
      );
    } catch (err) {
      setSupportError(
        err instanceof Error ? err.message : "Could not send support message."
      );
    } finally {
      setSendingSupport(false);
    }
  }

  const currentTheme = getAppTheme(appThemeId);
  const isDarkMode = currentTheme.mode === "dark";
  const mutedThreads = threads.filter((t) => mutedThreadIds.has(t.id));
  const blockedThreads = threads.filter((t) => blockedThreadIds.has(t.id));
  const unblockableDirectThreads = threads.filter(
    (t) => !t.isSelf && !blockedThreadIds.has(t.id)
  );

  async function updateVisibilityField(
    field: "lastSeenVis" | "photoVis" | "aboutVis" | "statusVis",
    value: VisibilityOption
  ) {
    setPrivacyError(null);
    setPrivacyNotice(null);
    setSavingPrivacy(true);
    const result = await onUpdatePrivacy({ [field]: value });
    setSavingPrivacy(false);
    if (result.ok) {
      setPrivacyNotice("Privacy setting saved ✓");
    } else {
      setPrivacyError(result.error || "Failed to save privacy setting.");
    }
  }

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

  async function handleLogout(target = "/") {
    setLoggingOut(true);
    try {
      await logoutAndNavigate(router, target);
    } finally {
      setLoggingOut(false);
    }
  }

  async function handleRequestPasswordOtp() {
    setPwError(null);
    setPwMessage(null);
    setPwLoading(true);
    try {
      const res = await fetch("/api/auth/reset-password/request-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: user.email }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Could not send verification code.");
      }
      setPwStep("otp");
      setPwMessage(`Verification code sent to ${user.email}.`);
    } catch (err) {
      setPwError(
        err instanceof Error ? err.message : "Could not send verification code."
      );
    } finally {
      setPwLoading(false);
    }
  }

  async function handleConfirmPasswordReset(event: React.FormEvent) {
    event.preventDefault();
    setPwError(null);
    setPwMessage(null);
    setPwLoading(true);
    try {
      const res = await fetch("/api/auth/reset-password/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: user.email,
          code: pwOtp.trim(),
          newPassword: pwNewPassword,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Could not update password.");
      }
      setPwStep("idle");
      setPwOtp("");
      setPwNewPassword("");
      setPwMessage("Password updated ✓");
    } catch (err) {
      setPwError(
        err instanceof Error ? err.message : "Could not update password."
      );
    } finally {
      setPwLoading(false);
    }
  }

  async function handleDeleteAccount(event: React.FormEvent) {
    event.preventDefault();
    setDeleteError(null);
    setDeletingAccount(true);
    try {
      const res = await fetch("/api/auth/account", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmText: deleteConfirmText.trim() }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Could not delete account.");
      }
      try {
        window.localStorage.removeItem("hi_chat_prefs_v1");
        window.localStorage.removeItem(`hi_user_avatar_${user.id}`);
      } catch {
        // Ignore storage errors.
      }
      window.location.replace("/");
    } catch (err) {
      setDeleteError(
        err instanceof Error ? err.message : "Could not delete account."
      );
      setDeletingAccount(false);
    }
  }

  function toggleDarkMode() {
    onSelectAppTheme(isDarkMode ? "hiee-daylight" : "hiee-midnight");
  }

  async function handleExportBackup() {
    setBackingUpChats(true);
    setChatsError(null);
    try {
      const { threadCount, messageCount } = await onExportChatsBackup();
      setBackupNotice(
        `Backed up ${threadCount} chats (${messageCount} messages) ✓`
      );
    } catch {
      setChatsError("Could not export chat backup.");
    } finally {
      setBackingUpChats(false);
    }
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
                className={`flex w-full items-center justify-between rounded-2xl px-4 py-2.5 text-left text-sm font-semibold transition ${active
                  ? "bg-[var(--chat-surface-strong)] text-[var(--chat-text)]"
                  : "text-[var(--chat-text)] hover:bg-[var(--chat-surface)]"
                  }`}
              >
                <span>{item.label}</span>
                {item.id === "app-version" && updateAvailable && (
                  <span className="rounded-full bg-[var(--chat-accent)] px-2 py-0.5 text-[10px] font-bold text-white">
                    Update
                  </span>
                )}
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
        <div className="flex w-full shrink-0 flex-col px-6 py-6 pb-28 sm:px-9 sm:py-8 md:pb-8">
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

              <div className="mt-7 space-y-3 border-t border-[var(--chat-border)] pt-6">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--chat-text-muted)]">
                  SECURITY &amp; ACCOUNT
                </p>

                {/* Change Password */}
                <div className="rounded-2xl border border-[var(--chat-border)] bg-[var(--chat-surface)] p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-[var(--chat-text)]">
                        Change password
                      </p>
                      <p className="text-xs text-[var(--chat-text-muted)]">
                        Verify via email OTP ({user.email})
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setPasswordPanelOpen((prev) => !prev);
                        setPwError(null);
                        setPwMessage(null);
                      }}
                      className="rounded-full bg-[var(--chat-panel-bg,#FFFFFF)] px-3.5 py-1.5 text-xs font-bold text-[var(--chat-text)] transition hover:opacity-85"
                    >
                      {passwordPanelOpen ? "Close" : "Change"}
                    </button>
                  </div>

                  {passwordPanelOpen && (
                    <div className="mt-3.5 space-y-3 border-t border-[var(--chat-border)] pt-3.5">
                      {pwStep === "idle" ? (
                        <button
                          type="button"
                          disabled={pwLoading}
                          onClick={() => void handleRequestPasswordOtp()}
                          className="rounded-full bg-[var(--chat-pill-bg)] px-4 py-2 text-xs font-bold text-[var(--chat-pill-text)] transition hover:opacity-90 disabled:opacity-50"
                        >
                          {pwLoading
                            ? "Sending code..."
                            : "Send verification code"}
                        </button>
                      ) : (
                        <form
                          onSubmit={handleConfirmPasswordReset}
                          className="space-y-2.5"
                        >
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={6}
                            value={pwOtp}
                            onChange={(e) => setPwOtp(e.target.value)}
                            placeholder="Enter 6-digit email code"
                            className="w-full rounded-xl border border-[var(--chat-border)] bg-[var(--chat-panel-bg,#FFFFFF)] px-3.5 py-2 text-sm text-[var(--chat-text)] outline-none focus:border-[var(--chat-accent)]"
                          />
                          <input
                            type="password"
                            minLength={6}
                            value={pwNewPassword}
                            onChange={(e) => setPwNewPassword(e.target.value)}
                            placeholder="New password (min 6 characters)"
                            className="w-full rounded-xl border border-[var(--chat-border)] bg-[var(--chat-panel-bg,#FFFFFF)] px-3.5 py-2 text-sm text-[var(--chat-text)] outline-none focus:border-[var(--chat-accent)]"
                          />
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="submit"
                              disabled={pwLoading}
                              className="rounded-full bg-[var(--chat-pill-bg)] px-4 py-2 text-xs font-bold text-[var(--chat-pill-text)] disabled:opacity-50"
                            >
                              {pwLoading ? "Updating..." : "Update password"}
                            </button>
                            <button
                              type="button"
                              disabled={pwLoading}
                              onClick={() => void handleRequestPasswordOtp()}
                              className="rounded-full bg-[var(--chat-surface-hover)] px-3.5 py-2 text-xs font-semibold text-[var(--chat-text)]"
                            >
                              Resend code
                            </button>
                          </div>
                        </form>
                      )}

                      {pwMessage && (
                        <p className="text-xs font-semibold text-[#36C575]">
                          {pwMessage}
                        </p>
                      )}
                      {pwError && (
                        <p className="text-xs font-medium text-red-500">
                          {pwError}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {/* Switch / Create / Log out */}
                <div className="flex flex-wrap gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={loggingOut}
                    onClick={() => void handleLogout("/login")}
                    className="rounded-full bg-[var(--chat-surface)] px-4 py-2.5 text-xs font-bold text-[var(--chat-text)] transition hover:bg-[var(--chat-surface-hover)] disabled:opacity-60"
                  >
                    Switch account
                  </button>
                  <button
                    type="button"
                    disabled={loggingOut}
                    onClick={() => void handleLogout("/signup")}
                    className="rounded-full bg-[var(--chat-surface)] px-4 py-2.5 text-xs font-bold text-[var(--chat-text)] transition hover:bg-[var(--chat-surface-hover)] disabled:opacity-60"
                  >
                    Create new account
                  </button>
                  <button
                    type="button"
                    disabled={loggingOut}
                    onClick={() => void handleLogout("/")}
                    className="rounded-full bg-[var(--chat-surface)] px-5 py-2.5 text-xs font-bold text-[#E5484D] transition hover:bg-red-500/12 disabled:opacity-60"
                  >
                    {loggingOut ? "Logging out..." : "Log out"}
                  </button>
                </div>

                {/* Delete Account */}
                <div className="rounded-2xl border border-red-500/25 bg-red-500/5 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-[#D93848]">
                        Delete account
                      </p>
                      <p className="text-xs text-[var(--chat-text-muted)]">
                        Permanently remove your Hiee! account, messages, and statuses
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setDeletePanelOpen((prev) => !prev);
                        setDeleteError(null);
                      }}
                      className="rounded-full bg-red-500/12 px-3.5 py-1.5 text-xs font-bold text-[#D93848] transition hover:bg-red-500/20"
                    >
                      {deletePanelOpen ? "Cancel" : "Delete"}
                    </button>
                  </div>

                  {deletePanelOpen && (
                    <form
                      onSubmit={handleDeleteAccount}
                      className="mt-3.5 space-y-2.5 border-t border-red-500/20 pt-3.5"
                    >
                      <p className="text-xs text-[var(--chat-text-muted)]">
                        Type <strong className="text-[var(--chat-text)]">DELETE</strong> below to confirm.
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <input
                          type="text"
                          value={deleteConfirmText}
                          onChange={(e) => setDeleteConfirmText(e.target.value)}
                          placeholder='Type "DELETE"'
                          className="min-w-0 flex-1 rounded-xl border border-red-400/40 bg-[var(--chat-panel-bg,#FFFFFF)] px-3.5 py-2 text-sm text-[var(--chat-text)] outline-none focus:border-[#D93848]"
                        />
                        <button
                          type="submit"
                          disabled={
                            deletingAccount ||
                            deleteConfirmText.trim().toUpperCase() !== "DELETE"
                          }
                          className="rounded-full bg-[#D93848] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#B82837] disabled:opacity-50"
                        >
                          {deletingAccount ? "Deleting..." : "Confirm delete"}
                        </button>
                      </div>
                      {deleteError && (
                        <p className="text-xs font-medium text-red-500">
                          {deleteError}
                        </p>
                      )}
                    </form>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* 2. PRIVACY */}
          {section === "privacy" && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-2xl font-extrabold tracking-tight text-[var(--chat-text)]">
                    Privacy
                  </h2>
                  <p className="mt-1 text-xs text-[var(--chat-text-muted)]">
                    Choose who can see your information.
                  </p>
                </div>
                {privacyNotice && (
                  <span className="rounded-full bg-[#36C575]/15 px-3 py-1 text-xs font-semibold text-[#36C575]">
                    {privacyNotice}
                  </span>
                )}
              </div>

              {privacyError && (
                <p className="rounded-xl bg-red-500/12 px-3 py-2 text-xs font-medium text-[#E5484D]">
                  {privacyError}
                </p>
              )}

              <div className="space-y-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--chat-text-muted)]">
                  WHO CAN SEE MY INFO
                </p>

                {(
                  [
                    {
                      field: "lastSeenVis" as const,
                      label: "Last seen and online",
                      value: privacySettings.lastSeenVis,
                    },
                    {
                      field: "photoVis" as const,
                      label: "Profile photo",
                      value: privacySettings.photoVis,
                    },
                    {
                      field: "aboutVis" as const,
                      label: "About",
                      value: privacySettings.aboutVis,
                    },
                    {
                      field: "statusVis" as const,
                      label: "Status",
                      value: privacySettings.statusVis,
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
                      onChange={(nextVal) =>
                        void updateVisibilityField(
                          row.field,
                          nextVal as VisibilityOption
                        )
                      }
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

                {/* Two-step verification */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-bold text-[var(--chat-text)]">
                        Two-step verification
                      </p>
                      <p className="text-xs text-[var(--chat-text-muted)]">
                        {privacySettings.twoStepEnabled
                          ? "Enabled · 4–6 digit PIN configured"
                          : "Add a 4–6 digit security PIN to your account"}
                      </p>
                    </div>
                    <SquareCheckbox
                      checked={privacySettings.twoStepEnabled || twoStepPanelOpen}
                      onChange={() => {
                        setPrivacyError(null);
                        setPrivacyNotice(null);
                        if (privacySettings.twoStepEnabled) {
                          void (async () => {
                            setSavingPrivacy(true);
                            const res = await onUpdatePrivacy({
                              twoStepAction: "disable",
                            });
                            setSavingPrivacy(false);
                            if (res.ok) {
                              setTwoStepPanelOpen(false);
                              setPrivacyNotice("Two-step verification turned off");
                            } else {
                              setPrivacyError(
                                res.error || "Could not turn off PIN."
                              );
                            }
                          })();
                        } else {
                          setTwoStepPanelOpen((prev) => !prev);
                        }
                      }}
                      label="Two-step verification"
                    />
                  </div>

                  {twoStepPanelOpen && !privacySettings.twoStepEnabled && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void (async () => {
                          setPrivacyError(null);
                          setSavingPrivacy(true);
                          const res = await onUpdatePrivacy({
                            twoStepAction: "enable",
                            twoStepPin: twoStepPinInput.trim(),
                          });
                          setSavingPrivacy(false);
                          if (res.ok) {
                            setTwoStepPinInput("");
                            setTwoStepPanelOpen(false);
                            setPrivacyNotice("Two-step PIN enabled ✓");
                          } else {
                            setPrivacyError(res.error || "Invalid PIN.");
                          }
                        })();
                      }}
                      className="flex flex-wrap items-center gap-2 rounded-2xl bg-[var(--chat-surface)] p-3"
                    >
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={6}
                        value={twoStepPinInput}
                        onChange={(e) =>
                          setTwoStepPinInput(e.target.value.replace(/\D/g, ""))
                        }
                        placeholder="Enter 4–6 digit PIN"
                        className="min-w-0 flex-1 rounded-xl border border-[var(--chat-border)] bg-[var(--chat-panel-bg,#FFFFFF)] px-3 py-1.5 text-sm text-[var(--chat-text)] outline-none focus:border-[var(--chat-accent)]"
                      />
                      <button
                        type="submit"
                        disabled={savingPrivacy || twoStepPinInput.length < 4}
                        className="rounded-full bg-[var(--chat-pill-bg)] px-4 py-1.5 text-xs font-bold text-[var(--chat-pill-text)] disabled:opacity-50"
                      >
                        {savingPrivacy ? "Saving..." : "Enable PIN"}
                      </button>
                    </form>
                  )}
                </div>

                {/* App lock */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-bold text-[var(--chat-text)]">
                        App lock
                      </p>
                      <p className="text-xs text-[var(--chat-text-muted)]">
                        {appLockEnabled
                          ? "Enabled · PIN required on app open"
                          : "Require a 4-digit PIN to open Hiee!"}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {appLockEnabled && (
                        <button
                          type="button"
                          onClick={onLockNow}
                          className="rounded-full bg-[var(--chat-surface)] px-3 py-1 text-xs font-bold text-[var(--chat-text)] hover:bg-[var(--chat-surface-hover)]"
                        >
                          Lock now
                        </button>
                      )}
                      <SquareCheckbox
                        checked={appLockEnabled || appLockPanelOpen}
                        onChange={() => {
                          setPrivacyError(null);
                          if (appLockEnabled) {
                            onSaveAppLock(null);
                            setAppLockPanelOpen(false);
                            setPrivacyNotice("App lock disabled");
                          } else {
                            setAppLockPanelOpen((prev) => !prev);
                          }
                        }}
                        label="App lock"
                      />
                    </div>
                  </div>

                  {appLockPanelOpen && !appLockEnabled && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const clean = appLockPinInput.trim();
                        if (!/^\d{4,6}$/.test(clean)) {
                          setPrivacyError("App Lock PIN must be 4 to 6 digits.");
                          return;
                        }
                        onSaveAppLock(clean);
                        setAppLockPinInput("");
                        setAppLockPanelOpen(false);
                        setPrivacyNotice("App lock enabled ✓");
                      }}
                      className="flex flex-wrap items-center gap-2 rounded-2xl bg-[var(--chat-surface)] p-3"
                    >
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={6}
                        value={appLockPinInput}
                        onChange={(e) =>
                          setAppLockPinInput(e.target.value.replace(/\D/g, ""))
                        }
                        placeholder="Set 4–6 digit App Lock PIN"
                        className="min-w-0 flex-1 rounded-xl border border-[var(--chat-border)] bg-[var(--chat-panel-bg,#FFFFFF)] px-3 py-1.5 text-sm text-[var(--chat-text)] outline-none focus:border-[var(--chat-accent)]"
                      />
                      <button
                        type="submit"
                        disabled={appLockPinInput.length < 4}
                        className="rounded-full bg-[var(--chat-pill-bg)] px-4 py-1.5 text-xs font-bold text-[var(--chat-pill-text)] disabled:opacity-50"
                      >
                        Enable lock
                      </button>
                    </form>
                  )}
                </div>

                {/* Blocked Contacts */}
                <div>
                  <button
                    type="button"
                    onClick={() => setShowBlockedList((prev) => !prev)}
                    className="flex w-full items-center justify-between gap-4 rounded-2xl py-1 text-left transition hover:opacity-85"
                  >
                    <div>
                      <p className="text-sm font-bold text-[var(--chat-text)]">
                        Blocked &amp; muted contacts
                      </p>
                      <p className="text-xs text-[var(--chat-text-muted)]">
                        {blockedThreads.length === 1
                          ? "1 blocked"
                          : `${blockedThreads.length} blocked`}
                        {mutedThreads.length > 0
                          ? ` · ${mutedThreads.length} muted`
                          : ""}
                      </p>
                    </div>
                    <ChevronRight />
                  </button>

                  {showBlockedList && (
                    <div className="mt-3 space-y-2.5 rounded-2xl bg-[var(--chat-surface)] p-3.5">
                      {onBlockThread && unblockableDirectThreads.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          <select
                            aria-label="Select contact to block"
                            value={blockCandidateId}
                            onChange={(e) => setBlockCandidateId(e.target.value)}
                            className="min-w-0 flex-1 rounded-xl border border-[var(--chat-border)] bg-[var(--chat-panel-bg,#FFFFFF)] px-3 py-1.5 text-xs text-[var(--chat-text)] outline-none"
                          >
                            <option value="">Select contact to block...</option>
                            {unblockableDirectThreads.map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.name} ({t.handle})
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            disabled={!blockCandidateId}
                            onClick={() => {
                              if (!blockCandidateId) return;
                              onBlockThread(blockCandidateId);
                              setBlockCandidateId("");
                              setPrivacyNotice("Contact blocked");
                            }}
                            className="rounded-full bg-[#D93848] px-3.5 py-1.5 text-xs font-bold text-white disabled:opacity-45"
                          >
                            Block
                          </button>
                        </div>
                      )}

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
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-2xl font-extrabold tracking-tight text-[var(--chat-text)]">
                    Notifications
                  </h2>
                  <p className="mt-1 text-xs text-[var(--chat-text-muted)]">
                    Control how Hiee! alerts you for messages and calls.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={savingNotif}
                  onClick={() => {
                    setNotifError(null);
                    playMessageNotificationSound(
                      notificationSettings.notificationSound
                    );
                    notifyIncomingMessage({
                      title: "Hiee! Test Notification",
                      body: "New message alert preview is enabled.",
                      conversationId: "test-preview",
                      showPreview: notificationSettings.showMessagePreview,
                    });
                    setNotifNotice(
                      notificationSettings.notificationSound === "Silent"
                        ? "Test banner triggered (sound is Silent)."
                        : `Played ${notificationSettings.notificationSound} alert ✓`
                    );
                  }}
                  className="rounded-xl border border-[var(--chat-border)] bg-[var(--chat-panel-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--chat-text)] transition hover:bg-[var(--chat-surface-muted)] disabled:opacity-50"
                >
                  Test alert
                </button>
              </div>

              {!hasNativeNotifyBridge &&
                browserNotifPerm !== "granted" &&
                browserNotifPerm !== "unsupported" && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--chat-border)] bg-[var(--chat-surface-muted)] px-4 py-3">
                    <div>
                      <p className="text-xs font-bold text-[var(--chat-text)]">
                        {browserNotifPerm === "denied"
                          ? "Browser notifications are blocked"
                          : "Enable browser notifications"}
                      </p>
                      <p className="text-[11px] text-[var(--chat-text-muted)]">
                        {browserNotifPerm === "denied"
                          ? "Allow notifications in your browser site settings to see desktop banners."
                          : "Allow banners so alerts appear even when Hiee! is in the background."}
                      </p>
                    </div>
                    {browserNotifPerm === "default" && (
                      <button
                        type="button"
                        onClick={async () => {
                          const perm =
                            await requestNotificationPermissionExplicit();
                          setBrowserNotifPerm(perm);
                          if (perm === "granted") {
                            setNotifNotice("Browser notifications enabled ✓");
                          }
                        }}
                        className="rounded-xl bg-[var(--chat-accent)] px-3 py-1.5 text-xs font-semibold text-white transition hover:opacity-90"
                      >
                        Allow
                      </button>
                    )}
                  </div>
                )}

              {(notifNotice || notifError) && (
                <p
                  className={`rounded-xl px-3 py-2 text-xs font-medium ${
                    notifError
                      ? "border border-red-400/30 bg-red-500/10 text-red-500"
                      : "border border-emerald-400/30 bg-emerald-500/10 text-emerald-600"
                  }`}
                >
                  {notifError || notifNotice}
                </p>
              )}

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
                      Sounds and banners for new messages
                    </p>
                  </div>
                  <SquareCheckbox
                    checked={notificationSettings.messageNotifications}
                    onChange={() =>
                      void updateNotificationField({
                        messageNotifications:
                          !notificationSettings.messageNotifications,
                      })
                    }
                    label="Message notifications"
                  />
                </div>

                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-bold text-[var(--chat-text)]">
                      Show message preview
                    </p>
                    <p className="text-xs text-[var(--chat-text-muted)]">
                      Display message text in notifications
                    </p>
                  </div>
                  <SquareCheckbox
                    checked={notificationSettings.showMessagePreview}
                    onChange={() =>
                      void updateNotificationField({
                        showMessagePreview:
                          !notificationSettings.showMessagePreview,
                      })
                    }
                    label="Show message preview"
                  />
                </div>

                <div className="flex items-center justify-between gap-4">
                  <span className="text-sm font-bold text-[var(--chat-text)]">
                    Notification sound
                  </span>
                  <SelectPill
                    ariaLabel="Notification sound"
                    value={notificationSettings.notificationSound}
                    options={NOTIFICATION_SOUND_OPTIONS}
                    onChange={(val) => {
                      const sound = val as NotificationSoundOption;
                      playMessageNotificationSound(sound);
                      void updateNotificationField({
                        notificationSound: sound,
                      });
                    }}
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
                    checked={notificationSettings.groupNotifications}
                    onChange={() =>
                      void updateNotificationField({
                        groupNotifications:
                          !notificationSettings.groupNotifications,
                      })
                    }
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
                    checked={notificationSettings.onlyWhenMentioned}
                    onChange={() =>
                      void updateNotificationField({
                        onlyWhenMentioned:
                          !notificationSettings.onlyWhenMentioned,
                      })
                    }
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
                      Ring and alert for incoming calls
                    </p>
                  </div>
                  <SquareCheckbox
                    checked={notificationSettings.callNotifications}
                    onChange={() =>
                      void updateNotificationField({
                        callNotifications:
                          !notificationSettings.callNotifications,
                      })
                    }
                    label="Call notifications"
                  />
                </div>

                <div className="flex items-center justify-between gap-4">
                  <span className="text-sm font-bold text-[var(--chat-text)]">
                    Ringtone
                  </span>
                  <SelectPill
                    ariaLabel="Ringtone"
                    value={notificationSettings.ringtone}
                    options={RINGTONE_OPTIONS}
                    onChange={(val) => {
                      const nextTone = val as RingtoneOption;
                      previewRingtone(nextTone);
                      void updateNotificationField({ ringtone: nextTone });
                    }}
                  />
                </div>
              </div>

              <div className="space-y-4 pt-1">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--chat-text-muted)]">
                    QUIET HOURS
                  </p>
                  {isWithinQuietHours(notificationSettings) && (
                    <span className="rounded-full bg-[var(--chat-accent-soft)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--chat-accent)]">
                      Active now
                    </span>
                  )}
                </div>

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
                    checked={notificationSettings.quietHours}
                    onChange={() =>
                      void updateNotificationField({
                        quietHours: !notificationSettings.quietHours,
                      })
                    }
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
                  {chatStrings.chatsTitle}
                </h2>
                <p className="mt-1 text-xs text-[var(--chat-text-muted)]">
                  {chatStrings.chatsSubtitle}
                </p>
              </div>

              {(chatsNotice || chatsError) && (
                <p
                  className={`rounded-xl px-3 py-2 text-xs font-medium ${
                    chatsError
                      ? "border border-red-400/30 bg-red-500/10 text-red-500"
                      : "border border-emerald-400/30 bg-emerald-500/10 text-emerald-600"
                  }`}
                >
                  {chatsError || chatsNotice}
                </p>
              )}

              <div className="space-y-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--chat-text-muted)]">
                  {chatStrings.displayHeader}
                </p>

                <button
                  type="button"
                  onClick={onOpenThemes}
                  className="flex w-full items-center justify-between gap-4 text-left transition hover:opacity-85"
                >
                  <div>
                    <p className="text-sm font-bold text-[var(--chat-text)]">
                      {chatStrings.chatWallpaper}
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
                      {chatStrings.enterKeySends}
                    </p>
                    <p className="text-xs text-[var(--chat-text-muted)]">
                      {chatStrings.enterKeySendsSub}
                    </p>
                  </div>
                  <SquareCheckbox
                    checked={chatSettings.enterKeySends}
                    onChange={() =>
                      void updateChatField({
                        enterKeySends: !chatSettings.enterKeySends,
                      })
                    }
                    label={chatStrings.enterKeySends}
                  />
                </div>
              </div>

              <div className="space-y-4 pt-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--chat-text-muted)]">
                  {chatStrings.mediaHeader}
                </p>

                <div className="flex items-center justify-between gap-4">
                  <span className="text-sm font-bold text-[var(--chat-text)]">
                    {chatStrings.autoDownloadPhotos}
                  </span>
                  <SelectPill
                    ariaLabel="Auto-download photos"
                    value={chatSettings.autoDownloadPhotos}
                    options={AUTO_DOWNLOAD_OPTIONS}
                    onChange={(val) =>
                      void updateChatField({
                        autoDownloadPhotos: val as AutoDownloadOption,
                      })
                    }
                  />
                </div>

                <div className="flex items-center justify-between gap-4">
                  <span className="text-sm font-bold text-[var(--chat-text)]">
                    {chatStrings.autoDownloadVideos}
                  </span>
                  <SelectPill
                    ariaLabel="Auto-download videos"
                    value={chatSettings.autoDownloadVideos}
                    options={AUTO_DOWNLOAD_OPTIONS}
                    onChange={(val) =>
                      void updateChatField({
                        autoDownloadVideos: val as AutoDownloadOption,
                      })
                    }
                  />
                </div>
              </div>

              <div className="space-y-4 pt-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--chat-text-muted)]">
                  {chatStrings.historyHeader}
                </p>

                <button
                  type="button"
                  disabled={backingUpChats}
                  onClick={() => void handleExportBackup()}
                  className="flex w-full items-center justify-between gap-4 text-left transition hover:opacity-85 disabled:opacity-50"
                >
                  <div>
                    <p className="text-sm font-bold text-[var(--chat-text)]">
                      {backingUpChats
                        ? "Backing up chats..."
                        : chatStrings.backupChats}
                    </p>
                    <p className="text-xs text-[var(--chat-text-muted)]">
                      {backupNotice ??
                        `${threads.length} conversations ready to export`}
                    </p>
                  </div>
                  <ChevronRight />
                </button>

                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-bold text-[var(--chat-text)]">
                        {chatStrings.keepChatsArchived}
                      </p>
                      <p className="text-xs text-[var(--chat-text-muted)]">
                        {chatStrings.keepChatsArchivedSub}
                      </p>
                    </div>
                    <SquareCheckbox
                      checked={chatSettings.keepChatsArchived}
                      onChange={() =>
                        void updateChatField({
                          keepChatsArchived: !chatSettings.keepChatsArchived,
                        })
                      }
                      label={chatStrings.keepChatsArchived}
                    />
                  </div>
                  {archivedCount > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--chat-border)] bg-[var(--chat-surface-muted)] px-3 py-2">
                      <span className="text-xs font-medium text-[var(--chat-text-muted)]">
                        {archivedCount} archived{" "}
                        {archivedCount === 1 ? "chat" : "chats"}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={onOpenArchivedChats}
                          className="rounded-lg bg-[var(--chat-panel-bg)] px-2.5 py-1 text-[11px] font-semibold text-[var(--chat-text)] transition hover:bg-[var(--chat-surface-hover)]"
                        >
                          View
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onUnarchiveAllChats();
                            setChatsNotice("All chats unarchived ✓");
                          }}
                          className="rounded-lg bg-[var(--chat-accent-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--chat-accent)] transition hover:opacity-90"
                        >
                          Unarchive all
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between gap-4">
                  <span className="text-sm font-bold text-[var(--chat-text)]">
                    {chatStrings.languageLabel}
                  </span>
                  <SelectPill
                    ariaLabel="Language"
                    value={chatSettings.language}
                    options={LANGUAGE_OPTIONS}
                    onChange={(val) =>
                      void updateChatField({
                        language: val as AppLanguageOption,
                      })
                    }
                  />
                </div>
                {savingChats && (
                  <p className="text-[11px] text-[var(--chat-text-muted)]">
                    Saving...
                  </p>
                )}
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

              {(appearanceNotice || appearanceError) && (
                <p
                  className={`rounded-xl px-3 py-2 text-xs font-medium ${
                    appearanceError
                      ? "border border-red-400/30 bg-red-500/10 text-red-500"
                      : "border border-emerald-400/30 bg-emerald-500/10 text-emerald-600"
                  }`}
                >
                  {appearanceError || appearanceNotice}
                </p>
              )}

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

              {/* Live Chat Bubble Preview */}
              <div
                style={{ background: currentTheme.vars["--chat-bg"] }}
                className="space-y-2 rounded-2xl border border-[var(--chat-border)] p-3.5"
              >
                <div
                  style={{
                    background: currentTheme.vars["--chat-bubble-them-bg"],
                    color: currentTheme.vars["--chat-bubble-them-text"],
                  }}
                  className={`w-fit max-w-[85%] shadow-xs ${
                    chatTextSize === "Large"
                      ? "text-base"
                      : chatTextSize === "Medium"
                        ? "text-[15px]"
                        : "text-sm"
                  } ${
                    bubbleStyle === "Compact"
                      ? "rounded-xl rounded-bl-[5px] px-3 py-1.5"
                      : bubbleStyle === "Pill"
                        ? "rounded-[26px] rounded-bl-[6px] px-4 py-2"
                        : "rounded-[20px] rounded-bl-[6px] px-3.5 py-2"
                  }`}
                >
                  Hey! How does this bubble look?
                </div>
                <div
                  style={{
                    background: currentTheme.vars["--chat-bubble-me-bg"],
                    color: currentTheme.vars["--chat-bubble-me-text"],
                  }}
                  className={`ml-auto w-fit max-w-[85%] shadow-xs ${
                    appearanceSettings.largeEmoji
                      ? "text-3xl leading-tight"
                      : chatTextSize === "Large"
                        ? "text-base"
                        : chatTextSize === "Medium"
                          ? "text-[15px]"
                          : "text-sm"
                  } ${
                    bubbleStyle === "Compact"
                      ? "rounded-xl rounded-br-[5px] px-3 py-1.5"
                      : bubbleStyle === "Pill"
                        ? "rounded-[26px] rounded-br-[6px] px-4 py-2"
                        : "rounded-[20px] rounded-br-[6px] px-3.5 py-2"
                  }`}
                >
                  🔥
                </div>
              </div>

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
                    options={TEXT_SIZE_OPTIONS}
                    onChange={(v) => {
                      const nextSize = v as ChatTextSize;
                      onChangeChatTextSize(nextSize);
                      void updateAppearanceField({ textSize: nextSize });
                    }}
                  />
                </div>

                <div className="flex items-center justify-between gap-4">
                  <span className="text-sm font-bold text-[var(--chat-text)]">
                    Bubble style
                  </span>
                  <SelectPill
                    ariaLabel="Bubble style"
                    value={bubbleStyle}
                    options={BUBBLE_STYLE_OPTIONS}
                    onChange={(v) => {
                      const nextStyle = v as ChatBubbleStyle;
                      onChangeBubbleStyle(nextStyle);
                      void updateAppearanceField({ bubbleStyle: nextStyle });
                    }}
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
                    checked={appearanceSettings.largeEmoji}
                    onChange={() =>
                      void updateAppearanceField({
                        largeEmoji: !appearanceSettings.largeEmoji,
                      })
                    }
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
                    checked={appearanceSettings.reduceMotion}
                    onChange={() =>
                      void updateAppearanceField({
                        reduceMotion: !appearanceSettings.reduceMotion,
                      })
                    }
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
                    checked={appearanceSettings.showLinkPreviews}
                    onChange={() =>
                      void updateAppearanceField({
                        showLinkPreviews: !appearanceSettings.showLinkPreviews,
                      })
                    }
                    label="Show link previews"
                  />
                </div>
                {savingAppearance && (
                  <p className="text-[11px] text-[var(--chat-text-muted)]">
                    Saving...
                  </p>
                )}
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
                  Find answers or reach our team at{" "}
                  <a
                    href={`mailto:${SUPPORT_EMAIL}`}
                    className="font-semibold text-[var(--chat-accent)] underline underline-offset-2"
                  >
                    {SUPPORT_EMAIL}
                  </a>
                  .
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
                {filteredArticles.length === 0 ? (
                  <div className="rounded-2xl border border-[var(--chat-border)] bg-[var(--chat-surface)] p-4 text-center">
                    <p className="text-xs font-medium text-[var(--chat-text-muted)]">
                      No help articles matched &ldquo;{helpQuery.trim()}&rdquo;.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSupportSubject(helpQuery.trim().slice(0, 100));
                        setSupportFormOpen(true);
                      }}
                      className="mt-2.5 rounded-full bg-[var(--chat-accent)] px-4 py-1.5 text-xs font-semibold text-white transition hover:opacity-90"
                    >
                      Ask Support
                    </button>
                  </div>
                ) : (
                  filteredArticles.map((article) => {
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
                          <span
                            className={`transition-transform duration-150 ${
                              open ? "rotate-90" : ""
                            }`}
                          >
                            <ChevronRight />
                          </span>
                        </button>
                        {open && (
                          <div className="mt-2 space-y-2 rounded-2xl bg-[var(--chat-surface)] px-4 py-3 text-xs leading-relaxed text-[var(--chat-text-muted)]">
                            <p>{article.detail}</p>
                            {article.id === "report-problem" && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSupportCategory("Bug report");
                                  setSupportFormOpen(true);
                                }}
                                className="rounded-lg bg-[var(--chat-accent-soft)] px-3 py-1.5 text-[11px] font-semibold text-[var(--chat-accent)] transition hover:opacity-90"
                              >
                                Report a problem to {SUPPORT_EMAIL}
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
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
                  <span
                    className={`transition-transform duration-150 ${
                      showTerms ? "rotate-90" : ""
                    }`}
                  >
                    <ChevronRight />
                  </span>
                </button>

                {showTerms && (
                  <div className="space-y-2 rounded-2xl bg-[var(--chat-surface)] px-4 py-3 text-xs leading-relaxed text-[var(--chat-text-muted)]">
                    <p>
                      Hiee! secures accounts with verified email OTP / password
                      authentication and uses private peer-to-peer WebRTC media
                      for live audio &amp; video calls. You can export your chat
                      backups or permanently delete your account anytime in
                      Settings.
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span>
                        Account:{" "}
                        <span className="font-semibold text-[var(--chat-text)]">
                          {user.username ? `@${user.username}` : user.email}
                        </span>
                      </span>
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
                        className="rounded-lg border border-[var(--chat-border)] bg-[var(--chat-panel-bg)] px-2.5 py-1 text-[11px] font-semibold text-[var(--chat-text)] transition hover:bg-[var(--chat-surface-hover)]"
                      >
                        {copiedUserId ? "Copied ✓" : "Copy"}
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--chat-border)] bg-[var(--chat-surface)] px-4 py-3">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[var(--chat-text)]">
                      Support Email
                    </p>
                    <a
                      href={`mailto:${SUPPORT_EMAIL}`}
                      className="truncate text-xs font-medium text-[var(--chat-accent)] underline underline-offset-2"
                    >
                      {SUPPORT_EMAIL}
                    </a>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard
                        .writeText(SUPPORT_EMAIL)
                        .catch(() => {});
                      setCopiedEmail(true);
                      setTimeout(() => setCopiedEmail(false), 2000);
                    }}
                    className="shrink-0 rounded-xl border border-[var(--chat-border)] bg-[var(--chat-panel-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--chat-text)] transition hover:bg-[var(--chat-surface-hover)]"
                  >
                    {copiedEmail ? "Copied ✓" : "Copy email"}
                  </button>
                </div>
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
                  Write directly to{" "}
                  <a
                    href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(`Hiee! Support (${user.id})`)}`}
                    className="font-semibold underline underline-offset-2"
                  >
                    {SUPPORT_EMAIL}
                  </a>{" "}
                  — our team answers within a day.
                </p>

                <div className="mt-3 flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setSupportError(null);
                      setSupportFormOpen((prev) => !prev);
                    }}
                    className="rounded-full bg-[var(--chat-pill-bg)] px-5 py-2 text-xs font-bold text-[var(--chat-pill-text)] transition hover:opacity-90"
                  >
                    {supportFormOpen ? "Close form" : "Contact support"}
                  </button>
                  <a
                    href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(`Hiee! Support — ${user.name}`)}&body=${encodeURIComponent(`User ID: ${user.id}\nEmail: ${user.email}\n\nDescribe your issue:\n`)}`}
                    className="rounded-full border border-current/25 px-4 py-2 text-xs font-semibold transition hover:bg-black/5"
                  >
                    Open mail app
                  </a>
                </div>

                {supportNotice && (
                  <p className="mt-3 rounded-xl bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    {supportNotice}
                  </p>
                )}

                {supportFormOpen && (
                  <form
                    onSubmit={handleSubmitSupport}
                    className="mt-4 space-y-3 rounded-2xl border border-black/10 bg-[var(--chat-panel-bg)] p-4 text-[var(--chat-text)]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[var(--chat-text)]">
                        Category
                      </span>
                      <SelectPill
                        ariaLabel="Support category"
                        value={supportCategory}
                        options={[...SUPPORT_CATEGORIES]}
                        onChange={(val) =>
                          setSupportCategory(
                            val as (typeof SUPPORT_CATEGORIES)[number]
                          )
                        }
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-[var(--chat-text-muted)]">
                        Subject
                      </label>
                      <input
                        type="text"
                        required
                        minLength={3}
                        maxLength={120}
                        value={supportSubject}
                        onChange={(e) => setSupportSubject(e.target.value)}
                        placeholder="Short summary of your issue"
                        className="w-full rounded-xl border border-[var(--chat-border)] bg-[var(--chat-input-bg)] px-3 py-2 text-xs text-[var(--chat-text)] outline-none placeholder:text-[var(--chat-text-faint)] focus:border-[var(--chat-accent)]"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-[var(--chat-text-muted)]">
                        Message
                      </label>
                      <textarea
                        required
                        rows={4}
                        minLength={10}
                        maxLength={2000}
                        value={supportMessage}
                        onChange={(e) => setSupportMessage(e.target.value)}
                        placeholder={`Tell us what happened (sent directly to ${SUPPORT_EMAIL})...`}
                        className="w-full resize-none rounded-xl border border-[var(--chat-border)] bg-[var(--chat-input-bg)] px-3 py-2 text-xs text-[var(--chat-text)] outline-none placeholder:text-[var(--chat-text-faint)] focus:border-[var(--chat-accent)]"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs font-medium text-[var(--chat-text-muted)]">
                        Include User ID &amp; device info
                      </span>
                      <SquareCheckbox
                        checked={includeDiagnostics}
                        onChange={() => setIncludeDiagnostics((prev) => !prev)}
                        label="Include User ID and device info"
                      />
                    </div>

                    {supportError && (
                      <p className="rounded-xl border border-red-400/30 bg-red-500/10 px-3 py-2 text-xs font-medium text-red-500">
                        {supportError}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={sendingSupport}
                      className="w-full rounded-xl bg-[var(--chat-accent)] px-4 py-2.5 text-xs font-bold text-white transition hover:opacity-90 disabled:opacity-50"
                    >
                      {sendingSupport
                        ? "Sending..."
                        : `Send to ${SUPPORT_EMAIL}`}
                    </button>
                  </form>
                )}
              </div>

              <p className="text-xs text-[var(--chat-text-muted)]">
                Version {CURRENT_APP_VERSION} · {SUPPORT_EMAIL}
              </p>
            </div>
          )}

          {/* 7. APP VERSION */}
          {section === "app-version" && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-extrabold tracking-tight text-[var(--chat-text)]">
                  App Version
                </h2>
                <p className="mt-1 text-xs text-[var(--chat-text-muted)]">
                  Check your installed Hiee! version and available updates.
                </p>
              </div>

              <div className="rounded-2xl border border-[var(--chat-border)] bg-[var(--chat-surface)] p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-base font-extrabold text-[var(--chat-text)]">
                        Hiee! v{installedAppVersion}
                      </p>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                          updateAvailable
                            ? "bg-[var(--chat-accent)] text-white"
                            : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"
                        }`}
                      >
                        {updateAvailable
                          ? `Update v${latestAppVersion}`
                          : "Latest"}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[var(--chat-text-muted)]">
                      Installed version: v{installedAppVersion} · Latest version:
                      v{latestAppVersion}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={checkingUpdates}
                      onClick={() => void checkForAppUpdates(true)}
                      className="rounded-full border border-[var(--chat-border)] bg-[var(--chat-panel-bg)] px-4 py-2 text-xs font-semibold text-[var(--chat-text)] transition hover:bg-[var(--chat-surface-hover)] disabled:opacity-50"
                    >
                      {checkingUpdates ? "Checking..." : "Check for updates"}
                    </button>
                    {updateAvailable && (
                      <button
                        type="button"
                        onClick={() => void handleApplyAppUpdate()}
                        className="rounded-full bg-[var(--chat-accent)] px-4 py-2 text-xs font-bold text-white transition hover:opacity-90"
                      >
                        Update now
                      </button>
                    )}
                  </div>
                </div>

                {updateCheckNotice && (
                  <p className="mt-3 text-xs font-medium text-[var(--chat-accent)]">
                    {updateCheckNotice}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
