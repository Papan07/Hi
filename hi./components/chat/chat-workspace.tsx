"use client";

import dynamic from "next/dynamic";

declare global {
  interface Window {
    __hieeHandleBack?: () => boolean;
    HieeNativeBar?: unknown;
    HieeNativeCall?: {
      startCallService?: (peerName: string, callType: string) => void;
      setSpeakerphoneOn?: (enabled: boolean) => void;
      stopCallService?: () => void;
      clearPendingCallAction?: () => void;
    };
    __hieePendingCallAction?: {
      action: string;
      callerId?: string;
      conversationId?: string;
      callType?: string;
    };
  }
}
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { AuthUser } from "@/components/auth-portal";
import { BrandLogo } from "@/components/brand-logo";
import { createClient as createSupabaseBrowserClient } from "@/lib/supabase/client";
import { sendUserBroadcast } from "@/lib/chat/supabase-realtime-client";
import { CHAT_THEMES, ChatInsideMenu } from "@/components/chat/chat-inside-menu";
import type { CallLogEntry } from "@/components/chat/chat-calls-panel";
import type {
  ChatBubbleStyle,
  ChatTextSize,
} from "@/components/chat/chat-settings-panel";
import type { SettingsTab } from "@/components/chat/chat-settings-modal";
import { ChatTopMenu } from "@/components/chat/chat-top-menu";
import { AvatarContent } from "@/components/chat/user-avatar";
import { HieeAiIcon } from "@/components/chat/hiee-ai-chat";
import { KeepFocusButton } from "@/components/chat/keep-focus-button";
import type { PostedStatusItem } from "@/components/chat/add-status-views";
import {
  DEFAULT_PRIVACY_SETTINGS,
  type PrivacySettingsData,
} from "@/lib/chat/privacy";
import {
  DEFAULT_NOTIFICATION_SETTINGS,
  isWithinQuietHours,
  type NotificationSettingsData,
} from "@/lib/chat/notifications";
import {
  DEFAULT_CHAT_SETTINGS,
  getChatStrings,
  shouldAutoDownloadMedia,
  type ChatSettingsData,
} from "@/lib/chat/chat-settings";
import {
  DEFAULT_APPEARANCE_SETTINGS,
  countShortEmojiOnly,
  extractFirstMessageLink,
  splitTextWithUrls,
  type AppearanceSettingsData,
} from "@/lib/chat/appearance";
import {
  DocumentAttachmentCard,
  type DocumentOpenPayload,
} from "@/components/chat/document-attachment";
import { useWebRtcCall } from "@/components/chat/use-webrtc-call";
import {
  VoiceMessagePlayer,
  formatAudioClock,
} from "@/components/chat/voice-message-player";
import {
  cancelIncomingCallNotification,
  closeOngoingCallWebNotification,
  notifyIncomingCall,
  notifyIncomingMessage,
  playMessageNotificationSound,
  requestNotificationPermissionOnce,
  showOngoingCallWebNotification,
  startCallerTune,
  startCallRingtone,
  unlockAudioContext,
} from "@/lib/chat/sound-effects";
import { registerPushNotifications } from "@/lib/chat/push-client";

const ChatCallsPanel = dynamic(
  () =>
    import("@/components/chat/chat-calls-panel").then((m) => m.ChatCallsPanel),
  { ssr: false }
);
const ChatProfilePanel = dynamic(
  () =>
    import("@/components/chat/chat-profile-panel").then(
      (m) => m.ChatProfilePanel
    ),
  { ssr: false }
);
const MobileSaveContactModal = dynamic(
  () =>
    import("@/components/chat/mobile-save-contact-modal").then(
      (m) => m.MobileSaveContactModal
    ),
  { ssr: false }
);
const ChatPeoplePanel = dynamic(
  () =>
    import("@/components/chat/chat-people-panel").then(
      (m) => m.ChatPeoplePanel
    ),
  { ssr: false }
);
const ChatSettingsPanel = dynamic(
  () =>
    import("@/components/chat/chat-settings-panel").then(
      (m) => m.ChatSettingsPanel
    ),
  { ssr: false }
);
const ChatStatusPanel = dynamic(
  () =>
    import("@/components/chat/chat-status-panel").then(
      (m) => m.ChatStatusPanel
    ),
  { ssr: false }
);
const ChatSettingsModal = dynamic(
  () =>
    import("@/components/chat/chat-settings-modal").then(
      (m) => m.ChatSettingsModal
    ),
  { ssr: false }
);
const ChatThemeModal = dynamic(
  () =>
    import("@/components/chat/chat-theme-modal").then((m) => m.ChatThemeModal),
  { ssr: false }
);
const ChatThemePanel = dynamic(
  () =>
    import("@/components/chat/chat-theme-panel").then((m) => m.ChatThemePanel),
  { ssr: false }
);
const HieeAiChat = dynamic(
  () => import("@/components/chat/hiee-ai-chat").then((m) => m.HieeAiChat),
  { ssr: false }
);
const ProfilePhotoModal = dynamic(
  () =>
    import("@/components/chat/profile-photo-modal").then(
      (m) => m.ProfilePhotoModal
    ),
  { ssr: false }
);
const CameraCaptureModal = dynamic(
  () =>
    import("@/components/chat/camera-capture-modal").then(
      (m) => m.CameraCaptureModal
    ),
  { ssr: false }
);
const DocumentViewerModal = dynamic(
  () =>
    import("@/components/chat/document-attachment").then(
      (m) => m.DocumentViewerModal
    ),
  { ssr: false }
);
const EmojiPickerPopover = dynamic(
  () =>
    import("@/components/chat/emoji-picker").then((m) => m.EmojiPickerPopover),
  { ssr: false }
);
const MediaPreviewModal = dynamic(
  () =>
    import("@/components/chat/media-preview-modal").then(
      (m) => m.MediaPreviewModal
    ),
  { ssr: false }
);
const WebRtcCallOverlay = dynamic(
  () =>
    import("@/components/chat/webrtc-call-overlay").then(
      (m) => m.WebRtcCallOverlay
    ),
  { ssr: false }
);
import {
  APP_ACCENT_STORAGE_KEY,
  APP_THEME_STORAGE_KEY,
  DEFAULT_APP_THEME_ID,
  getAppTheme,
  getThemeStyleObject,
} from "@/lib/chat/themes";
import {
  hasSpecificUserSearch,
  loadSavedContacts,
  persistSavedContacts,
  type SavedContact,
} from "@/lib/chat/saved-contacts";
import type {
  ChatDirectoryUser,
  SerializedMessage,
  SerializedThread,
} from "@/lib/chat/server";

const QUICK_EMOJIS = ["❤️", "🔥", "👍", "😂", "🙌", "✨"] as const;

function createTempMessageId(): string {
  return `temp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

function createCallLogId(): string {
  return `call_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

function createVoiceFileName(ext: string): string {
  return `voice-${Date.now()}.${ext}`;
}

function getCurrentTimestampMs(): number {
  return Date.now();
}

function formatAttachmentBytes(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

type ChatTab = "all" | "favorites" | "unread" | "people" | "archived";
type NavSection =
  | "chats"
  | "people"
  | "calls"
  | "updates"
  | "settings"
  | "theme"
  | "profile";

interface ChatWorkspaceProps {
  initialUser: AuthUser;
  initialStatusNote: string | null;
  initialThreads: SerializedThread[];
  initialSelectedId: string | null;
  initialMessages: SerializedMessage[];
}

export function ChatWorkspace({
  initialUser,
  initialStatusNote,
  initialThreads,
  initialSelectedId,
  initialMessages,
}: ChatWorkspaceProps) {
  const [user, setUser] = useState<AuthUser>(initialUser);
  const [threads, setThreads] = useState<SerializedThread[]>(initialThreads);
  const [selectedId, setSelectedId] = useState<string | null>(
    initialSelectedId
  );
  const [messagesByThread, setMessagesByThread] = useState<
    Record<string, SerializedMessage[]>
  >(() =>
    initialSelectedId ? { [initialSelectedId]: initialMessages } : {}
  );

  const [activeTab, setActiveTab] = useState<ChatTab>("all");
  const [navSection, setNavSection] = useState<NavSection>("chats");
  const [mobileShowChat, setMobileShowChat] = useState(false);
  const [showMobileAddContact, setShowMobileAddContact] = useState(false);
  const [showMobileSettingsDetail, setShowMobileSettingsDetail] =
    useState(false);
  const [showMobileCallsDetail, setShowMobileCallsDetail] = useState(false);
  const [showMobileStatusViewer, setShowMobileStatusViewer] = useState(false);
  const [mobileStatusAddStep, setMobileStatusAddStep] = useState<
    "gallery" | "text" | "camera" | null
  >(null);
  const [myStatuses, setMyStatuses] = useState<PostedStatusItem[]>([]);
  const [peerStatuses, setPeerStatuses] = useState<
    Record<string, PostedStatusItem[]>
  >({});
  const [mobileSaveContactOpen, setMobileSaveContactOpen] = useState(false);
  const [profilePhotoOpen, setProfilePhotoOpen] = useState(false);
  const [hieeAiOpen, setHieeAiOpen] = useState(false);
  const [workspaceEl, setWorkspaceEl] = useState<HTMLDivElement | null>(null);
  const [savedContacts, setSavedContacts] = useState<SavedContact[]>([]);
  const [savedContactToast, setSavedContactToast] = useState<string | null>(
    null
  );
  const [callLogs, setCallLogs] = useState<CallLogEntry[]>([]);
  const [callMinimized, setCallMinimized] = useState(false);
  const [callActive, setCallActive] = useState(false);
  const [mobileProfileTarget, setMobileProfileTarget] = useState<
    "self" | "contact" | null
  >(null);
  const [desktopProfileMode, setDesktopProfileMode] = useState<
    "contact" | "self"
  >("contact");
  const [showDesktopProfile, setShowDesktopProfile] = useState(false);
  const [showDesktopSidebar, setShowDesktopSidebar] = useState(true);

  const [searchQuery, setSearchQuery] = useState("");
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [loadingThread, setLoadingThread] = useState(false);

  const [replyTo, setReplyTo] = useState<SerializedMessage | null>(null);
  const [emojiMenuOpen, setEmojiMenuOpen] = useState(false);
  const [reactingMsgId, setReactingMsgId] = useState<string | null>(null);
  const [actionMsgId, setActionMsgId] = useState<string | null>(null);

  // Screen 3 toggles
  const [favoriteThreadIds, setFavoriteThreadIds] = useState<Set<string>>(
    () => new Set()
  );
  const [lockedThreadIds, setLockedThreadIds] = useState<Set<string>>(
    () => new Set()
  );
  const [mutedThreadIds, setMutedThreadIds] = useState<Set<string>>(
    () => new Set()
  );
  const [blockedThreadIds, setBlockedThreadIds] = useState<Set<string>>(
    () =>
      new Set(
        initialThreads.filter((t) => t.blockedByMe).map((t) => t.id)
      )
  );
  const [archivedThreadIds, setArchivedThreadIds] = useState<Set<string>>(
    () => new Set()
  );
  const [downloadedMediaIds, setDownloadedMediaIds] = useState<Set<string>>(
    () => new Set()
  );
  const [themeByThread, setThemeByThread] = useState<Record<string, string>>(
    {}
  );
  const [chatNotice, setChatNotice] = useState<string | null>(null);
  const [mediaVisible, setMediaVisible] = useState(true);
  const [bookmarkedMessageIds, setBookmarkedMessageIds] = useState<Set<string>>(
    () => new Set()
  );
  const [showBookmarkedOnly, setShowBookmarkedOnly] = useState(false);

  // Realtime presence & typing
  const [socketConnected, setSocketConnected] = useState(false);
  const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(() => {
    const initial = new Set<string>([initialUser.id]);
    for (const t of initialThreads) {
      if (t.online) initial.add(t.peerId);
    }
    return initial;
  });
  const [typingByThread, setTypingByThread] = useState<Record<string, boolean>>(
    {}
  );
  const [lastSeenByPeerId, setLastSeenByPeerId] = useState<
    Record<string, string>
  >({});

  // User note & menu controls
  const [myNote, setMyNote] = useState(
    initialStatusNote || "Available to chat ✨"
  );
  const [editingNote, setEditingNote] = useState(false);
  const [noteDraft, setNoteDraft] = useState(myNote);
  const [savingNote, setSavingNote] = useState(false);

  const [soundEnabled, setSoundEnabled] = useState(true);
  const [readReceiptsEnabled, setReadReceiptsEnabled] = useState(true);
  const [showOnlineStatus, setShowOnlineStatus] = useState(true);
  const [enterKeySends, setEnterKeySends] = useState(true);
  const [chatTextSize, setChatTextSize] = useState<ChatTextSize>("Small");
  const [bubbleStyle, setBubbleStyle] = useState<ChatBubbleStyle>("Rounded");
  const [privacySettings, setPrivacySettings] = useState<PrivacySettingsData>(
    DEFAULT_PRIVACY_SETTINGS
  );
  const [notificationSettings, setNotificationSettings] =
    useState<NotificationSettingsData>(DEFAULT_NOTIFICATION_SETTINGS);
  const [chatSettings, setChatSettings] = useState<ChatSettingsData>(
    DEFAULT_CHAT_SETTINGS
  );
  const [appearanceSettings, setAppearanceSettings] =
    useState<AppearanceSettingsData>(DEFAULT_APPEARANCE_SETTINGS);
  const [appLockPin, setAppLockPin] = useState<string | null>(null);
  const [isAppLocked, setIsAppLocked] = useState(false);
  const [appLockInput, setAppLockInput] = useState("");
  const [appLockError, setAppLockError] = useState<string | null>(null);
  const prefsLoadedRef = useRef(false);
  const [appThemeId, setAppThemeId] = useState<string>(DEFAULT_APP_THEME_ID);
  const [appAccentColor, setAppAccentColor] = useState<string | null>(null);
  const [activeModal, setActiveModal] = useState<
    "profile" | "settings" | "switch" | "theme" | null
  >(null);

  function handleOpenMenuModal(
    modal: "profile" | "settings" | "switch" | "theme"
  ) {
    if (modal === "settings") {
      setNavSection("settings");
      setShowMobileSettingsDetail(false);
      setShowDesktopProfile(false);
      setActiveModal(null);
      return;
    }
    if (modal === "theme") {
      setNavSection("theme");
      setShowDesktopProfile(false);
      setActiveModal(null);
      return;
    }
    setActiveModal(modal);
  }

  // New chat modal state
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [newChatQuery, setNewChatQuery] = useState("");
  const [directoryUsers, setDirectoryUsers] = useState<ChatDirectoryUser[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [newChatError, setNewChatError] = useState<string | null>(null);

  // Camera, media upload, voice recorder & lightbox state
  const [cameraOpen, setCameraOpen] = useState(false);
  const [pendingMediaFile, setPendingMediaFile] = useState<File | null>(null);
  const [lightboxImageUrl, setLightboxImageUrl] = useState<string | null>(null);
  const [viewingDocument, setViewingDocument] =
    useState<DocumentOpenPayload | null>(null);
  const [editingMessage, setEditingMessage] =
    useState<SerializedMessage | null>(null);
  const isClient = useSyncExternalStore(
    () => () => { },
    () => true,
    () => false
  );

  function formatLocalMessageTime(
    iso: string | null | undefined,
    fallback: string
  ): string {
    if (!isClient || !iso) return fallback;
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) return fallback;
    return parsed.toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit",
    });
  }

  function formatLastSeen(iso: string | null | undefined): string | null {
    if (!isClient || !iso) return null;
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) return null;
    const now = new Date();
    const diffMs = now.getTime() - parsed.getTime();
    if (diffMs < 60_000) {
      return "last seen just now";
    }
    const timeStr = parsed.toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit",
    });
    const sameDay =
      parsed.getFullYear() === now.getFullYear() &&
      parsed.getMonth() === now.getMonth() &&
      parsed.getDate() === now.getDate();
    if (sameDay) {
      return `last seen today at ${timeStr}`;
    }
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    const isYesterday =
      parsed.getFullYear() === yesterday.getFullYear() &&
      parsed.getMonth() === yesterday.getMonth() &&
      parsed.getDate() === yesterday.getDate();
    if (isYesterday) {
      return `last seen yesterday at ${timeStr}`;
    }
    if (diffMs < 7 * 24 * 60 * 60 * 1000) {
      const weekday = parsed.toLocaleDateString([], { weekday: "short" });
      return `last seen ${weekday} at ${timeStr}`;
    }
    const dateStr = parsed.toLocaleDateString([], {
      month: "short",
      day: "numeric",
    });
    return `last seen ${dateStr}`;
  }
  function formatLocalThreadTime(
    iso: string | null | undefined,
    fallback: string
  ): string {
    if (!isClient || !iso) return fallback;
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) return fallback;
    const now = new Date();
    const sameDay =
      parsed.getFullYear() === now.getFullYear() &&
      parsed.getMonth() === now.getMonth() &&
      parsed.getDate() === now.getDate();
    if (sameDay) {
      return parsed.toLocaleTimeString([], {
        hour: "numeric",
        minute: "2-digit",
      });
    }
    return parsed.toLocaleDateString([], {
      month: "short",
      day: "numeric",
    });
  }
  const [deleteTargetMsg, setDeleteTargetMsg] =
    useState<SerializedMessage | null>(null);
  const [messageMenu, setMessageMenu] = useState<{
    msg: SerializedMessage;
    x?: number;
    y?: number;
  } | null>(null);
  const [deletingMsg, setDeletingMsg] = useState(false);
  const [threadMenu, setThreadMenu] = useState<{
    thread: SerializedThread;
    x?: number;
    y?: number;
  } | null>(null);
  const [threadConfirmAction, setThreadConfirmAction] = useState<{
    thread: SerializedThread;
    mode: "clear" | "delete";
  } | null>(null);
  const [deletingThread, setDeletingThread] = useState(false);
  const [pressingThreadId, setPressingThreadId] = useState<string | null>(null);
  const [profileRemoteSummary, setProfileRemoteSummary] = useState<{
    key: string;
    mediaItems: SerializedMessage[];
    totalMessageCount: number;
  } | null>(null);
  const [swipeReply, setSwipeReply] = useState<{
    msgId: string;
    offset: number;
  } | null>(null);
  const [voiceStatus, setVoiceStatus] = useState<
    "idle" | "recording" | "preview"
  >("idle");
  const [voiceSeconds, setVoiceSeconds] = useState(0);
  const [voiceBlob, setVoiceBlob] = useState<Blob | null>(null);
  const [voicePreviewUrl, setVoicePreviewUrl] = useState<string | null>(null);

  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const prevScrollThreadIdRef = useRef<string | null>(null);
  const prevScrollCountRef = useRef<number>(0);
  const prevMobileShowChatRef = useRef<boolean>(false);
  const isNearBottomRef = useRef<boolean>(true);
  const supabaseRef = useRef<SupabaseClient | null>(null);
  const presenceChannelRef = useRef<ReturnType<
    SupabaseClient["channel"]
  > | null>(null);
  const readReceiptsEnabledRef = useRef(readReceiptsEnabled);
  const showOnlineStatusRef = useRef(showOnlineStatus);
  const onlineUserIdsRef = useRef<Set<string>>(new Set([initialUser.id]));
  const selectedIdRef = useRef<string | null>(selectedId);
  const mobileShowChatRef = useRef<boolean>(mobileShowChat);
  const navSectionRef = useRef<NavSection>(navSection);
  const soundEnabledRef = useRef(soundEnabled);
  const notificationSettingsRef = useRef(notificationSettings);
  const chatSettingsRef = useRef(chatSettings);
  const archivedThreadIdsRef = useRef(archivedThreadIds);
  const mutedThreadIdsRef = useRef(mutedThreadIds);
  const notifiedMsgIdsRef = useRef<Set<string>>(new Set());
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const typingExpiryTimersRef = useRef<
    Map<string, ReturnType<typeof setTimeout>>
  >(new Map());
  const lastTypingEmitRef = useRef(0);
  const messageInputRef = useRef<HTMLTextAreaElement>(null);
  const msgSwipeRef = useRef<{
    msgId: string;
    startX: number;
    startY: number;
    locked: "h" | "v" | null;
    triggered: boolean;
    offset: number;
  } | null>(null);
  const suppressBubbleClickRef = useRef(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const voiceStreamRef = useRef<MediaStream | null>(null);
  const voiceChunksRef = useRef<BlobPart[]>([]);
  const voiceTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const voiceDurationRef = useRef(0);
  const voiceSendOnStopRef = useRef(false);
  const msgLongPressTimerRef = useRef<number | null>(null);
  const msgLongPressFiredRef = useRef(false);
  const msgTouchOriginRef = useRef<{ x: number; y: number } | null>(null);
  const composerFocusedOnTapRef = useRef(false);
  const threadLongPressTimerRef = useRef<number | null>(null);
  const threadLongPressFiredRef = useRef(false);
  const threadTouchOriginRef = useRef<{ x: number; y: number } | null>(null);
  const threadMenuOpenedAtRef = useRef(0);
  const lastThreadLongPressAtRef = useRef(0);
  const pressingClearTimerRef = useRef<number | null>(null);
  const openThreadTimerRef = useRef<number | null>(null);

  const canGoBackInApp = Boolean(
    (callActive && !callMinimized) ||
      lightboxImageUrl ||
    viewingDocument ||
    cameraOpen ||
    pendingMediaFile ||
    profilePhotoOpen ||
    mobileSaveContactOpen ||
    newChatOpen ||
    threadConfirmAction ||
    threadMenu ||
    messageMenu ||
    deleteTargetMsg ||
    activeModal ||
    emojiMenuOpen ||
    actionMsgId ||
    reactingMsgId ||
    editingNote ||
    mobileStatusAddStep ||
    showMobileStatusViewer ||
    showMobileAddContact ||
    showMobileSettingsDetail ||
    showMobileCallsDetail ||
    mobileProfileTarget ||
    hieeAiOpen ||
    mobileShowChat ||
    navSection !== "chats"
  );

  const handleInAppBack = useCallback((): boolean => {
    if (callActive && !callMinimized) {
      setCallMinimized(true);
      return true;
    }
    if (lightboxImageUrl) {
      setLightboxImageUrl(null);
      return true;
    }
    if (viewingDocument) {
      setViewingDocument(null);
      return true;
    }
    if (cameraOpen) {
      setCameraOpen(false);
      return true;
    }
    if (pendingMediaFile) {
      setPendingMediaFile(null);
      return true;
    }
    if (profilePhotoOpen) {
      setProfilePhotoOpen(false);
      return true;
    }
    if (mobileSaveContactOpen) {
      setMobileSaveContactOpen(false);
      return true;
    }
    if (newChatOpen) {
      setNewChatOpen(false);
      return true;
    }
    if (threadConfirmAction) {
      setThreadConfirmAction(null);
      return true;
    }
    if (threadMenu) {
      setThreadMenu(null);
      return true;
    }
    if (messageMenu) {
      setMessageMenu(null);
      return true;
    }
    if (deleteTargetMsg) {
      setDeleteTargetMsg(null);
      return true;
    }
    if (activeModal) {
      setActiveModal(null);
      return true;
    }
    if (emojiMenuOpen) {
      setEmojiMenuOpen(false);
      return true;
    }
    if (actionMsgId || reactingMsgId) {
      setActionMsgId(null);
      setReactingMsgId(null);
      return true;
    }
    if (editingNote) {
      setEditingNote(false);
      return true;
    }
    if (mobileStatusAddStep) {
      setMobileStatusAddStep(null);
      return true;
    }
    if (showMobileStatusViewer) {
      setShowMobileStatusViewer(false);
      return true;
    }
    if (showMobileAddContact) {
      setShowMobileAddContact(false);
      return true;
    }
    if (showMobileSettingsDetail) {
      setShowMobileSettingsDetail(false);
      return true;
    }
    if (showMobileCallsDetail) {
      setShowMobileCallsDetail(false);
      return true;
    }
    if (mobileProfileTarget) {
      setMobileProfileTarget(null);
      return true;
    }
    if (hieeAiOpen) {
      setHieeAiOpen(false);
      return true;
    }
    if (mobileShowChat) {
      setMobileShowChat(false);
      return true;
    }
    if (navSection !== "chats") {
      setNavSection("chats");
      return true;
    }
    return false;
  }, [
    actionMsgId,
    activeModal,
    callActive,
    callMinimized,
    cameraOpen,
    deleteTargetMsg,
    threadConfirmAction,
    editingNote,
    emojiMenuOpen,
    hieeAiOpen,
    lightboxImageUrl,
    mobileProfileTarget,
    mobileSaveContactOpen,
    mobileShowChat,
    navSection,
    newChatOpen,
    pendingMediaFile,
    profilePhotoOpen,
    reactingMsgId,
    showMobileAddContact,
    showMobileCallsDetail,
    showMobileSettingsDetail,
    showMobileStatusViewer,
    mobileStatusAddStep,
    messageMenu,
    threadMenu,
    viewingDocument,
  ]);

  const handleInAppBackRef = useRef(handleInAppBack);
  useEffect(() => {
    handleInAppBackRef.current = handleInAppBack;
  }, [handleInAppBack]);

  useEffect(() => {
    window.__hieeHandleBack = () => handleInAppBackRef.current();
    return () => {
      delete window.__hieeHandleBack;
    };
  }, []);

  useEffect(() => {
    if (window.HieeNativeBar) return;

    if (
      canGoBackInApp &&
      !(window.history.state as { hieeInApp?: boolean } | null)?.hieeInApp
    ) {
      window.history.pushState({ hieeInApp: true }, "");
    }
  }, [canGoBackInApp]);

  useEffect(() => {
    if (window.HieeNativeBar) return;

    const handlePopState = () => {
      handleInAppBackRef.current();
    };
    window.addEventListener("popstate", handlePopState);
    return () => {
      window.removeEventListener("popstate", handlePopState);
    };
  }, []);

  useEffect(() => {
    selectedIdRef.current = selectedId;
  }, [selectedId]);

  useEffect(() => {
    mobileShowChatRef.current = mobileShowChat;
  }, [mobileShowChat]);

  useEffect(() => {
    navSectionRef.current = navSection;
  }, [navSection]);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    notificationSettingsRef.current = notificationSettings;
  }, [notificationSettings]);

  useEffect(() => {
    chatSettingsRef.current = chatSettings;
  }, [chatSettings]);

  useEffect(() => {
    archivedThreadIdsRef.current = archivedThreadIds;
  }, [archivedThreadIds]);

  useEffect(() => {
    readReceiptsEnabledRef.current = readReceiptsEnabled;
  }, [readReceiptsEnabled]);

  useEffect(() => {
    showOnlineStatusRef.current = showOnlineStatus;
    const ch = presenceChannelRef.current;
    if (!ch) return;
    if (showOnlineStatus) {
      void ch.track({
        userId: user.id,
        onlineAt: new Date().toISOString(),
      });
    } else {
      void ch.untrack();
    }
  }, [showOnlineStatus, user.id]);

  useEffect(() => {
    void Promise.resolve().then(() => {
      try {
        const raw = window.localStorage.getItem("hi_chat_prefs_v1");
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<{
            soundEnabled: boolean;
            readReceiptsEnabled: boolean;
            showOnlineStatus: boolean;
            enterKeySends: boolean;
            chatTextSize: ChatTextSize;
            bubbleStyle: ChatBubbleStyle;
            mutedThreadIds: string[];
            blockedThreadIds: string[];
            archivedThreadIds: string[];
            downloadedMediaIds: string[];
            notificationSettings: NotificationSettingsData;
            chatSettings: ChatSettingsData;
            appearanceSettings: AppearanceSettingsData;
          }>;
          if (typeof parsed.soundEnabled === "boolean") {
            setSoundEnabled(parsed.soundEnabled);
          }
          if (parsed.notificationSettings) {
            setNotificationSettings((prev) => ({
              ...prev,
              ...parsed.notificationSettings,
            }));
          }
          if (parsed.chatSettings) {
            setChatSettings((prev) => ({
              ...prev,
              ...parsed.chatSettings,
            }));
          }
          if (parsed.appearanceSettings) {
            setAppearanceSettings((prev) => ({
              ...prev,
              ...parsed.appearanceSettings,
            }));
          }
          if (typeof parsed.readReceiptsEnabled === "boolean") {
            setReadReceiptsEnabled(parsed.readReceiptsEnabled);
          }
          if (typeof parsed.showOnlineStatus === "boolean") {
            setShowOnlineStatus(parsed.showOnlineStatus);
          }
          if (typeof parsed.enterKeySends === "boolean") {
            setEnterKeySends(parsed.enterKeySends);
          }
          if (
            parsed.chatTextSize === "Small" ||
            parsed.chatTextSize === "Medium" ||
            parsed.chatTextSize === "Large"
          ) {
            setChatTextSize(parsed.chatTextSize);
          }
          if (
            parsed.bubbleStyle === "Rounded" ||
            parsed.bubbleStyle === "Compact" ||
            parsed.bubbleStyle === "Pill"
          ) {
            setBubbleStyle(parsed.bubbleStyle);
          }
          if (Array.isArray(parsed.mutedThreadIds)) {
            setMutedThreadIds(
              new Set(
                parsed.mutedThreadIds.filter(
                  (id): id is string => typeof id === "string"
                )
              )
            );
          }
          if (Array.isArray(parsed.blockedThreadIds)) {
            setBlockedThreadIds(
              new Set(
                parsed.blockedThreadIds.filter(
                  (id): id is string => typeof id === "string"
                )
              )
            );
          }
          if (Array.isArray(parsed.archivedThreadIds)) {
            setArchivedThreadIds(
              new Set(
                parsed.archivedThreadIds.filter(
                  (id): id is string => typeof id === "string"
                )
              )
            );
          }
          if (Array.isArray(parsed.downloadedMediaIds)) {
            setDownloadedMediaIds(
              new Set(
                parsed.downloadedMediaIds.filter(
                  (id): id is string => typeof id === "string"
                )
              )
            );
          }
        }
        const rawLock = window.localStorage.getItem("hi_app_lock_v1");
        if (rawLock) {
          const parsedLock = JSON.parse(rawLock) as {
            enabled?: boolean;
            pin?: string;
          };
          if (
            parsedLock?.enabled &&
            typeof parsedLock.pin === "string" &&
            /^\d{4,6}$/.test(parsedLock.pin)
          ) {
            setAppLockPin(parsedLock.pin);
            setIsAppLocked(true);
          }
        }
      } catch {
        // Ignore storage read errors.
      } finally {
        prefsLoadedRef.current = true;
      }

      void fetch("/api/auth/privacy", { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { privacy?: PrivacySettingsData } | null) => {
          if (!data?.privacy) return;
          setPrivacySettings(data.privacy);
          if (data.privacy.lastSeenVis === "Nobody") {
            setShowOnlineStatus(false);
          }
        })
        .catch(() => { });

      void fetch("/api/auth/notifications", { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { notifications?: NotificationSettingsData } | null) => {
          if (!data?.notifications) return;
          setNotificationSettings(data.notifications);
          setSoundEnabled(data.notifications.messageNotifications);
        })
        .catch(() => { });

      void fetch("/api/auth/chats", { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { chatSettings?: ChatSettingsData } | null) => {
          if (!data?.chatSettings) return;
          setChatSettings(data.chatSettings);
          setEnterKeySends(data.chatSettings.enterKeySends);
          if (Array.isArray(data.chatSettings.archivedThreadIds)) {
            setArchivedThreadIds(new Set(data.chatSettings.archivedThreadIds));
          }
        })
        .catch(() => { });

      void fetch("/api/auth/appearance", { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { appearance?: AppearanceSettingsData } | null) => {
          if (!data?.appearance) return;
          setAppearanceSettings(data.appearance);
          setChatTextSize(data.appearance.textSize);
          setBubbleStyle(data.appearance.bubbleStyle);
        })
        .catch(() => { });
    });
  }, []);

  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.classList.toggle(
      "hiee-reduce-motion",
      appearanceSettings.reduceMotion
    );
    return () => {
      document.documentElement.classList.remove("hiee-reduce-motion");
    };
  }, [appearanceSettings.reduceMotion]);

  useEffect(() => {
    if (!prefsLoadedRef.current) return;
    try {
      window.localStorage.setItem(
        "hi_chat_prefs_v1",
        JSON.stringify({
          soundEnabled,
          readReceiptsEnabled,
          showOnlineStatus,
          enterKeySends,
          chatTextSize,
          bubbleStyle,
          mutedThreadIds: Array.from(mutedThreadIds),
          blockedThreadIds: Array.from(blockedThreadIds),
          archivedThreadIds: Array.from(archivedThreadIds),
          downloadedMediaIds: Array.from(downloadedMediaIds),
          notificationSettings,
          chatSettings,
          appearanceSettings,
        })
      );
    } catch {
      // Ignore storage write errors.
    }
  }, [
    soundEnabled,
    readReceiptsEnabled,
    showOnlineStatus,
    enterKeySends,
    chatTextSize,
    bubbleStyle,
    mutedThreadIds,
    blockedThreadIds,
    archivedThreadIds,
    downloadedMediaIds,
    notificationSettings,
    chatSettings,
    appearanceSettings,
  ]);

  const handleUpdatePrivacy = useCallback(
    async (
      patch: Partial<PrivacySettingsData> & {
        twoStepAction?: "enable" | "disable";
        twoStepPin?: string;
      }
    ): Promise<{ ok: boolean; error?: string }> => {
      try {
        const res = await fetch("/api/auth/privacy", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(patch),
        });
        const data = (await res.json().catch(() => ({}))) as {
          privacy?: PrivacySettingsData;
          error?: string;
        };
        if (!res.ok || !data.privacy) {
          return {
            ok: false,
            error: data.error || "Could not update privacy settings.",
          };
        }
        setPrivacySettings(data.privacy);
        if (patch.lastSeenVis !== undefined) {
          setShowOnlineStatus(data.privacy.lastSeenVis !== "Nobody");
        }
        return { ok: true };
      } catch {
        return { ok: false, error: "Could not update privacy settings." };
      }
    },
    []
  );

  const handleUpdateNotifications = useCallback(
    async (
      patch: Partial<NotificationSettingsData>
    ): Promise<{ ok: boolean; error?: string }> => {
      const utcOffsetMinutes = -new Date().getTimezoneOffset();
      const optimisticPatch = { ...patch, utcOffsetMinutes };
      setNotificationSettings((prev) => ({ ...prev, ...optimisticPatch }));
      if (typeof patch.messageNotifications === "boolean") {
        setSoundEnabled(patch.messageNotifications);
      }

      try {
        const res = await fetch("/api/auth/notifications", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(optimisticPatch),
        });
        const data = (await res.json().catch(() => ({}))) as {
          notifications?: NotificationSettingsData;
          error?: string;
        };
        if (!res.ok || !data.notifications) {
          return {
            ok: false,
            error: data.error || "Could not update notification settings.",
          };
        }
        setNotificationSettings(data.notifications);
        setSoundEnabled(data.notifications.messageNotifications);
        return { ok: true };
      } catch {
        return { ok: false, error: "Could not update notification settings." };
      }
    },
    []
  );

  const handleToggleSound = useCallback(() => {
    const next = !notificationSettingsRef.current.messageNotifications;
    void handleUpdateNotifications({ messageNotifications: next });
  }, [handleUpdateNotifications]);

  const handleUpdateChatSettings = useCallback(
    async (
      patch: Partial<ChatSettingsData>
    ): Promise<{ ok: boolean; error?: string }> => {
      setChatSettings((prev) => ({ ...prev, ...patch }));
      if (typeof patch.enterKeySends === "boolean") {
        setEnterKeySends(patch.enterKeySends);
      }

      try {
        const res = await fetch("/api/auth/chats", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(patch),
        });
        const data = (await res.json().catch(() => ({}))) as {
          chatSettings?: ChatSettingsData;
          error?: string;
        };
        if (!res.ok || !data.chatSettings) {
          return {
            ok: false,
            error: data.error || "Could not update chat settings.",
          };
        }
        setChatSettings(data.chatSettings);
        setEnterKeySends(data.chatSettings.enterKeySends);
        return { ok: true };
      } catch {
        return { ok: false, error: "Could not update chat settings." };
      }
    },
    []
  );

  const handleUpdateAppearanceSettings = useCallback(
    async (
      patch: Partial<AppearanceSettingsData>
    ): Promise<{ ok: boolean; error?: string }> => {
      setAppearanceSettings((prev) => ({ ...prev, ...patch }));
      if (patch.textSize !== undefined) {
        setChatTextSize(patch.textSize);
      }
      if (patch.bubbleStyle !== undefined) {
        setBubbleStyle(patch.bubbleStyle);
      }

      try {
        const res = await fetch("/api/auth/appearance", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(patch),
        });
        const data = (await res.json().catch(() => ({}))) as {
          appearance?: AppearanceSettingsData;
          error?: string;
        };
        if (!res.ok || !data.appearance) {
          return {
            ok: false,
            error: data.error || "Could not update appearance settings.",
          };
        }
        setAppearanceSettings(data.appearance);
        setChatTextSize(data.appearance.textSize);
        setBubbleStyle(data.appearance.bubbleStyle);
        return { ok: true };
      } catch {
        return { ok: false, error: "Could not update appearance settings." };
      }
    },
    []
  );

  const handleExportChatsBackup = useCallback(async (): Promise<{
    threadCount: number;
    messageCount: number;
  }> => {
    let messageCount = 0;
    const exportedThreads = await Promise.all(
      threads.map(async (t) => {
        let msgs = messagesByThread[t.id];
        if (!msgs) {
          try {
            const res = await fetch(`/api/chat/threads/${t.id}/messages?skipRead=1`, {
              cache: "no-store",
            });
            if (res.ok) {
              const data = (await res.json()) as {
                messages?: SerializedMessage[];
              };
              msgs = data.messages ?? [];
            }
          } catch {
            msgs = [];
          }
        }
        const safeMsgs = msgs ?? [];
        messageCount += safeMsgs.length;
        return {
          id: t.id,
          name: t.name,
          handle: t.handle,
          isArchived: archivedThreadIds.has(t.id),
          isMuted: mutedThreadIds.has(t.id),
          lastMessageText: t.lastMessageText,
          lastMessageTime: t.lastMessageTime,
          messages: safeMsgs.map((m) => ({
            id: m.id,
            sender: m.sender,
            senderName: m.senderName,
            text: m.text,
            createdAt: m.createdAt,
            attachmentType: m.attachmentType ?? null,
            attachmentLabel: m.attachmentLabel ?? null,
          })),
        };
      })
    );

    const payload = {
      exportedAt: new Date().toISOString(),
      user: {
        id: user.id,
        name: user.name,
        username: user.username,
        email: user.email,
      },
      threadCount: exportedThreads.length,
      messageCount,
      threads: exportedThreads,
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `hiee-chats-backup-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);

    return { threadCount: exportedThreads.length, messageCount };
  }, [
    threads,
    messagesByThread,
    archivedThreadIds,
    mutedThreadIds,
    user.id,
    user.name,
    user.username,
    user.email,
  ]);

  const handleSaveAppLock = useCallback((pin: string | null) => {
    setAppLockPin(pin);
    setIsAppLocked(false);
    setAppLockInput("");
    setAppLockError(null);
    try {
      if (pin) {
        window.localStorage.setItem(
          "hi_app_lock_v1",
          JSON.stringify({ enabled: true, pin })
        );
      } else {
        window.localStorage.removeItem("hi_app_lock_v1");
      }
    } catch {
      // Ignore storage errors.
    }
  }, []);

  useEffect(() => {
    mutedThreadIdsRef.current = mutedThreadIds;
  }, [mutedThreadIds]);

  useEffect(() => {
    const handleFirstInteraction = () => {
      unlockAudioContext();
      requestNotificationPermissionOnce();
      void registerPushNotifications();
    };
    window.addEventListener("pointerdown", handleFirstInteraction, {
      passive: true,
    });
    window.addEventListener("keydown", handleFirstInteraction, {
      passive: true,
    });
    return () => {
      window.removeEventListener("pointerdown", handleFirstInteraction);
      window.removeEventListener("keydown", handleFirstInteraction);
    };
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        const saved = window.localStorage.getItem(APP_THEME_STORAGE_KEY);
        if (saved) {
          setAppThemeId(saved);
        }
        const savedAccent = window.localStorage.getItem(APP_ACCENT_STORAGE_KEY);
        if (savedAccent) {
          setAppAccentColor(savedAccent);
        }
        const savedCallLogs = window.localStorage.getItem(
          `hi_call_logs_${initialUser.id}`
        );
        if (savedCallLogs) {
          const parsed = JSON.parse(savedCallLogs) as CallLogEntry[];
          if (Array.isArray(parsed)) {
            setCallLogs(parsed);
          }
        }
        setSavedContacts(loadSavedContacts(initialUser.id));
        const cachedAvatar = window.localStorage.getItem(
          `hi_user_avatar_${initialUser.id}`
        );
        if (cachedAvatar) {
          setUser((prev) =>
            prev.avatarUrl ? prev : { ...prev, avatarUrl: cachedAvatar }
          );
        }
      } catch {
        // Ignore storage read errors in restricted environments.
      }
    }, 0);

    let cancelled = false;
    void fetch("/api/auth/avatar")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { avatarUrl?: string | null } | null) => {
        if (cancelled || !data) return;
        const serverUrl = data.avatarUrl ?? null;
        setUser((prev) => ({ ...prev, avatarUrl: serverUrl }));
        try {
          if (serverUrl) {
            window.localStorage.setItem(
              `hi_user_avatar_${initialUser.id}`,
              serverUrl
            );
          } else {
            window.localStorage.removeItem(`hi_user_avatar_${initialUser.id}`);
          }
        } catch {
          // Ignore storage write errors.
        }
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [initialUser.id]);

  function handleSaveContact(contact: SavedContact) {
    setSavedContacts((prev) => {
      const filtered = prev.filter((item) => {
        if (item.id === contact.id) return false;
        if (
          contact.matchedUserId &&
          item.matchedUserId === contact.matchedUserId
        ) {
          return false;
        }
        return true;
      });
      const next = [contact, ...filtered];
      persistSavedContacts(user.id, next);
      return next;
    });
    setSavedContactToast(`${contact.name} saved to People`);
    setTimeout(() => {
      setSavedContactToast((prev) =>
        prev === `${contact.name} saved to People` ? null : prev
      );
    }, 2600);
  }

  function handleSelectAppTheme(nextThemeId: string) {
    setAppThemeId(nextThemeId);
    setAppAccentColor(null);
    try {
      window.localStorage.setItem(APP_THEME_STORAGE_KEY, nextThemeId);
      window.localStorage.removeItem(APP_ACCENT_STORAGE_KEY);
    } catch {
      // Ignore storage write errors.
    }
  }

  function handleApplyCustomTheme(next: {
    themeId: string;
    accentColor: string | null;
    textSize: ChatTextSize;
  }) {
    setAppThemeId(next.themeId);
    setAppAccentColor(next.accentColor);
    void handleUpdateAppearanceSettings({ textSize: next.textSize });
    try {
      window.localStorage.setItem(APP_THEME_STORAGE_KEY, next.themeId);
      if (next.accentColor) {
        window.localStorage.setItem(APP_ACCENT_STORAGE_KEY, next.accentColor);
      } else {
        window.localStorage.removeItem(APP_ACCENT_STORAGE_KEY);
      }
    } catch {
      // Ignore storage write errors.
    }
  }

  const sendRtcSignal = useCallback(
    async (
      targetUserId: string,
      eventName: string,
      payload: Record<string, unknown>
    ) => {
      const client = supabaseRef.current ?? createSupabaseBrowserClient();
      await sendUserBroadcast(client, targetUserId, eventName, payload);
    },
    []
  );

  const isPeerOnlineForCall = useCallback(
    (peerId: string) => onlineUserIdsRef.current.has(peerId),
    []
  );

  const webrtc = useWebRtcCall({
    currentUser: user,
    isRealtimeConnected: socketConnected,
    isPeerOnline: isPeerOnlineForCall,
    onlineUserIds,
    sendSignal: sendRtcSignal,
  });

  const handleWebRtcSignal = webrtc.handleSignalEvent;
  const acceptIncomingCall = webrtc.acceptCall;
  const endActiveCall = webrtc.endCall;
  const isCallInProgress =
    webrtc.status === "outgoing" || webrtc.status === "connected";
  const webrtcSignalRef = useRef(handleWebRtcSignal);
  const webrtcStatusRef = useRef(webrtc.status);
  const webrtcPeerRef = useRef(webrtc.peer);
  const acceptIncomingCallRef = useRef(acceptIncomingCall);
  const endActiveCallRef = useRef(endActiveCall);
  useEffect(() => {
    webrtcSignalRef.current = handleWebRtcSignal;
  }, [handleWebRtcSignal]);
  useEffect(() => {
    webrtcStatusRef.current = webrtc.status;
    webrtcPeerRef.current = webrtc.peer;
  }, [webrtc.status, webrtc.peer]);
  useEffect(() => {
    acceptIncomingCallRef.current = acceptIncomingCall;
  }, [acceptIncomingCall]);
  useEffect(() => {
    endActiveCallRef.current = endActiveCall;
  }, [endActiveCall]);

  const pendingAutoAcceptRef = useRef<{
    callerId?: string;
    conversationId?: string;
  } | null>(null);

  const acknowledgeDelivered = useCallback((conversationId?: string) => {
    if (typeof navigator !== "undefined" && navigator.onLine === false) return;
    void fetch("/api/chat/delivered", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(conversationId ? { conversationId } : {}),
    }).catch(() => { });
  }, []);

  const loadStatuses = useCallback(async () => {
    try {
      const res = await fetch("/api/chat/statuses", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as {
        myStatuses?: PostedStatusItem[];
        peerStatuses?: Record<string, PostedStatusItem[]>;
      };
      if (Array.isArray(data.myStatuses)) {
        setMyStatuses(data.myStatuses);
      }
      if (data.peerStatuses && typeof data.peerStatuses === "object") {
        setPeerStatuses(data.peerStatuses);
      }
    } catch {
      // Ignore transient status fetch failures.
    }
  }, []);

  const handleMarkStatusViewed = useCallback(
    (peerUserId: string, statusId: string) => {
      setPeerStatuses((prev) => {
        const list = prev[peerUserId];
        if (!list) return prev;
        let changed = false;
        const nextList = list.map((s) => {
          if (s.id === statusId && !s.viewedByMe) {
            changed = true;
            return { ...s, viewedByMe: true };
          }
          return s;
        });
        return changed ? { ...prev, [peerUserId]: nextList } : prev;
      });

      void fetch("/api/chat/statuses", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ statusIds: [statusId] }),
      }).catch(() => { });
    },
    []
  );

  const unseenStatusCount = Object.values(peerStatuses).filter((items) =>
    items.some((s) => !s.viewedByMe)
  ).length;

  const isActivelyViewingThread = useCallback((threadId: string | null) => {
    if (!threadId) return false;
    if (
      typeof document !== "undefined" &&
      document.visibilityState !== "visible"
    ) {
      return false;
    }
    if (navSectionRef.current !== "chats") {
      return false;
    }
    if (
      typeof window !== "undefined" &&
      window.innerWidth < 768 &&
      !mobileShowChatRef.current
    ) {
      return false;
    }
    return selectedIdRef.current === threadId;
  }, []);

  const loadMessages = useCallback(
    async (threadId: string, silent = false, markAsRead?: boolean) => {
      if (!silent) setLoadingThread(true);
      try {
        const activelyViewing =
          markAsRead ?? isActivelyViewingThread(threadId);
        const shouldMarkRead = activelyViewing && readReceiptsEnabledRef.current;
        const qs = shouldMarkRead ? "" : "?skipRead=1";
        const response = await fetch(
          `/api/chat/threads/${threadId}/messages${qs}`,
          {
            cache: "no-store",
          }
        );
        if (!response.ok) return;
        const data = (await response.json()) as {
          messages: SerializedMessage[];
          pinnedMessageId: string | null;
          pinnedText: string | null;
        };
        setMessagesByThread((prev) => ({
          ...prev,
          [threadId]: data.messages,
        }));
        setThreads((prev) =>
          prev.map((t) =>
            t.id === threadId
              ? {
                ...t,
                unreadCount: activelyViewing ? 0 : t.unreadCount,
                pinnedMessageId: data.pinnedMessageId,
                pinnedText: data.pinnedText,
              }
              : t
          )
        );
      } finally {
        if (!silent) setLoadingThread(false);
      }
    },
    [isActivelyViewingThread]
  );

  const refreshThreads = useCallback(async () => {
    try {
      const response = await fetch("/api/chat/threads", {
        cache: "no-store",
      });
      if (!response.ok) return;
      const data = (await response.json()) as { threads: SerializedThread[] };
      setThreads(data.threads);
      setBlockedThreadIds(
        new Set(data.threads.filter((t) => t.blockedByMe).map((t) => t.id))
      );
    } catch {
      // Ignore transient background poll errors.
    }
  }, []);

  const checkPendingCall = useCallback(async () => {
    try {
      const res = await fetch("/api/chat/calls/pending", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { call: unknown };
      if (data?.call) {
        void handleWebRtcSignal("webrtc:offer", data.call);
      }
    } catch {
      // Ignore transient pending call lookup failures.
    }
  }, [handleWebRtcSignal]);

  useEffect(() => {
    const consumePendingCallAction = (detail?: {
      action?: string;
      callerId?: string;
      conversationId?: string;
    }) => {
      const actionData = detail ?? window.__hieePendingCallAction;
      if (!actionData?.action) return false;

      if (actionData.action === "open_call") {
        window.__hieePendingCallAction = undefined;
        window.HieeNativeCall?.clearPendingCallAction?.();
        setCallMinimized(false);
        return true;
      }

      if (actionData.action === "end") {
        window.__hieePendingCallAction = undefined;
        window.HieeNativeCall?.clearPendingCallAction?.();
        setCallMinimized(false);
        endActiveCallRef.current();
        return true;
      }

      if (actionData.action === "accept") {
        window.__hieePendingCallAction = undefined;
        window.HieeNativeCall?.clearPendingCallAction?.();
        cancelIncomingCallNotification();
        setCallMinimized(false);

        if (
          webrtcStatusRef.current === "incoming" &&
          webrtcPeerRef.current &&
          (!actionData.callerId || actionData.callerId === webrtcPeerRef.current.id)
        ) {
          pendingAutoAcceptRef.current = null;
          void acceptIncomingCallRef.current();
          return true;
        }

        pendingAutoAcceptRef.current = {
          callerId: actionData.callerId || undefined,
          conversationId: actionData.conversationId || undefined,
        };
        void checkPendingCall();
        return true;
      }
      return false;
    };

    const params = new URLSearchParams(window.location.search);
    if (params.get("callAction") === "accept") {
      consumePendingCallAction({
        action: "accept",
        callerId: params.get("callerId") || undefined,
        conversationId: params.get("conversationId") || undefined,
      });
      params.delete("callAction");
      params.delete("callerId");
      params.delete("conversationId");
      const cleanQs = params.toString();
      const nextUrl = cleanQs
        ? `${window.location.pathname}?${cleanQs}`
        : window.location.pathname;
      window.history.replaceState(window.history.state, "", nextUrl);
    } else {
      consumePendingCallAction();
    }

    const handleCallActionEvent = (event: Event) => {
      const custom = event as CustomEvent<{
        action?: string;
        callerId?: string;
        conversationId?: string;
      }>;
      consumePendingCallAction(custom.detail);
    };
    window.addEventListener("hiee-call-action", handleCallActionEvent);

    const handleSwMessage = (event: MessageEvent) => {
      const payload = event.data as {
        type?: string;
        action?: string;
        callerId?: string;
        conversationId?: string;
      } | null;
      if (payload?.type === "hiee-call-action" && payload.action === "accept") {
        consumePendingCallAction(payload);
      }
    };
    navigator.serviceWorker?.addEventListener("message", handleSwMessage);

    let cleanupPush: (() => void) | undefined;
    void registerPushNotifications(() => {
      void checkPendingCall();
    }).then((cleanup) => {
      cleanupPush = cleanup;
    });

    void checkPendingCall();
    void Promise.resolve().then(() => loadStatuses());
    acknowledgeDelivered();

    const handleOnline = () => {
      acknowledgeDelivered();
      void loadStatuses();
      void refreshThreads();
      if (selectedIdRef.current && isActivelyViewingThread(selectedIdRef.current)) {
        void loadMessages(selectedIdRef.current, true, true);
      }
      void checkPendingCall();
    };
    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        acknowledgeDelivered();
        void loadStatuses();
        void refreshThreads();
        if (selectedIdRef.current && isActivelyViewingThread(selectedIdRef.current)) {
          void loadMessages(selectedIdRef.current, true, true);
        }
        if (!consumePendingCallAction()) {
          void checkPendingCall();
        }
      }
    };
    window.addEventListener("online", handleOnline);
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      window.removeEventListener("hiee-call-action", handleCallActionEvent);
      navigator.serviceWorker?.removeEventListener("message", handleSwMessage);
      window.removeEventListener("online", handleOnline);
      document.removeEventListener("visibilitychange", handleVisibility);
      cleanupPush?.();
    };
  }, [acknowledgeDelivered, checkPendingCall, isActivelyViewingThread, loadMessages, loadStatuses, refreshThreads]);

  useEffect(() => {
    const active = webrtc.status === "outgoing" || webrtc.status === "connected";
    void Promise.resolve().then(() => setCallActive(active));
    if (webrtc.status === "idle") {
      closeOngoingCallWebNotification();
      void Promise.resolve().then(() => setCallMinimized(false));
      return;
    }

    if (
      (webrtc.status !== "outgoing" && webrtc.status !== "connected") ||
      !webrtc.peer
    ) {
      closeOngoingCallWebNotification();
      return;
    }

    const peerName = webrtc.peer.name;
    const callKind = webrtc.callType;

    const syncOngoingWebNotif = () => {
      if (document.visibilityState === "hidden") {
        showOngoingCallWebNotification({
          peerName,
          callType: callKind,
          onClick: () => setCallMinimized(false),
        });
      } else {
        closeOngoingCallWebNotification();
      }
    };

    syncOngoingWebNotif();
    document.addEventListener("visibilitychange", syncOngoingWebNotif);
    return () => {
      document.removeEventListener("visibilitychange", syncOngoingWebNotif);
      closeOngoingCallWebNotification();
    };
  }, [webrtc.status, webrtc.peer, webrtc.callType]);

  // Play outgoing caller tune or incoming call ringtone + phone notification
  useEffect(() => {
    if (webrtc.status === "outgoing") {
      if (!soundEnabled || isWithinQuietHours(notificationSettings)) return;
      return startCallerTune();
    }

    if (webrtc.status === "incoming" && webrtc.peer) {
      const pendingAccept = pendingAutoAcceptRef.current;
      if (
        pendingAccept &&
        (!pendingAccept.callerId || pendingAccept.callerId === webrtc.peer.id)
      ) {
        pendingAutoAcceptRef.current = null;
        cancelIncomingCallNotification();
        void acceptIncomingCall();
        return;
      }

      const allowCallAlerts =
        notificationSettings.callNotifications &&
        !isWithinQuietHours(notificationSettings);
      if (!allowCallAlerts) {
        cancelIncomingCallNotification();
        return;
      }

      notifyIncomingCall({
        callerName: webrtc.peer.name,
        callType: webrtc.callType,
        conversationId: webrtc.peer.conversationId,
        callerId: webrtc.peer.id,
      });
      const stopRingtone = startCallRingtone(notificationSettings.ringtone);
      return () => {
        stopRingtone?.();
        cancelIncomingCallNotification();
      };
    }

    cancelIncomingCallNotification();
  }, [
    webrtc.status,
    webrtc.peer,
    webrtc.callType,
    acceptIncomingCall,
    soundEnabled,
    notificationSettings,
  ]);

  const activeThread =
    threads.find((t) => t.id === selectedId) ??
    threads.find((t) => !archivedThreadIds.has(t.id)) ??
    null;
  const activeMessages = activeThread
    ? messagesByThread[activeThread.id] ?? []
    : [];

  const filteredThreads = threads.filter((thread) => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      thread.name.toLowerCase().includes(q) ||
      thread.handle.toLowerCase().includes(q) ||
      thread.lastMessageText.toLowerCase().includes(q);

    if (!matchesSearch) return false;
    const isArchived = archivedThreadIds.has(thread.id);
    if (activeTab === "archived") return isArchived;
    if (!q && isArchived) return false;
    if (activeTab === "unread") return thread.unreadCount > 0;
    if (activeTab === "favorites") return favoriteThreadIds.has(thread.id);
    if (activeTab === "people") return !thread.isSelf;
    return true;
  });

  const handleBlockThread = useCallback(
    async (threadId: string) => {
      const target = threads.find((t) => t.id === threadId);
      if (!target || target.isSelf) return;
      setBlockedThreadIds((prev) => {
        const next = new Set(prev);
        next.add(threadId);
        return next;
      });
      try {
        const res = await fetch("/api/chat/block", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ targetUserId: target.peerId }),
        });
        if (!res.ok) {
          throw new Error("Could not block contact.");
        }
        setChatNotice(
          `Blocked ${target.name}. They can no longer message, call, or see your DP and About.`
        );
        void refreshThreads();
        void loadStatuses();
      } catch (err) {
        setBlockedThreadIds((prev) => {
          const next = new Set(prev);
          next.delete(threadId);
          return next;
        });
        setSendError(
          err instanceof Error ? err.message : "Could not block contact."
        );
      }
    },
    [threads, refreshThreads, loadStatuses]
  );

  const handleUnblockThread = useCallback(
    async (threadId: string) => {
      const target = threads.find((t) => t.id === threadId);
      if (!target || target.isSelf) return;
      setBlockedThreadIds((prev) => {
        const next = new Set(prev);
        next.delete(threadId);
        return next;
      });
      try {
        const res = await fetch("/api/chat/block", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ targetUserId: target.peerId }),
        });
        if (!res.ok) {
          throw new Error("Could not unblock contact.");
        }
        setChatNotice(`Unblocked ${target.name}.`);
        void refreshThreads();
        void loadStatuses();
      } catch (err) {
        setBlockedThreadIds((prev) => {
          const next = new Set(prev);
          next.add(threadId);
          return next;
        });
        setSendError(
          err instanceof Error ? err.message : "Could not unblock contact."
        );
      }
    },
    [threads, refreshThreads, loadStatuses]
  );

  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    supabaseRef.current = supabase;

    const inboxChannel = supabase.channel(`user:${user.id}`, {
      config: { broadcast: { self: false } },
    });

    const presenceChannel = supabase.channel("hi:presence", {
      config: { presence: { key: user.id } },
    });
    presenceChannelRef.current = presenceChannel;

    inboxChannel.on(
      "broadcast",
      { event: "chat:typing" },
      ({ payload: rawPayload }) => {
        const payload = rawPayload as {
          conversationId: string;
          isTyping: boolean;
        };
        if (!payload?.conversationId) return;

        const existingTimer = typingExpiryTimersRef.current.get(
          payload.conversationId
        );
        if (existingTimer) {
          clearTimeout(existingTimer);
          typingExpiryTimersRef.current.delete(payload.conversationId);
        }

        setTypingByThread((prev) => ({
          ...prev,
          [payload.conversationId]: payload.isTyping,
        }));

        if (payload.isTyping) {
          const timer = setTimeout(() => {
            setTypingByThread((prev) => ({
              ...prev,
              [payload.conversationId]: false,
            }));
            typingExpiryTimersRef.current.delete(payload.conversationId);
          }, 3500);
          typingExpiryTimersRef.current.set(payload.conversationId, timer);
        }
      }
    );

    inboxChannel.on(
      "broadcast",
      { event: "chat:message-created" },
      ({ payload: rawPayload }) => {
        const { conversationId, message } = rawPayload as {
          conversationId: string;
          message: SerializedMessage;
        };
        if (!conversationId || !message) return;

        if (message.sender === "them") {
          const timer = typingExpiryTimersRef.current.get(conversationId);
          if (timer) {
            clearTimeout(timer);
            typingExpiryTimersRef.current.delete(conversationId);
          }
          setTypingByThread((prev) => ({
            ...prev,
            [conversationId]: false,
          }));
        }

        setMessagesByThread((prev) => {
          const existing = prev[conversationId] ?? [];
          if (existing.some((m) => m.id === message.id)) {
            return prev;
          }
          return {
            ...prev,
            [conversationId]: [...existing, message],
          };
        });

        const isViewing = isActivelyViewingThread(conversationId);
        if (message.sender === "them") {
          if (isViewing) {
            void loadMessages(conversationId, true, true);
          } else {
            acknowledgeDelivered(conversationId);
          }
        }

        if (
          message.sender === "them" &&
          !notifiedMsgIdsRef.current.has(message.id)
        ) {
          notifiedMsgIdsRef.current.add(message.id);
          const notif = notificationSettingsRef.current;
          const quietNow = isWithinQuietHours(notif);
          if (
            !mutedThreadIdsRef.current.has(conversationId) &&
            !quietNow &&
            notif.messageNotifications
          ) {
            if (soundEnabledRef.current) {
              playMessageNotificationSound(notif.notificationSound);
            }
            if (document.visibilityState !== "visible" || !isViewing) {
              notifyIncomingMessage({
                title: message.senderName,
                body: message.text,
                conversationId,
                showPreview: notif.showMessagePreview,
              });
            }
          }
        }

        if (
          message.sender === "them" &&
          archivedThreadIdsRef.current.has(conversationId) &&
          !chatSettingsRef.current.keepChatsArchived
        ) {
          const nextArchived = new Set(archivedThreadIdsRef.current);
          if (nextArchived.delete(conversationId)) {
            archivedThreadIdsRef.current = nextArchived;
            setArchivedThreadIds(nextArchived);
            void fetch("/api/auth/chats", {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                archivedThreadIds: Array.from(nextArchived),
              }),
            }).catch(() => { });
          }
        }

        setThreads((prev) => {
          const exists = prev.some((t) => t.id === conversationId);
          if (!exists) {
            void refreshThreads();
            return prev;
          }
          return prev.map((t) =>
            t.id === conversationId
              ? {
                ...t,
                lastMessageText: message.text,
                lastMessageSenderIsMe: message.sender === "me",
                lastMessageDelivered: Boolean(message.delivered || message.read),
                lastMessageRead: message.read,
                lastMessageTime: message.time,
                lastMessageCreatedAt: message.createdAt,
                updatedAt: message.createdAt,
                unreadCount:
                  message.sender === "them" && !isViewing
                    ? t.unreadCount + 1
                    : t.unreadCount,
              }
              : t
          );
        });
      }
    );

    inboxChannel.on(
      "broadcast",
      { event: "chat:message-updated" },
      ({ payload: rawPayload }) => {
        const payload = rawPayload as {
          conversationId: string;
          message: SerializedMessage;
          preview?: {
            lastMessageText: string;
            lastMessageSenderIsMe: boolean;
            lastMessageDelivered?: boolean;
            lastMessageRead: boolean;
            lastMessageTime: string;
          };
        };
        if (!payload?.conversationId || !payload?.message) return;

        setMessagesByThread((prev) => ({
          ...prev,
          [payload.conversationId]: (prev[payload.conversationId] ?? []).map(
            (m) => (m.id === payload.message.id ? payload.message : m)
          ),
        }));
        if (payload.preview) {
          const nextPreview = payload.preview;
          setThreads((prev) =>
            prev.map((t) =>
              t.id === payload.conversationId
                ? {
                  ...t,
                  lastMessageText: nextPreview.lastMessageText,
                  lastMessageSenderIsMe: nextPreview.lastMessageSenderIsMe,
                  lastMessageDelivered:
                    typeof nextPreview.lastMessageDelivered === "boolean"
                      ? nextPreview.lastMessageDelivered
                      : t.lastMessageDelivered,
                  lastMessageRead: nextPreview.lastMessageRead,
                  lastMessageTime:
                    nextPreview.lastMessageTime || t.lastMessageTime,
                }
                : t
            )
          );
        }
      }
    );

    inboxChannel.on(
      "broadcast",
      { event: "chat:message-deleted-me" },
      ({ payload: rawPayload }) => {
        const payload = rawPayload as {
          conversationId: string;
          messageId: string;
          preview?: {
            lastMessageText: string;
            lastMessageSenderIsMe: boolean;
            lastMessageDelivered?: boolean;
            lastMessageRead: boolean;
            lastMessageTime: string;
          };
        };
        if (!payload?.conversationId || !payload?.messageId) return;

        setMessagesByThread((prev) => ({
          ...prev,
          [payload.conversationId]: (prev[payload.conversationId] ?? []).filter(
            (m) => m.id !== payload.messageId
          ),
        }));
        if (payload.preview) {
          const nextPreview = payload.preview;
          setThreads((prev) =>
            prev.map((t) =>
              t.id === payload.conversationId
                ? {
                  ...t,
                  lastMessageText: nextPreview.lastMessageText,
                  lastMessageSenderIsMe: nextPreview.lastMessageSenderIsMe,
                  lastMessageDelivered:
                    typeof nextPreview.lastMessageDelivered === "boolean"
                      ? nextPreview.lastMessageDelivered
                      : t.lastMessageDelivered,
                  lastMessageRead: nextPreview.lastMessageRead,
                  lastMessageTime:
                    nextPreview.lastMessageTime || t.lastMessageTime,
                }
                : t
            )
          );
        }
      }
    );

    inboxChannel.on(
      "broadcast",
      { event: "chat:thread-deleted" },
      ({ payload: rawPayload }) => {
        const payload = rawPayload as {
          conversationId: string;
          isSelfChat?: boolean;
          mode?: "clear" | "delete";
        };
        if (!payload?.conversationId) return;

        setMessagesByThread((prev) => ({
          ...prev,
          [payload.conversationId]: [],
        }));

        if (payload.isSelfChat || payload.mode === "clear") {
          setThreads((prev) =>
            prev.map((t) =>
              t.id === payload.conversationId
                ? {
                  ...t,
                  lastMessageText: "No messages yet",
                  lastMessageSenderIsMe: false,
                  lastMessageRead: false,
                  unreadCount: 0,
                  pinnedMessageId: null,
                  pinnedText: null,
                }
                : t
            )
          );
          return;
        }

        setThreads((prev) => {
          const next = prev.filter((t) => t.id !== payload.conversationId);
          if (selectedIdRef.current === payload.conversationId) {
            setSelectedId(next[0]?.id ?? null);
            setMobileShowChat(false);
          }
          return next;
        });
      }
    );

    inboxChannel.on(
      "broadcast",
      { event: "chat:messages-delivered" },
      ({ payload: rawPayload }) => {
        const payload = rawPayload as {
          conversationId: string;
          deliveredUpTo?: string;
        };
        if (!payload?.conversationId) return;
        const deliveredUpTo = payload.deliveredUpTo;

        setMessagesByThread((prev) => ({
          ...prev,
          [payload.conversationId]: (prev[payload.conversationId] ?? []).map(
            (m) =>
              m.sender === "me" &&
              !m.id.startsWith("temp_") &&
              (!deliveredUpTo || m.createdAt <= deliveredUpTo)
                ? { ...m, delivered: true }
                : m
          ),
        }));
        setThreads((prev) =>
          prev.map((t) =>
            t.id === payload.conversationId &&
            (!deliveredUpTo ||
              !t.lastMessageCreatedAt ||
              t.lastMessageCreatedAt <= deliveredUpTo)
              ? { ...t, lastMessageDelivered: true }
              : t
          )
        );
      }
    );

    inboxChannel.on(
      "broadcast",
      { event: "chat:messages-read" },
      ({ payload: rawPayload }) => {
        const payload = rawPayload as {
          conversationId: string;
          readUpTo?: string;
        };
        if (!payload?.conversationId) return;
        const readUpTo = payload.readUpTo;

        setMessagesByThread((prev) => ({
          ...prev,
          [payload.conversationId]: (prev[payload.conversationId] ?? []).map(
            (m) =>
              m.sender === "me" &&
              !m.id.startsWith("temp_") &&
              (!readUpTo || m.createdAt <= readUpTo)
                ? { ...m, delivered: true, read: true }
                : m
          ),
        }));
        setThreads((prev) =>
          prev.map((t) =>
            t.id === payload.conversationId &&
            (!readUpTo ||
              !t.lastMessageCreatedAt ||
              t.lastMessageCreatedAt <= readUpTo)
              ? { ...t, lastMessageDelivered: true, lastMessageRead: true }
              : t
          )
        );
      }
    );

    inboxChannel.on(
      "broadcast",
      { event: "chat:status-updated" },
      ({ payload: rawPayload }) => {
        const payload = rawPayload as {
          userId?: string;
          status?: PostedStatusItem;
          deletedId?: string;
        } | null;
        if (payload?.userId && payload.status) {
          const senderId = payload.userId;
          const incoming = payload.status;
          setPeerStatuses((prev) => {
            const current = prev[senderId] ?? [];
            const filtered = current.filter((s) => s.id !== incoming.id);
            return {
              ...prev,
              [senderId]: [incoming, ...filtered],
            };
          });
        } else if (payload?.userId && payload.deletedId) {
          const senderId = payload.userId;
          const deletedId = payload.deletedId;
          setPeerStatuses((prev) => ({
            ...prev,
            [senderId]: (prev[senderId] ?? []).filter(
              (s) => s.id !== deletedId
            ),
          }));
        }
        void loadStatuses();
      }
    );

    inboxChannel.on(
      "broadcast",
      { event: "chat:block-updated" },
      () => {
        void refreshThreads();
        void loadStatuses();
      }
    );

    inboxChannel.on(
      "broadcast",
      { event: "chat:pin-updated" },
      ({ payload: rawPayload }) => {
        const payload = rawPayload as {
          conversationId: string;
          pinnedMessageId: string | null;
          pinnedText: string | null;
        };
        if (!payload?.conversationId) return;

        setThreads((prev) =>
          prev.map((t) =>
            t.id === payload.conversationId
              ? {
                ...t,
                pinnedMessageId: payload.pinnedMessageId,
                pinnedText: payload.pinnedText,
              }
              : t
          )
        );
      }
    );

    inboxChannel.on(
      "broadcast",
      { event: "user:avatar-updated" },
      ({ payload: rawPayload }) => {
        const payload = rawPayload as {
          userId: string;
          avatarUrl: string | null;
        };
        if (!payload?.userId) return;

        if (payload.userId === user.id) {
          setUser((prev) => ({ ...prev, avatarUrl: payload.avatarUrl }));
        }
        setThreads((prev) =>
          prev.map((t) =>
            !t.isSelf && t.peerId === payload.userId
              ? { ...t, avatarUrl: payload.avatarUrl }
              : t
          )
        );
        setDirectoryUsers((prev) =>
          prev.map((u) =>
            u.id === payload.userId ? { ...u, avatarUrl: payload.avatarUrl } : u
          )
        );
      }
    );

    for (const rtcEvent of [
      "webrtc:offer",
      "webrtc:ringing",
      "webrtc:answer",
      "webrtc:ice-candidate",
      "webrtc:reject",
      "webrtc:unavailable",
      "webrtc:hangup",
    ] as const) {
      inboxChannel.on("broadcast", { event: rtcEvent }, ({ payload }) => {
        void webrtcSignalRef.current(rtcEvent, payload);
      });
    }

    inboxChannel.subscribe((status) => {
      const subscribed = status === "SUBSCRIBED";
      setSocketConnected(subscribed);
      if (subscribed) {
        acknowledgeDelivered();
        void refreshThreads();
        if (selectedIdRef.current && isActivelyViewingThread(selectedIdRef.current)) {
          void loadMessages(selectedIdRef.current, true, true);
        }
      }
    });

    presenceChannel.on("presence", { event: "sync" }, () => {
      const state = presenceChannel.presenceState();
      const prevOnline = onlineUserIdsRef.current;
      const nextOnline = new Set<string>(Object.keys(state));
      nextOnline.add(user.id);
      onlineUserIdsRef.current = nextOnline;
      setOnlineUserIds(nextOnline);

      const newlyOfflinePeers: string[] = [];
      for (const id of prevOnline) {
        if (id !== user.id && !nextOnline.has(id)) {
          newlyOfflinePeers.push(id);
        }
      }
      if (newlyOfflinePeers.length > 0) {
        const nowIso = new Date().toISOString();
        setLastSeenByPeerId((prev) => {
          const next = { ...prev };
          for (const pid of newlyOfflinePeers) {
            next[pid] = nowIso;
          }
          return next;
        });
      }

      setThreads((currentThreads) => {
        const offlineThreadIds = currentThreads
          .filter((t) => !t.isSelf && !nextOnline.has(t.peerId))
          .map((t) => t.id);
        if (offlineThreadIds.length > 0) {
          setTypingByThread((prev) => {
            const updated = { ...prev };
            for (const tid of offlineThreadIds) {
              updated[tid] = false;
            }
            return updated;
          });
        }
        return currentThreads;
      });
    });

    presenceChannel.subscribe((status) => {
      if (status === "SUBSCRIBED" && showOnlineStatusRef.current) {
        void presenceChannel.track({
          userId: user.id,
          onlineAt: new Date().toISOString(),
        });
      }
    });

    const expiryTimers = typingExpiryTimersRef.current;
    return () => {
      for (const timer of expiryTimers.values()) {
        clearTimeout(timer);
      }
      expiryTimers.clear();
      presenceChannelRef.current = null;
      void supabase.removeChannel(inboxChannel);
      void supabase.removeChannel(presenceChannel);
      supabaseRef.current = null;
    };
  }, [acknowledgeDelivered, isActivelyViewingThread, loadMessages, loadStatuses, refreshThreads, user.id]);

  // Persist user's lastSeenAt timestamp while active and when leaving/hiding the app
  useEffect(() => {
    const pingLastSeen = (useBeacon = false) => {
      if (typeof navigator !== "undefined" && navigator.onLine === false) return;
      if (useBeacon && typeof navigator !== "undefined" && navigator.sendBeacon) {
        navigator.sendBeacon("/api/chat/last-seen");
        return;
      }
      void fetch("/api/chat/last-seen", {
        method: "POST",
        keepalive: true,
      }).catch(() => {});
    };

    pingLastSeen(false);
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        pingLastSeen(false);
      }
    }, 60_000);

    const handleVisibility = () => {
      pingLastSeen(document.visibilityState === "hidden");
    };
    const handlePageHide = () => {
      pingLastSeen(true);
    };

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("pagehide", handlePageHide);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("pagehide", handlePageHide);
    };
  }, []);

  // Mark unread messages as read only when the user is actually viewing that chat in the foreground
  useEffect(() => {
    const syncActiveViewReceipts = () => {
      const currentId = selectedIdRef.current;
      if (!currentId || !isActivelyViewingThread(currentId)) return;
      const currentThread = threads.find((t) => t.id === currentId);
      if (currentThread && currentThread.unreadCount > 0) {
        void loadMessages(currentId, true, true);
      }
    };

    syncActiveViewReceipts();
    document.addEventListener("visibilitychange", syncActiveViewReceipts);
    return () => {
      document.removeEventListener("visibilitychange", syncActiveViewReceipts);
    };
  }, [isActivelyViewingThread, loadMessages, mobileShowChat, navSection, selectedId, threads]);

  const hasPendingReceiptSync =
    threads.some((t) => !t.isSelf && t.lastMessageSenderIsMe && !t.lastMessageRead) ||
    activeMessages.some((m) => m.sender === "me" && !m.id.startsWith("temp_") && !m.read);

  useEffect(() => {
    if (!hasPendingReceiptSync) return;
    const timer = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      void refreshThreads();
      if (selectedId && isActivelyViewingThread(selectedId)) {
        void loadMessages(selectedId, true, true);
      }
    }, 5000);
    return () => clearInterval(timer);
  }, [hasPendingReceiptSync, isActivelyViewingThread, loadMessages, refreshThreads, selectedId]);

  useEffect(() => {
    if (socketConnected) return;
    const timer = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      void refreshThreads();
      if (selectedId && isActivelyViewingThread(selectedId)) {
        void loadMessages(selectedId, true, true);
      }
    }, 3500);
    return () => clearInterval(timer);
  }, [isActivelyViewingThread, loadMessages, refreshThreads, selectedId, socketConnected]);

  const hasNewChatSearch = hasSpecificUserSearch(newChatQuery);
  const effectiveDirectoryUsers = hasNewChatSearch ? directoryUsers : [];
  const effectiveLoadingUsers = hasNewChatSearch && loadingUsers;

  useEffect(() => {
    const trimmed = newChatQuery.trim();
    if (!newChatOpen || !hasSpecificUserSearch(trimmed)) return;

    let active = true;
    const controller = new AbortController();

    const timer = setTimeout(async () => {
      setLoadingUsers(true);
      try {
        const res = await fetch(
          `/api/chat/users?q=${encodeURIComponent(trimmed)}`,
          { signal: controller.signal }
        );
        if (!res.ok || !active) return;
        const data = (await res.json()) as { users: ChatDirectoryUser[] };
        if (active) setDirectoryUsers(data.users);
      } catch {
        // Ignore aborted fetches.
      } finally {
        if (active) setLoadingUsers(false);
      }
    }, 160);

    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [newChatOpen, newChatQuery]);

  const emitTyping = useCallback(
    (isTyping: boolean, targetThread = activeThread) => {
      if (!targetThread || targetThread.isSelf || !supabaseRef.current) {
        return;
      }
      if (isTyping) {
        const now = getCurrentTimestampMs();
        if (now - lastTypingEmitRef.current < 900) {
          return;
        }
        lastTypingEmitRef.current = now;
      } else {
        if (lastTypingEmitRef.current === 0) {
          return;
        }
        lastTypingEmitRef.current = 0;
      }
      void sendUserBroadcast(
        supabaseRef.current,
        targetThread.peerId,
        "chat:typing",
        {
          conversationId: targetThread.id,
          fromUserId: user.id,
          isTyping,
        }
      );
    },
    [activeThread, user.id]
  );

  function focusMessageInput() {
    const el = messageInputRef.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    requestAnimationFrame(() => {
      messageInputRef.current?.focus({ preventScroll: true });
    });
  }

  function triggerReplyToMessage(msg: SerializedMessage) {
    setEditingMessage(null);
    setReplyTo(msg);
    setActionMsgId(null);
    setReactingMsgId(null);
    focusMessageInput();
  }

  useEffect(() => {
    const el = messageInputRef.current;
    if (!el) return;
    el.style.height = "auto";
    const nextHeight = Math.min(Math.max(el.scrollHeight, 36), 144);
    el.style.height = `${nextHeight}px`;
  }, [draft, editingMessage, activeThread?.id]);

  function handleDraftChange(value: string) {
    setDraft(value);
    const threadSnapshot = activeThread;
    emitTyping(value.trim().length > 0, threadSnapshot);
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }
    if (value.trim().length > 0) {
      typingTimeoutRef.current = setTimeout(() => {
        emitTyping(false, threadSnapshot);
      }, 2200);
    }
  }

  const discardVoiceRecording = useCallback(() => {
    voiceSendOnStopRef.current = false;
    if (voiceTimerRef.current) {
      clearInterval(voiceTimerRef.current);
      voiceTimerRef.current = null;
    }
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      try {
        mediaRecorderRef.current.onstop = null;
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore stop errors on cleanup.
      }
    }
    mediaRecorderRef.current = null;
    if (voiceStreamRef.current) {
      for (const track of voiceStreamRef.current.getTracks()) {
        track.stop();
      }
      voiceStreamRef.current = null;
    }
    voiceChunksRef.current = [];
    voiceDurationRef.current = 0;
    setVoiceBlob(null);
    setVoicePreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setVoiceSeconds(0);
    setVoiceStatus("idle");
  }, []);

  useEffect(() => {
    return () => {
      discardVoiceRecording();
    };
  }, [discardVoiceRecording]);

  function selectThread(threadId: string) {
    if (activeThread && activeThread.id !== threadId) {
      emitTyping(false, activeThread);
    }
    selectedIdRef.current = threadId;
    mobileShowChatRef.current = true;
    navSectionRef.current = "chats";
    setSelectedId(threadId);
    setMobileShowChat(true);
    setMobileProfileTarget(null);
    setDesktopProfileMode("contact");
    setShowBookmarkedOnly(false);
    setReplyTo(null);
    setEditingMessage(null);
    setDeleteTargetMsg(null);
    setReactingMsgId(null);
    setActionMsgId(null);
    setSendError(null);
    discardVoiceRecording();
    void loadMessages(threadId, Boolean(messagesByThread[threadId]), true);
  }

  interface AttachmentSendMeta {
    attachmentLabel?: string | null;
    attachmentType?: string | null;
    attachmentUrl?: string | null;
    attachmentDuration?: number | null;
    attachmentSize?: number | null;
  }

  async function sendPayload(text: string, attachment?: AttachmentSendMeta) {
    const targetThread = activeThread;
    if (!targetThread) return;
    const trimmed = text.trim();
    const hasAttachment = Boolean(
      attachment?.attachmentUrl || attachment?.attachmentLabel
    );
    if (!trimmed && !hasAttachment) return;

    setSendError(null);
    emitTyping(false, targetThread);

    const fallbackText =
      attachment?.attachmentType === "audio"
        ? "🎤 Voice message"
        : attachment?.attachmentType === "image"
          ? "📷 Photo"
          : attachment?.attachmentType === "video"
            ? "🎥 Video"
            : "📎 Shared an attachment";

    const optimisticId = createTempMessageId();
    const nowDate = new Date();
    const optimisticTime = nowDate.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
    });
    const optimisticIso = nowDate.toISOString();
    const optimisticText = trimmed || fallbackText;
    const optimisticMsg: SerializedMessage = {
      id: optimisticId,
      sender: "me",
      senderId: user.id,
      senderName: "You",
      text: optimisticText,
      time: optimisticTime,
      createdAt: optimisticIso,
      delivered: targetThread.isSelf,
      read: targetThread.isSelf,
      reactions: [],
      attachmentLabel: attachment?.attachmentLabel ?? null,
      attachmentType: attachment?.attachmentType ?? null,
      attachmentUrl: attachment?.attachmentUrl ?? null,
      attachmentDuration: attachment?.attachmentDuration ?? null,
      attachmentSize: attachment?.attachmentSize ?? null,
      ...(replyTo
        ? {
          replyTo: {
            id: replyTo.id,
            senderName: replyTo.senderName,
            text: replyTo.text,
          },
        }
        : {}),
    };

    const replyTargetId = replyTo?.id;
    setMessagesByThread((prev) => ({
      ...prev,
      [targetThread.id]: [...(prev[targetThread.id] ?? []), optimisticMsg],
    }));
    setThreads((prev) =>
      prev.map((t) =>
        t.id === targetThread.id
          ? {
            ...t,
            lastMessageText: optimisticText,
            lastMessageSenderIsMe: true,
            lastMessageDelivered: targetThread.isSelf,
            lastMessageRead: targetThread.isSelf,
            lastMessageTime: optimisticTime,
            lastMessageCreatedAt: optimisticIso,
            updatedAt: optimisticIso,
          }
          : t
      )
    );
    setDraft("");
    setReplyTo(null);
    setEmojiMenuOpen(false);

    try {
      const response = await fetch(
        `/api/chat/threads/${targetThread.id}/messages`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: trimmed,
            replyToId: replyTargetId,
            attachmentLabel: attachment?.attachmentLabel ?? undefined,
            attachmentType: attachment?.attachmentType ?? undefined,
            attachmentUrl: attachment?.attachmentUrl ?? undefined,
            attachmentDuration: attachment?.attachmentDuration ?? undefined,
            attachmentSize: attachment?.attachmentSize ?? undefined,
          }),
        }
      );

      const data = (await response.json().catch(() => ({}))) as {
        message?: SerializedMessage;
        error?: string;
      };

      if (!response.ok || !data.message) {
        throw new Error(data.error || "Failed to send message.");
      }

      const saved = data.message;
      setMessagesByThread((prev) => {
        const list = prev[targetThread.id] ?? [];
        const hasRealAlready = list.some((m) => m.id === saved.id);
        return {
          ...prev,
          [targetThread.id]: hasRealAlready
            ? list.filter((m) => m.id !== optimisticId)
            : list.map((m) => (m.id === optimisticId ? saved : m)),
        };
      });
      setThreads((prev) =>
        prev.map((t) =>
          t.id === targetThread.id
            ? {
              ...t,
              lastMessageText: saved.text,
              lastMessageSenderIsMe: true,
              lastMessageDelivered: Boolean(saved.delivered || saved.read),
              lastMessageRead: saved.read,
              lastMessageTime: saved.time,
              lastMessageCreatedAt: saved.createdAt,
              updatedAt: saved.createdAt,
            }
            : t
        )
      );
    } catch (err) {
      setMessagesByThread((prev) => ({
        ...prev,
        [targetThread.id]: (prev[targetThread.id] ?? []).filter(
          (m) => m.id !== optimisticId
        ),
      }));
      if (trimmed) setDraft(trimmed);
      setSendError(
        err instanceof Error ? err.message : "Could not send message."
      );
    }
  }

  async function uploadAndSendFile(
    file: File,
    caption: string,
    kindOverride?: "audio" | "image" | "video" | "file",
    durationSeconds?: number
  ) {
    if (!activeThread || sending) return;
    setSending(true);
    setSendError(null);

    try {
      const uploadRes = await fetch("/api/chat/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileName: file.name,
          mimeType: file.type,
          fileSize: file.size,
          kind: kindOverride,
          duration: durationSeconds,
        }),
      });

      const uploaded = (await uploadRes.json().catch(() => ({}))) as {
        path?: string;
        token?: string;
        url?: string;
        type?: string;
        label?: string;
        duration?: number | null;
        size?: number | null;
        mimeType?: string;
        error?: string;
      };

      if (
        !uploadRes.ok ||
        !uploaded.url ||
        !uploaded.type ||
        !uploaded.path ||
        !uploaded.token
      ) {
        throw new Error(uploaded.error || "Failed to initialize media upload.");
      }

      const supabase = supabaseRef.current ?? createSupabaseBrowserClient();
      const { error: storageErr } = await supabase.storage
        .from("chat-media")
        .uploadToSignedUrl(uploaded.path, uploaded.token, file, {
          contentType:
            uploaded.mimeType ||
            file.type.split(";")[0].trim() ||
            "application/octet-stream",
        });

      if (storageErr) {
        throw new Error(storageErr.message || "Failed to upload media file.");
      }

      setSending(false);
      await sendPayload(caption, {
        attachmentUrl: uploaded.url,
        attachmentType: uploaded.type,
        attachmentLabel: uploaded.label ?? file.name,
        attachmentDuration: uploaded.duration ?? durationSeconds ?? null,
        attachmentSize: uploaded.size ?? file.size,
      });
    } catch (err) {
      setSendError(
        err instanceof Error ? err.message : "Could not upload media."
      );
      setSending(false);
    }
  }

  async function startVoiceRecording() {
    if (!activeThread || voiceStatus === "recording" || sending) return;
    setSendError(null);
    setEmojiMenuOpen(false);

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setSendError("Voice recording is not supported in this browser.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      voiceStreamRef.current = stream;

      const preferredTypes = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/mp4",
        "audio/ogg",
      ];
      const mimeType =
        preferredTypes.find((type) => MediaRecorder.isTypeSupported(type)) ?? "";
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      mediaRecorderRef.current = recorder;
      voiceChunksRef.current = [];
      voiceDurationRef.current = 0;
      voiceSendOnStopRef.current = false;
      setVoiceSeconds(0);

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          voiceChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        if (voiceTimerRef.current) {
          clearInterval(voiceTimerRef.current);
          voiceTimerRef.current = null;
        }
        if (voiceStreamRef.current) {
          for (const track of voiceStreamRef.current.getTracks()) {
            track.stop();
          }
          voiceStreamRef.current = null;
        }

        const recordedType = recorder.mimeType || mimeType || "audio/webm";
        const blob = new Blob(voiceChunksRef.current, { type: recordedType });
        const recordedSecs = Math.max(1, voiceDurationRef.current);

        if (voiceSendOnStopRef.current) {
          voiceSendOnStopRef.current = false;
          const ext = recordedType.includes("mp4")
            ? "m4a"
            : recordedType.includes("ogg")
              ? "ogg"
              : "webm";
          const voiceFile = new File([blob], `voice-${Date.now()}.${ext}`, {
            type: recordedType,
          });
          setVoiceStatus("idle");
          setVoiceSeconds(0);
          setVoiceBlob(null);
          void uploadAndSendFile(voiceFile, "", "audio", recordedSecs);
          return;
        }

        const preview = URL.createObjectURL(blob);
        setVoiceBlob(blob);
        setVoicePreviewUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return preview;
        });
        setVoiceStatus("preview");
      };

      recorder.start(200);
      setVoiceStatus("recording");

      voiceTimerRef.current = setInterval(() => {
        voiceDurationRef.current += 1;
        setVoiceSeconds(voiceDurationRef.current);
      }, 1000);
    } catch (err) {
      discardVoiceRecording();
      setSendError(
        err instanceof Error
          ? err.message
          : "Microphone access was denied. Please allow microphone permission."
      );
    }
  }

  function stopVoiceRecording(sendImmediately: boolean) {
    voiceSendOnStopRef.current = sendImmediately;
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      mediaRecorderRef.current.stop();
    } else if (sendImmediately && voiceBlob) {
      const recordedType = voiceBlob.type || "audio/webm";
      const ext = recordedType.includes("mp4")
        ? "m4a"
        : recordedType.includes("ogg")
          ? "ogg"
          : "webm";
      const voiceFile = new File([voiceBlob], createVoiceFileName(ext), {
        type: recordedType,
      });
      const duration = Math.max(1, voiceDurationRef.current || voiceSeconds);
      discardVoiceRecording();
      void uploadAndSendFile(voiceFile, "", "audio", duration);
    }
  }

  function startEditMessage(msg: SerializedMessage) {
    if (
      msg.sender !== "me" ||
      msg.deletedForEveryone ||
      msg.attachmentUrl ||
      msg.attachmentLabel
    ) {
      return;
    }
    setActionMsgId(null);
    setReplyTo(null);
    setEditingMessage(msg);
    setDraft(msg.text);
    const el = messageInputRef.current;
    if (el) {
      el.focus({ preventScroll: true });
      requestAnimationFrame(() => {
        const input = messageInputRef.current;
        if (!input) return;
        input.focus({ preventScroll: true });
        const len = msg.text.length;
        try {
          input.setSelectionRange(len, len);
        } catch {
          // Ignore selection errors.
        }
      });
    }
  }

  function cancelEditMessage() {
    setEditingMessage(null);
    setDraft("");
    emitTyping(false);
  }

  async function handleSaveEditMessage() {
    if (!activeThread || !editingMessage || sending) return;
    const trimmed = draft.trim();
    if (!trimmed) {
      setSendError("Edited message cannot be empty.");
      return;
    }

    if (trimmed === editingMessage.text) {
      cancelEditMessage();
      return;
    }

    const targetId = editingMessage.id;
    setSending(true);
    setSendError(null);
    emitTyping(false);

    try {
      const response = await fetch(`/api/chat/messages/${targetId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: trimmed }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        message?: SerializedMessage;
        preview?: {
          lastMessageText: string;
          lastMessageSenderIsMe: boolean;
          lastMessageDelivered?: boolean;
          lastMessageRead: boolean;
          lastMessageTime: string;
        };
        error?: string;
      };

      if (!response.ok || !data.message) {
        throw new Error(data.error || "Could not edit message.");
      }

      const saved = data.message;
      setMessagesByThread((prev) => ({
        ...prev,
        [activeThread.id]: (prev[activeThread.id] ?? []).map((m) =>
          m.id === targetId ? saved : m
        ),
      }));
      if (data.preview) {
        const nextPreview = data.preview;
        setThreads((prev) =>
          prev.map((t) =>
            t.id === activeThread.id
              ? {
                ...t,
                lastMessageText: nextPreview.lastMessageText,
                lastMessageSenderIsMe: nextPreview.lastMessageSenderIsMe,
                lastMessageDelivered:
                  typeof nextPreview.lastMessageDelivered === "boolean"
                    ? nextPreview.lastMessageDelivered
                    : t.lastMessageDelivered,
                lastMessageRead: nextPreview.lastMessageRead,
                lastMessageTime:
                  nextPreview.lastMessageTime || t.lastMessageTime,
              }
              : t
          )
        );
      }
      setEditingMessage(null);
      setDraft("");
    } catch (err) {
      setSendError(
        err instanceof Error ? err.message : "Could not edit message."
      );
    } finally {
      setSending(false);
    }
  }

  async function deleteMessageByTarget(
    target: SerializedMessage,
    scope: "me" | "everyone"
  ) {
    if (!activeThread || deletingMsg) return;
    if (target.id.startsWith("temp_")) {
      setDeleteTargetMsg(null);
      setMessageMenu(null);
      return;
    }

    setDeletingMsg(true);
    setSendError(null);

    try {
      const response = await fetch(
        `/api/chat/messages/${target.id}?scope=${scope}`,
        { method: "DELETE" }
      );
      const data = (await response.json().catch(() => ({}))) as {
        scope?: "me" | "everyone";
        message?: SerializedMessage;
        preview?: {
          lastMessageText: string;
          lastMessageSenderIsMe: boolean;
          lastMessageDelivered?: boolean;
          lastMessageRead: boolean;
          lastMessageTime: string;
        };
        error?: string;
      };

      if (!response.ok) {
        throw new Error(data.error || "Could not delete message.");
      }

      if (scope === "me") {
        setMessagesByThread((prev) => ({
          ...prev,
          [activeThread.id]: (prev[activeThread.id] ?? []).filter(
            (m) => m.id !== target.id
          ),
        }));
      } else if (data.message) {
        const updated = data.message;
        setMessagesByThread((prev) => ({
          ...prev,
          [activeThread.id]: (prev[activeThread.id] ?? []).map((m) =>
            m.id === target.id ? updated : m
          ),
        }));
      }

      if (data.preview) {
        const nextPreview = data.preview;
        setThreads((prev) =>
          prev.map((t) =>
            t.id === activeThread.id
              ? {
                ...t,
                lastMessageText: nextPreview.lastMessageText,
                lastMessageSenderIsMe: nextPreview.lastMessageSenderIsMe,
                lastMessageDelivered:
                  typeof nextPreview.lastMessageDelivered === "boolean"
                    ? nextPreview.lastMessageDelivered
                    : t.lastMessageDelivered,
                lastMessageRead: nextPreview.lastMessageRead,
                lastMessageTime:
                  nextPreview.lastMessageTime || t.lastMessageTime,
              }
              : t
          )
        );
      }

      if (editingMessage?.id === target.id) {
        setEditingMessage(null);
        setDraft("");
      }
      if (replyTo?.id === target.id) {
        setReplyTo(null);
      }
      setDeleteTargetMsg(null);
      setMessageMenu(null);
      setActionMsgId(null);
    } catch (err) {
      setSendError(
        err instanceof Error ? err.message : "Could not delete message."
      );
    } finally {
      setDeletingMsg(false);
    }
  }

  async function handleDeleteMessage(scope: "me" | "everyone") {
    if (!deleteTargetMsg) return;
    await deleteMessageByTarget(deleteTargetMsg, scope);
  }

  function clearMsgLongPressTimer() {
    if (msgLongPressTimerRef.current !== null) {
      window.clearTimeout(msgLongPressTimerRef.current);
      msgLongPressTimerRef.current = null;
    }
    msgTouchOriginRef.current = null;
  }

  function startMessageLongPress(
    msg: SerializedMessage,
    event: React.TouchEvent<HTMLDivElement>
  ) {
    clearMsgLongPressTimer();
    msgLongPressFiredRef.current = false;
    if (msg.id.startsWith("temp_") || event.touches.length !== 1) return;
    const touch = event.touches[0];
    msgTouchOriginRef.current = { x: touch.clientX, y: touch.clientY };
    msgLongPressTimerRef.current = window.setTimeout(() => {
      msgLongPressTimerRef.current = null;
      msgLongPressFiredRef.current = true;
      msgSwipeRef.current = null;
      setSwipeReply(null);
      setActionMsgId(null);
      setReactingMsgId(null);
      if (typeof window !== "undefined") {
        window.getSelection?.()?.removeAllRanges();
      }
      if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
        try {
          navigator.vibrate(25);
        } catch {
          // Ignore vibration errors.
        }
      }
      setMessageMenu(null);
      setActionMsgId(msg.id);
    }, 450);
  }

  function handleMessageTouchMoveForLongPress(
    event: React.TouchEvent<HTMLDivElement>
  ) {
    const origin = msgTouchOriginRef.current;
    const touch = event.touches[0];
    if (!origin || !touch) return;
    if (
      Math.abs(touch.clientX - origin.x) > 8 ||
      Math.abs(touch.clientY - origin.y) > 8
    ) {
      clearMsgLongPressTimer();
    }
  }

  function openMessageContextMenu(
    msg: SerializedMessage,
    event: React.MouseEvent<HTMLDivElement>
  ) {
    if (msg.id.startsWith("temp_")) return;
    event.preventDefault();
    event.stopPropagation();
    clearMsgLongPressTimer();
    if (msgLongPressFiredRef.current) {
      msgLongPressFiredRef.current = false;
      return;
    }
    setActionMsgId(null);
    setReactingMsgId(null);
    if (typeof window !== "undefined" && window.innerWidth < 768) {
      setMessageMenu(null);
      setActionMsgId(msg.id);
      return;
    }
    const menuWidth = 225;
    const menuHeight = 195;
    const x =
      typeof window !== "undefined"
        ? Math.min(event.clientX, window.innerWidth - menuWidth - 12)
        : event.clientX;
    const y =
      typeof window !== "undefined"
        ? Math.min(event.clientY, window.innerHeight - menuHeight - 12)
        : event.clientY;
    setMessageMenu({ msg, x: Math.max(12, x), y: Math.max(12, y) });
  }

  function persistArchivedThreadIds(nextSet: Set<string>) {
    archivedThreadIdsRef.current = nextSet;
    setArchivedThreadIds(nextSet);
    void fetch("/api/auth/chats", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ archivedThreadIds: Array.from(nextSet) }),
    }).catch(() => { });
  }

  function toggleArchiveThread(threadId: string) {
    const currentlyArchived = archivedThreadIdsRef.current.has(threadId);
    const next = new Set(archivedThreadIdsRef.current);
    if (currentlyArchived) {
      next.delete(threadId);
    } else {
      next.add(threadId);
    }
    persistArchivedThreadIds(next);

    if (!currentlyArchived && selectedIdRef.current === threadId) {
      const nextThread = threads.find(
        (t) => t.id !== threadId && !next.has(t.id)
      );
      setSelectedId(nextThread?.id ?? null);
      setMobileShowChat(false);
    } else if (
      currentlyArchived &&
      activeTab === "archived" &&
      selectedIdRef.current === threadId
    ) {
      const nextArchived = threads.find(
        (t) => t.id !== threadId && next.has(t.id)
      );
      setSelectedId(nextArchived?.id ?? null);
    }
  }

  function clearThreadLongPressTimer(clearPressImmediately = true) {
    if (threadLongPressTimerRef.current !== null) {
      window.clearTimeout(threadLongPressTimerRef.current);
      threadLongPressTimerRef.current = null;
    }
    threadTouchOriginRef.current = null;
    if (clearPressImmediately) {
      if (pressingClearTimerRef.current !== null) {
        window.clearTimeout(pressingClearTimerRef.current);
        pressingClearTimerRef.current = null;
      }
      setPressingThreadId(null);
    }
  }

  function scheduleClearPressingThread(delayMs = 180) {
    if (pressingClearTimerRef.current !== null) {
      window.clearTimeout(pressingClearTimerRef.current);
    }
    pressingClearTimerRef.current = window.setTimeout(() => {
      pressingClearTimerRef.current = null;
      setPressingThreadId(null);
    }, delayMs);
  }

  function openThreadMenuAt(
    thread: SerializedThread,
    clientX?: number,
    clientY?: number
  ) {
    threadMenuOpenedAtRef.current = getCurrentTimestampMs();
    if (
      typeof window !== "undefined" &&
      window.innerWidth >= 768 &&
      clientX !== undefined &&
      clientY !== undefined
    ) {
      const menuWidth = 220;
      const menuHeight = 230;
      const x = Math.min(clientX, window.innerWidth - menuWidth - 12);
      const y = Math.min(clientY, window.innerHeight - menuHeight - 12);
      setThreadMenu({ thread, x: Math.max(12, x), y: Math.max(12, y) });
      return;
    }
    setThreadMenu({ thread });
  }

  function handleThreadRowClick(thread: SerializedThread) {
    if (
      threadLongPressFiredRef.current ||
      getCurrentTimestampMs() - lastThreadLongPressAtRef.current < 600
    ) {
      threadLongPressFiredRef.current = false;
      setPressingThreadId(null);
      return;
    }
    if (typeof window !== "undefined" && window.innerWidth < 768) {
      if (openThreadTimerRef.current !== null) {
        window.clearTimeout(openThreadTimerRef.current);
      }
      setPressingThreadId(thread.id);
      openThreadTimerRef.current = window.setTimeout(() => {
        openThreadTimerRef.current = null;
        setPressingThreadId(null);
        selectThread(thread.id);
      }, 90);
      return;
    }
    setPressingThreadId(null);
    selectThread(thread.id);
  }

  function beginThreadLongPress(
    thread: SerializedThread,
    clientX: number,
    clientY: number
  ) {
    clearThreadLongPressTimer();
    threadLongPressFiredRef.current = false;
    setPressingThreadId(thread.id);
    threadTouchOriginRef.current = { x: clientX, y: clientY };
    threadLongPressTimerRef.current = window.setTimeout(() => {
      threadLongPressTimerRef.current = null;
      threadLongPressFiredRef.current = true;
      lastThreadLongPressAtRef.current = getCurrentTimestampMs();
      setPressingThreadId(null);
      if (typeof window !== "undefined") {
        window.getSelection?.()?.removeAllRanges();
      }
      if (
        typeof navigator !== "undefined" &&
        typeof navigator.vibrate === "function"
      ) {
        try {
          navigator.vibrate(25);
        } catch {
          // Ignore vibration errors.
        }
      }
      openThreadMenuAt(thread, clientX, clientY);
    }, 450);
  }

  function startThreadLongPress(
    thread: SerializedThread,
    event: React.TouchEvent<HTMLButtonElement>
  ) {
    if (event.touches.length !== 1) return;
    const touch = event.touches[0];
    beginThreadLongPress(thread, touch.clientX, touch.clientY);
  }

  function startThreadMousePress(
    thread: SerializedThread,
    event: React.MouseEvent<HTMLButtonElement>
  ) {
    if (event.button !== 0) return;
    beginThreadLongPress(thread, event.clientX, event.clientY);
  }

  function handleThreadMoveCheck(clientX: number, clientY: number) {
    const origin = threadTouchOriginRef.current;
    if (!origin) return;
    if (
      Math.abs(clientX - origin.x) > 10 ||
      Math.abs(clientY - origin.y) > 10
    ) {
      clearThreadLongPressTimer();
    }
  }

  function handleThreadTouchMove(event: React.TouchEvent<HTMLButtonElement>) {
    const touch = event.touches[0];
    if (!touch) return;
    handleThreadMoveCheck(touch.clientX, touch.clientY);
  }

  function handleThreadMouseMove(event: React.MouseEvent<HTMLButtonElement>) {
    handleThreadMoveCheck(event.clientX, event.clientY);
  }

  function openThreadContextMenu(
    thread: SerializedThread,
    event: React.MouseEvent<HTMLButtonElement>
  ) {
    event.preventDefault();
    event.stopPropagation();
    clearThreadLongPressTimer();
    if (
      threadLongPressFiredRef.current ||
      getCurrentTimestampMs() - lastThreadLongPressAtRef.current < 600
    ) {
      return;
    }
    openThreadMenuAt(thread, event.clientX, event.clientY);
  }

  async function handleConfirmThreadAction() {
    if (!threadConfirmAction || deletingThread) return;
    const { thread: target, mode } = threadConfirmAction;
    setDeletingThread(true);
    setSendError(null);

    try {
      const response = await fetch(
        `/api/chat/threads/${target.id}?mode=${mode}`,
        {
          method: "DELETE",
        }
      );
      const data = (await response.json().catch(() => ({}))) as {
        isSelfChat?: boolean;
        mode?: "clear" | "delete";
        error?: string;
      };

      if (!response.ok) {
        throw new Error(
          data.error ||
          (mode === "clear"
            ? "Could not clear chat."
            : "Could not delete chat.")
        );
      }

      setMessagesByThread((prev) => ({
        ...prev,
        [target.id]: [],
      }));

      if (
        mode === "clear" ||
        data.mode === "clear" ||
        data.isSelfChat ||
        target.isSelf
      ) {
        setThreads((prev) =>
          prev.map((t) =>
            t.id === target.id
              ? {
                ...t,
                lastMessageText: "No messages yet",
                lastMessageSenderIsMe: false,
                lastMessageDelivered: false,
                lastMessageRead: false,
                unreadCount: 0,
                pinnedMessageId: null,
                pinnedText: null,
              }
              : t
          )
        );
      } else {
        if (archivedThreadIdsRef.current.has(target.id)) {
          const nextArchived = new Set(archivedThreadIdsRef.current);
          nextArchived.delete(target.id);
          persistArchivedThreadIds(nextArchived);
        }
        setThreads((prev) => {
          const next = prev.filter((t) => t.id !== target.id);
          if (selectedId === target.id) {
            const nextUnarchived = next.find(
              (t) => !archivedThreadIdsRef.current.has(t.id)
            );
            setSelectedId(nextUnarchived?.id ?? null);
            setMobileShowChat(false);
          }
          return next;
        });
      }

      setThreadConfirmAction(null);
      setThreadMenu(null);
    } catch (err) {
      setSendError(
        err instanceof Error
          ? err.message
          : mode === "clear"
            ? "Could not clear chat."
            : "Could not delete chat."
      );
    } finally {
      setDeletingThread(false);
    }
  }

  function submitComposer() {
    if (editingMessage) {
      void handleSaveEditMessage();
      focusMessageInput();
      return;
    }
    void sendPayload(draft);
    focusMessageInput();
  }

  function handleSendMessage(event: React.FormEvent) {
    event.preventDefault();
    submitComposer();
  }

  async function handleToggleReaction(messageId: string, emoji: string) {
    if (!activeThread || messageId.startsWith("temp_")) return;
    const wasComposerFocused =
      typeof document !== "undefined" &&
      document.activeElement === messageInputRef.current;
    setReactingMsgId(null);
    setActionMsgId(null);
    if (wasComposerFocused) {
      focusMessageInput();
    }

    try {
      const response = await fetch(`/api/chat/messages/${messageId}/react`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ emoji }),
      });
      if (!response.ok) return;
      const data = (await response.json()) as { message: SerializedMessage };
      setMessagesByThread((prev) => ({
        ...prev,
        [activeThread.id]: (prev[activeThread.id] ?? []).map((m) =>
          m.id === messageId ? data.message : m
        ),
      }));
    } catch {
      // Ignore transient reaction errors.
    }
  }

  async function handlePin(messageId: string | null) {
    if (!activeThread) return;
    setActionMsgId(null);
    try {
      const response = await fetch(`/api/chat/threads/${activeThread.id}/pin`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messageId }),
      });
      if (!response.ok) return;
      const data = (await response.json()) as {
        pinnedMessageId: string | null;
        pinnedText: string | null;
      };
      setThreads((prev) =>
        prev.map((t) =>
          t.id === activeThread.id
            ? {
              ...t,
              pinnedMessageId: data.pinnedMessageId,
              pinnedText: data.pinnedText,
            }
            : t
        )
      );
    } catch {
      // Ignore transient pin errors.
    }
  }

  async function handleMarkAllRead() {
    await fetch("/api/chat/read-all", { method: "POST" }).catch(() => { });
    setThreads((prev) => prev.map((t) => ({ ...t, unreadCount: 0 })));
  }

  async function startChatWith(payload: {
    recipientId?: string;
    identifier?: string;
    phoneNumber?: string;
  }) {
    setNewChatError(null);
    try {
      const response = await fetch("/api/chat/threads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await response.json().catch(() => ({}))) as {
        threadId?: string;
        threads?: SerializedThread[];
        error?: string;
      };
      if (!response.ok || !data.threadId) {
        throw new Error(data.error || "Could not start conversation.");
      }

      if (data.threads) {
        setThreads(data.threads);
      }
      setActiveTab("all");
      setNavSection("chats");
      setNewChatOpen(false);
      setNewChatQuery("");
      selectThread(data.threadId);
    } catch (err) {
      setNewChatError(
        err instanceof Error ? err.message : "Could not start conversation."
      );
    }
  }

  async function handleUpdateStatusQuick(nextNote: string) {
    const response = await fetch("/api/chat/note", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ statusNote: nextNote }),
    });
    const data = (await response.json().catch(() => ({}))) as {
      statusNote?: string | null;
    };
    if (response.ok) {
      setMyNote(data.statusNote || "Available to chat ✨");
    }
  }

  async function handleReplyToStatus(
    thread: SerializedThread,
    replyText: string
  ) {
    const response = await fetch(`/api/chat/threads/${thread.id}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: replyText }),
    });
    if (!response.ok) return;
    const data = (await response.json().catch(() => ({}))) as {
      message?: SerializedMessage;
    };
    if (data.message) {
      const saved = data.message;
      setMessagesByThread((prev) => ({
        ...prev,
        [thread.id]: [...(prev[thread.id] ?? []), saved],
      }));
      setThreads((prev) =>
        prev.map((t) =>
          t.id === thread.id
            ? {
              ...t,
              lastMessageText: saved.text,
              lastMessageSenderIsMe: true,
              lastMessageDelivered: Boolean(saved.delivered || saved.read),
              lastMessageRead: Boolean(saved.read),
              lastMessageTime: saved.time,
              lastMessageCreatedAt: saved.createdAt,
            }
            : t
        )
      );
    }
  }

  async function handleSaveNote(event: React.FormEvent) {
    event.preventDefault();
    setSavingNote(true);
    try {
      const response = await fetch("/api/chat/note", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ statusNote: noteDraft }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        statusNote?: string | null;
      };
      if (response.ok) {
        setMyNote(data.statusNote || "Available to chat ✨");
        setEditingNote(false);
      }
    } finally {
      setSavingNote(false);
    }
  }

  function appendCallLog(entry: Omit<CallLogEntry, "id" | "timeLabel">) {
    const nowLabel = new Date().toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit",
    });
    const nextEntry: CallLogEntry = {
      ...entry,
      id: createCallLogId(),
      timeLabel: `Today, ${nowLabel}`,
    };
    setCallLogs((prev) => {
      const next = [nextEntry, ...prev].slice(0, 30);
      try {
        window.localStorage.setItem(
          `hi_call_logs_${user.id}`,
          JSON.stringify(next)
        );
      } catch {
        // Ignore storage write errors.
      }
      return next;
    });
  }

  function handleCallClick(type: "audio" | "video", thread = activeThread) {
    if (!thread) return;
    if (thread.isSelf) {
      setSendError(
        "Select a direct conversation with another user to start an audio or video call."
      );
      return;
    }
    if (blockedThreadIds.has(thread.id) || thread.blockedByPeer) {
      setSendError(
        blockedThreadIds.has(thread.id)
          ? `Unblock ${thread.name} to place a call.`
          : "Cannot place a call to this contact."
      );
      return;
    }
    appendCallLog({
      peerId: thread.peerId,
      threadId: thread.id,
      name: thread.name,
      handle: thread.handle,
      initials: thread.initials,
      avatarBg: thread.avatarBg,
      avatarUrl: thread.avatarUrl ?? null,
      direction: "outgoing",
      callType: type,
    });
    void webrtc.startCall(
      {
        id: thread.peerId,
        name: thread.name,
        handle: thread.handle,
        initials: thread.initials,
        avatarUrl: thread.avatarUrl ?? null,
        conversationId: thread.id,
      },
      type
    );
  }

  function toggleFavorite(threadId: string) {
    setFavoriteThreadIds((prev) => {
      const next = new Set(prev);
      if (next.has(threadId)) next.delete(threadId);
      else next.add(threadId);
      return next;
    });
  }

  function toggleLock(threadId: string) {
    setLockedThreadIds((prev) => {
      const next = new Set(prev);
      if (next.has(threadId)) next.delete(threadId);
      else next.add(threadId);
      return next;
    });
  }

  function toggleBookmark(messageId: string) {
    setBookmarkedMessageIds((prev) => {
      const next = new Set(prev);
      if (next.has(messageId)) next.delete(messageId);
      else next.add(messageId);
      return next;
    });
    setActionMsgId(null);
  }

  const activeThreads = threads.filter((t) => !archivedThreadIds.has(t.id));
  const archivedThreadsList = threads.filter((t) => archivedThreadIds.has(t.id));
  const totalUnread = activeThreads.reduce((acc, t) => acc + t.unreadCount, 0);
  const directThreads = activeThreads.filter((t) => !t.isSelf);
  const chatStrings = getChatStrings(chatSettings.language);
  const isThreadPeerOnline = activeThread
    ? activeThread.isSelf ||
    (!blockedThreadIds.has(activeThread.id) &&
      !activeThread.blockedByPeer &&
      onlineUserIds.has(activeThread.peerId))
    : false;
  const isThreadPeerTyping = activeThread
    ? Boolean(typingByThread[activeThread.id])
    : false;

  const activeMessagesCount = activeMessages.length;
  const lastActiveMessageSender =
    activeMessagesCount > 0
      ? activeMessages[activeMessagesCount - 1]?.sender ?? null
      : null;

  useLayoutEffect(() => {
    const container = messagesContainerRef.current;
    const threadId = activeThread?.id ?? null;
    const count = activeMessagesCount;
    const justOpenedThread = prevScrollThreadIdRef.current !== threadId;
    const justOpenedMobileChat = !prevMobileShowChatRef.current && mobileShowChat;
    const justLoadedInitial =
      prevScrollThreadIdRef.current === threadId &&
      prevScrollCountRef.current === 0 &&
      count > 0;
    const addedMessages =
      prevScrollThreadIdRef.current === threadId &&
      count > prevScrollCountRef.current;

    prevScrollThreadIdRef.current = threadId;
    prevScrollCountRef.current = count;
    prevMobileShowChatRef.current = mobileShowChat;

    if (!container || !threadId) return;

    if (justOpenedThread || justOpenedMobileChat || justLoadedInitial) {
      container.scrollTop = container.scrollHeight;
      isNearBottomRef.current = true;
      return;
    }

    if (
      addedMessages &&
      (lastActiveMessageSender === "me" || isNearBottomRef.current)
    ) {
      container.scrollTop = container.scrollHeight;
      isNearBottomRef.current = true;
      return;
    }

    if (isThreadPeerTyping && isNearBottomRef.current) {
      container.scrollTop = container.scrollHeight;
    }
  }, [
    activeThread?.id,
    activeMessagesCount,
    lastActiveMessageSender,
    isThreadPeerTyping,
    mobileShowChat,
  ]);

  const appTheme = getAppTheme(appThemeId);
  const baseThemeStyle = getThemeStyleObject(appTheme);
  const appThemeStyle = appAccentColor
    ? ({
      ...baseThemeStyle,
      "--chat-accent": appAccentColor,
      "--chat-accent-hover": appAccentColor,
      "--chat-accent-soft": appAccentColor,
      "--chat-pill-bg": appAccentColor,
      "--chat-bubble-me-bg": appAccentColor,
    } as React.CSSProperties)
    : baseThemeStyle;

  const activeThemeId = activeThread
    ? themeByThread[activeThread.id] ?? CHAT_THEMES[0].id
    : CHAT_THEMES[0].id;
  const activeTheme =
    CHAT_THEMES.find((t) => t.id === activeThemeId) ?? CHAT_THEMES[0];
  const resolvedChatBackground =
    activeTheme.id !== "default" && activeTheme.background
      ? activeTheme.background
      : appTheme.areaGlow;
  const activeChatStyle =
    activeTheme.id !== "default" &&
      activeTheme.mode &&
      activeTheme.mode !== appTheme.mode
      ? getThemeStyleObject(
        getAppTheme(
          activeTheme.mode === "light" ? "hiee-daylight" : "hiee-midnight"
        )
      )
      : undefined;
  const isActiveMuted = activeThread
    ? mutedThreadIds.has(activeThread.id)
    : false;
  const isActiveBlocked = activeThread
    ? blockedThreadIds.has(activeThread.id)
    : false;

  const displayedMessages = showBookmarkedOnly
    ? activeMessages.filter((m) => bookmarkedMessageIds.has(m.id))
    : activeMessages;

  // Profile panel resolution for BOTH Desktop & Mobile (Screen 3)
  const profileViewIsContact =
    (mobileProfileTarget === "contact" ||
      (mobileProfileTarget === null &&
        desktopProfileMode === "contact" &&
        navSection !== "profile")) &&
    activeThread !== null;

  const profileDisplayName = profileViewIsContact
    ? activeThread.name
    : user.name;
  const profileDisplaySub = profileViewIsContact
    ? activeThread.handle
    : user.username
      ? `@${user.username} • ${user.phoneNumber}`
      : user.phoneNumber;
  const profileStatusNote = profileViewIsContact
    ? activeThread.noteText ?? null
    : myNote;
  const profileInitials = profileViewIsContact
    ? activeThread.initials
    : user.name.slice(0, 2).toUpperCase();
  const profileGradient = profileViewIsContact
    ? activeThread.avatarBg
    : "from-[#8B2B58] to-[#5A1C46]";
  const profileAvatarUrl = profileViewIsContact
    ? activeThread.avatarUrl ?? null
    : user.avatarUrl ?? null;
  const allLoadedMessages = Object.values(messagesByThread).flat();
  const localProfileMediaItems = (
    profileViewIsContact ? activeMessages : allLoadedMessages
  ).filter(
    (m) =>
      !m.deletedForEveryone && Boolean(m.attachmentLabel || m.attachmentUrl)
  );
  const showMobileProfileScreen =
    mobileProfileTarget !== null ||
    (!mobileShowChat && navSection === "profile");
  const isProfileOpen = showMobileProfileScreen || showDesktopProfile;
  const profileScopeKey =
    profileViewIsContact && activeThread ? activeThread.id : "self";

  useEffect(() => {
    if (!isProfileOpen) return;
    const controller = new AbortController();
    const qs =
      profileViewIsContact && activeThread?.id
        ? `?conversationId=${encodeURIComponent(activeThread.id)}`
        : "";

    void (async () => {
      try {
        const res = await fetch(`/api/chat/media${qs}`, {
          signal: controller.signal,
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          mediaItems?: SerializedMessage[];
          totalMessageCount?: number;
        };
        if (controller.signal.aborted) return;
        setProfileRemoteSummary({
          key: profileScopeKey,
          mediaItems: Array.isArray(data.mediaItems) ? data.mediaItems : [],
          totalMessageCount:
            typeof data.totalMessageCount === "number"
              ? data.totalMessageCount
              : 0,
        });
      } catch {
        // Ignore abort / transient fetch errors.
      }
    })();

    return () => {
      controller.abort();
    };
  }, [isProfileOpen, profileScopeKey, profileViewIsContact, activeThread?.id]);

  const matchedRemoteSummary =
    profileRemoteSummary?.key === profileScopeKey
      ? profileRemoteSummary
      : null;
  const mergedMediaMap = new Map<string, SerializedMessage>();
  for (const item of localProfileMediaItems) {
    mergedMediaMap.set(item.id, item);
  }
  for (const item of matchedRemoteSummary?.mediaItems ?? []) {
    if (!mergedMediaMap.has(item.id)) {
      mergedMediaMap.set(item.id, item);
    }
  }
  const profileMediaItems = Array.from(mergedMediaMap.values()).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt)
  );
  const localProfileMessageCount = profileViewIsContact
    ? activeMessages.length
    : allLoadedMessages.length;
  const profileMessageCount = Math.max(
    localProfileMessageCount,
    matchedRemoteSummary?.totalMessageCount ?? 0
  );
  const profileMediaLoading =
    isProfileOpen &&
    matchedRemoteSummary === null &&
    localProfileMediaItems.length === 0;

  const profileBookmarkedMessages = allLoadedMessages.filter((m) =>
    bookmarkedMessageIds.has(m.id)
  );
  const profileLocked =
    profileViewIsContact && activeThread
      ? lockedThreadIds.has(activeThread.id)
      : false;
  const profileFavorited =
    profileViewIsContact && activeThread
      ? favoriteThreadIds.has(activeThread.id)
      : false;

  const profileProps = {
    user,
    onUserUpdated: setUser,
    displayName: profileDisplayName,
    displaySubtitle: profileDisplaySub,
    statusNote: profileStatusNote,
    initials: profileInitials,
    avatarGradient: profileGradient,
    avatarUrl: profileAvatarUrl,
    onViewAvatar: (url: string) => setLightboxImageUrl(url),
    onOpenDocument: (doc: DocumentOpenPayload) => setViewingDocument(doc),
    isContactView: profileViewIsContact,
    messageCount: profileMessageCount,
    chatCount: threads.length,
    mediaItems: profileMediaItems,
    loadingMedia: profileMediaLoading,
    soundEnabled,
    onToggleSound: handleToggleSound,
    mediaVisible,
    onToggleMediaVisible: () => setMediaVisible((prev) => !prev),
    isFavorited: profileFavorited,
    onToggleFavorite: () => {
      if (activeThread) toggleFavorite(activeThread.id);
    },
    bookmarkedCount: bookmarkedMessageIds.size,
    bookmarkedMessages: profileBookmarkedMessages,
    onToggleBookmark: toggleBookmark,
    onOpenBookmarks: () => {
      setShowBookmarkedOnly((prev) => !prev);
      setMobileProfileTarget(null);
    },
    isLocked: profileLocked,
    onToggleLock: () => {
      if (activeThread) toggleLock(activeThread.id);
    },
    onOpenEditProfile: () => setActiveModal("profile"),
    onOpenEditNote: () => {
      setNoteDraft(myNote);
      setEditingNote(true);
    },
    onOpenChats: () => {
      setMobileProfileTarget(null);
      setNavSection("chats");
    },
    onOpenProfilePhoto: () => setProfilePhotoOpen(true),
    onMarkAllRead: handleMarkAllRead,
    appThemeId,
    onSelectAppTheme: handleSelectAppTheme,
    profileGlow: appTheme.profileGlow,
    onOpenModal: handleOpenMenuModal,
  };

  return (
    <div
      ref={setWorkspaceEl}
      style={appThemeStyle}
      className={`flex h-[100dvh] w-full overflow-hidden bg-[var(--chat-bg)] text-[var(--chat-text)] transition-colors duration-200 md:gap-3 md:p-3 lg:gap-4 lg:p-4 ${appearanceSettings.reduceMotion ? "hiee-reduce-motion" : ""
        }`}
    >
      {/* WebRTC Audio/Video Call Modal + Incoming Call Banner */}
      <WebRtcCallOverlay
        status={webrtc.status}
        callType={webrtc.callType}
        peer={webrtc.peer}
        participants={webrtc.participants}
        peerOnline={
          webrtc.peer ? onlineUserIds.has(webrtc.peer.id) : false
        }
        peerRinging={webrtc.peerRinging}
        micMuted={webrtc.micMuted}
        cameraOff={webrtc.cameraOff}
        speakerOn={webrtc.speakerOn}
        elapsedSeconds={webrtc.elapsedSeconds}
        localStream={webrtc.localStream}
        remoteStream={webrtc.remoteStream}
        onAccept={() => {
          if (webrtc.peer) {
            appendCallLog({
              peerId: webrtc.peer.id,
              threadId: webrtc.peer.conversationId,
              name: webrtc.peer.name,
              handle: webrtc.peer.handle,
              initials: webrtc.peer.initials,
              avatarBg:
                threads.find((t) => t.peerId === webrtc.peer?.id)?.avatarBg ??
                "from-[#FBCAC5] to-[#F7B7C2]",
              avatarUrl:
                webrtc.peer.avatarUrl ??
                threads.find((t) => t.peerId === webrtc.peer?.id)?.avatarUrl ??
                null,
              direction: "incoming",
              callType: webrtc.callType,
            });
          }
          void webrtc.acceptCall();
        }}
        onDecline={() => {
          if (webrtc.peer) {
            appendCallLog({
              peerId: webrtc.peer.id,
              threadId: webrtc.peer.conversationId,
              name: webrtc.peer.name,
              handle: webrtc.peer.handle,
              initials: webrtc.peer.initials,
              avatarBg:
                threads.find((t) => t.peerId === webrtc.peer?.id)?.avatarBg ??
                "from-[#FBCAC5] to-[#F7B7C2]",
              avatarUrl:
                webrtc.peer.avatarUrl ??
                threads.find((t) => t.peerId === webrtc.peer?.id)?.avatarUrl ??
                null,
              direction: "missed",
              callType: webrtc.callType,
            });
          }
          webrtc.declineCall();
        }}
        onEnd={webrtc.endCall}
        onToggleMic={webrtc.toggleMic}
        onToggleCamera={webrtc.toggleCamera}
        onToggleSpeaker={webrtc.toggleSpeaker}
        onSwitchCamera={() => void webrtc.switchCamera()}
        onSwitchCallType={(nextType) => {
          if (nextType === "video") {
            void webrtc.upgradeToVideoCall();
          }
        }}
        minimized={callMinimized && isCallInProgress}
        onToggleMinimize={setCallMinimized}
        onOpenCallChat={() => {
          const targetThread =
            threads.find((t) => t.id === webrtc.peer?.conversationId) ??
            threads.find((t) => t.peerId === webrtc.peer?.id);
          setShowMobileCallsDetail(false);
          setShowMobileAddContact(false);
          setShowMobileSettingsDetail(false);
          setShowMobileStatusViewer(false);
          setActiveModal(null);
          setHieeAiOpen(false);
          setCallMinimized(true);
          setNavSection("chats");
          if (targetThread) {
            selectThread(targetThread.id);
          }
        }}
        contacts={threads
          .filter((t) => !t.isSelf)
          .map((t) => ({
            id: t.id,
            peerId: t.peerId,
            name: t.name,
            handle: t.handle,
            initials: t.initials,
            avatarUrl: t.avatarUrl,
            online: onlineUserIds.has(t.peerId),
          }))}
        onAddParticipant={async (contact) => {
          await webrtc.addParticipant({
            id: contact.peerId,
            name: contact.name,
            handle: contact.handle,
            initials: contact.initials,
            avatarUrl: contact.avatarUrl ?? null,
            conversationId: contact.id,
          });
        }}
        onInviteContactToCall={async (threadId, inviteText) => {
          const res = await fetch(`/api/chat/threads/${threadId}/messages`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ text: inviteText }),
          });
          if (res.ok) {
            const data = (await res.json().catch(() => ({}))) as {
              message?: SerializedMessage;
            };
            if (data.message) {
              const saved = data.message;
              setMessagesByThread((prev) => ({
                ...prev,
                [threadId]: [...(prev[threadId] ?? []), saved],
              }));
              setThreads((prev) =>
                prev.map((t) =>
                  t.id === threadId
                    ? {
                      ...t,
                      lastMessageText: saved.text,
                      lastMessageSenderIsMe: true,
                      lastMessageDelivered: Boolean(saved.delivered || saved.read),
                      lastMessageRead: Boolean(saved.read),
                      lastMessageTime: saved.time,
                      lastMessageCreatedAt: saved.createdAt,
                    }
                    : t
                )
              );
            }
          }
        }}
        onCallContactInstead={(contact) => {
          const currentCallType = webrtc.callType;
          const targetThread = threads.find((t) => t.id === contact.id);
          webrtc.endCall();
          if (targetThread) {
            window.setTimeout(() => {
              handleCallClick(currentCallType, targetThread);
            }, 180);
          }
        }}
      />

      {/* 1. Desktop & Tablet Plum Navigation Sidebar (icon rail on md, full sidebar on lg+) */}
      <aside
        className={`relative z-30 hidden shrink-0 flex-col justify-between rounded-[26px] bg-[var(--chat-rail-bg)] text-white shadow-[0_14px_34px_rgba(35,34,52,0.14)] md:w-[76px] md:p-2.5 lg:w-[216px] lg:p-4 xl:w-[240px] ${showDesktopSidebar ? "md:flex" : "md:hidden"
          }`}
      >
        {/* Subtle decorative curve clipped inside its own rounded layer */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden rounded-[26px]"
        >
          <div className="absolute -top-8 -right-8 h-32 w-32 rounded-full bg-white/[0.08]" />
        </div>

        <div className="relative z-10 flex flex-col items-center lg:items-stretch">
          {/* Actual Hiee! Logo without background box */}
          <button
            type="button"
            onClick={() => {
              setNavSection("chats");
              setActiveTab("all");
            }}
            aria-label="Hiee! Chat Home"
            className="w-fit text-left transition hover:opacity-95 lg:-ml-1"
          >
            <BrandLogo
              size="sm"
              surface="plain"
              tone="light"
              className="lg:[&_img]:h-20"
            />
          </button>
          <p className="mt-1 hidden px-1 text-xs font-medium text-white/75 lg:block">
            Chat beyond limits ✨
          </p>

          {/* Primary Navigation Items */}
          <nav className="mt-5 flex w-full flex-col gap-1.5 lg:mt-6">
            <button
              type="button"
              onClick={() => {
                setNavSection("chats");
                setActiveTab("all");
              }}
              title="Chats"
              className={`relative flex w-full items-center justify-center rounded-2xl p-2.5 text-sm font-semibold transition lg:justify-between lg:px-3.5 lg:py-2.5 ${navSection === "chats"
                ? "bg-white/15 text-white shadow-xs"
                : "text-white/80 hover:bg-white/10 hover:text-white"
                }`}
            >
              <span className="flex items-center gap-3">
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="h-5 w-5 lg:h-4.5 lg:w-4.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                </svg>
                <span className="hidden lg:inline">Chats</span>
              </span>
              {totalUnread > 0 && (
                <span className="absolute top-1.5 right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#B54E37] px-1 text-[10px] font-bold text-white lg:static lg:h-5 lg:min-w-5 lg:px-1.5 lg:text-[11px]">
                  {totalUnread}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setNavSection("people");
                setShowMobileAddContact(false);
                setShowDesktopProfile(false);
              }}
              title="People"
              className={`flex w-full items-center justify-center gap-3 rounded-2xl p-2.5 text-sm font-semibold transition lg:justify-start lg:px-3.5 lg:py-2.5 ${navSection === "people"
                ? "bg-[var(--chat-accent)] text-white shadow-xs"
                : "text-white/80 hover:bg-white/10 hover:text-white"
                }`}
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-5 w-5 lg:h-4.5 lg:w-4.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                <path d="M16 3.13a4 4 0 0 1 0 7.75" />
              </svg>
              <span className="hidden lg:inline">People</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setNavSection("calls");
                setShowMobileCallsDetail(false);
                setShowDesktopProfile(false);
              }}
              title="Calls"
              className={`flex w-full items-center justify-center gap-3 rounded-2xl p-2.5 text-sm font-semibold transition lg:justify-start lg:px-3.5 lg:py-2.5 ${navSection === "calls"
                ? "bg-[var(--chat-accent)] text-white shadow-xs"
                : "text-white/80 hover:bg-white/10 hover:text-white"
                }`}
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-5 w-5 lg:h-4.5 lg:w-4.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z" />
              </svg>
              <span className="hidden lg:inline">Calls</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setNavSection("updates");
                setShowMobileStatusViewer(false);
                setShowDesktopProfile(false);
              }}
              title="Status"
              className={`relative flex w-full items-center justify-center gap-3 rounded-2xl p-2.5 text-sm font-semibold transition lg:justify-start lg:px-3.5 lg:py-2.5 ${navSection === "updates"
                ? "bg-[var(--chat-accent)] text-white shadow-xs"
                : "text-white/80 hover:bg-white/10 hover:text-white"
                }`}
            >
              <span className="relative flex items-center justify-center">
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="h-5 w-5 lg:h-4.5 lg:w-4.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
                </svg>
                {unseenStatusCount > 0 && (
                  <span className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-[#25D366] ring-2 ring-[#452F56]" />
                )}
              </span>
              <span className="hidden lg:inline">Status</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setNavSection("settings");
                setShowMobileSettingsDetail(false);
                setShowDesktopProfile(false);
              }}
              title="Settings"
              className={`flex w-full items-center justify-center gap-3 rounded-2xl p-2.5 text-sm font-semibold transition lg:justify-start lg:px-3.5 lg:py-2.5 ${navSection === "settings" || navSection === "theme"
                ? "bg-[var(--chat-accent)] text-white shadow-xs"
                : "text-white/80 hover:bg-white/10 hover:text-white"
                }`}
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-5 w-5 lg:h-4.5 lg:w-4.5"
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
              <span className="hidden lg:inline">Settings</span>
            </button>
          </nav>
        </div>

        {/* Bottom Theme Card + User Profile Row */}
        <div className="relative z-10 flex flex-col gap-3">
          <div className="hidden rounded-[22px] bg-[var(--chat-promo-bg,#376355)] p-4 text-white shadow-sm lg:block">
            <p className="text-sm font-bold tracking-tight">Chat Themes</p>
            <p className="mt-1 text-xs leading-snug text-white/80">
              More styles for better chats.
            </p>
            <button
              type="button"
              onClick={() => {
                setNavSection("theme");
                setShowDesktopProfile(false);
              }}
              className="mt-3 inline-flex w-fit rounded-full bg-[var(--chat-promo-btn-bg,#A35131)] px-6 py-2 text-xs font-semibold text-white transition hover:bg-[var(--chat-promo-btn-hover,#8E4427)]"
            >
              Customize
            </button>
          </div>

          <div className="flex items-center justify-center gap-2 rounded-2xl px-1 py-1 transition hover:bg-white/10 lg:justify-between lg:px-1.5">
            <button
              type="button"
              onClick={() => {
                setDesktopProfileMode("self");
                setShowDesktopProfile(true);
              }}
              className="flex min-w-0 items-center gap-2.5 text-left lg:flex-1"
            >
              <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#DCD9F8] text-xs font-bold text-[#2B267D]">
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
                <span
                  title={
                    socketConnected
                      ? "Realtime Connected"
                      : "Reconnecting..."
                  }
                  className={`absolute right-0 bottom-0 h-3 w-3 rounded-full border-2 border-[var(--chat-rail-bg)] ${socketConnected ? "bg-[#5EC48B]" : "bg-amber-300"
                    }`}
                />
              </div>
              <div className="hidden min-w-0 lg:block">
                <p className="truncate text-xs font-bold text-white">
                  {user.name}
                </p>
                <p className="truncate text-[11px] text-white/75">
                  {socketConnected ? "Online" : "Connecting..."}
                </p>
              </div>
            </button>

            <div className="hidden lg:block">
              <ChatTopMenu
                user={user}
                onUserUpdated={setUser}
                soundEnabled={soundEnabled}
                onToggleSound={handleToggleSound}
                onMarkAllRead={handleMarkAllRead}
                appThemeId={appThemeId}
                onSelectAppTheme={handleSelectAppTheme}
                onOpenModal={handleOpenMenuModal}
                menuDirection="up"
                triggerClassName="h-8 w-8 text-white/80 hover:bg-white/15 hover:text-white"
              />
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile Fullscreen Profile View (Screen 3) */}
      {showMobileProfileScreen && (
        <section className="h-full min-h-0 w-full flex-1 overflow-hidden md:hidden">
          <ChatProfilePanel
            {...profileProps}
            onBack={() => {
              setMobileProfileTarget(null);
              if (!mobileShowChat) setNavSection("chats");
            }}
          />
        </section>
      )}

      {/* 2 & 3. People Page, Settings Page, OR Conversation List + Active Chat */}
      {navSection === "people" && !showMobileProfileScreen ? (
        <ChatPeoplePanel
          currentUserId={user.id}
          onlineUserIds={onlineUserIds}
          appMode={appTheme.mode}
          threads={threads}
          savedContacts={savedContacts}
          onSaveContact={handleSaveContact}
          showMobileAddContact={showMobileAddContact}
          onSetShowMobileAddContact={setShowMobileAddContact}
          onStartChat={startChatWith}
        />
      ) : navSection === "settings" && !showMobileProfileScreen ? (
        <ChatSettingsPanel
          user={user}
          onUserUpdated={setUser}
          onOpenProfilePhoto={() => setProfilePhotoOpen(true)}
          statusNote={myNote}
          onStatusNoteUpdated={setMyNote}
          appThemeId={appThemeId}
          appMode={appTheme.mode}
          onSelectAppTheme={handleSelectAppTheme}
          onOpenThemes={() => setNavSection("theme")}
          soundEnabled={soundEnabled}
          onToggleSound={handleToggleSound}
          readReceiptsEnabled={readReceiptsEnabled}
          onToggleReadReceipts={() => setReadReceiptsEnabled((prev) => !prev)}
          showOnlineStatus={showOnlineStatus}
          onToggleShowOnlineStatus={() => setShowOnlineStatus((prev) => !prev)}
          chatSettings={chatSettings}
          onUpdateChatSettings={handleUpdateChatSettings}
          archivedCount={archivedThreadsList.length}
          onOpenArchivedChats={() => {
            setNavSection("chats");
            setActiveTab("archived");
            setMobileShowChat(false);
          }}
          onUnarchiveAllChats={() => persistArchivedThreadIds(new Set())}
          onExportChatsBackup={handleExportChatsBackup}
          chatTextSize={chatTextSize}
          onChangeChatTextSize={(size) =>
            void handleUpdateAppearanceSettings({ textSize: size })
          }
          bubbleStyle={bubbleStyle}
          onChangeBubbleStyle={(style) =>
            void handleUpdateAppearanceSettings({ bubbleStyle: style })
          }
          appearanceSettings={appearanceSettings}
          onUpdateAppearanceSettings={handleUpdateAppearanceSettings}
          threads={threads}
          mutedThreadIds={mutedThreadIds}
          onUnmuteThread={(id) =>
            setMutedThreadIds((prev) => {
              const next = new Set(prev);
              next.delete(id);
              return next;
            })
          }
          blockedThreadIds={blockedThreadIds}
          onBlockThread={(id) => void handleBlockThread(id)}
          onUnblockThread={(id) => void handleUnblockThread(id)}
          privacySettings={privacySettings}
          onUpdatePrivacy={handleUpdatePrivacy}
          notificationSettings={notificationSettings}
          onUpdateNotifications={handleUpdateNotifications}
          appLockEnabled={Boolean(appLockPin)}
          onSaveAppLock={handleSaveAppLock}
          onLockNow={() => {
            if (appLockPin) {
              setAppLockInput("");
              setAppLockError(null);
              setIsAppLocked(true);
            }
          }}
          showMobileDetail={showMobileSettingsDetail}
          onSetShowMobileDetail={setShowMobileSettingsDetail}
        />
      ) : navSection === "theme" && !showMobileProfileScreen ? (
        <ChatThemePanel
          appliedThemeId={appThemeId}
          appliedAccentColor={appAccentColor}
          appliedTextSize={chatTextSize}
          onBackToSettings={() => {
            setNavSection("settings");
            setShowMobileSettingsDetail(false);
          }}
          onApplyTheme={handleApplyCustomTheme}
        />
      ) : navSection === "calls" && !showMobileProfileScreen ? (
        <ChatCallsPanel
          currentUserId={user.id}
          threads={threads}
          onlineUserIds={onlineUserIds}
          callLogs={callLogs}
          onStartCall={(thread, type) => handleCallClick(type, thread)}
          showMobileDetail={showMobileCallsDetail}
          onSetShowMobileDetail={setShowMobileCallsDetail}
        />
      ) : navSection === "updates" && !showMobileProfileScreen ? (
        <ChatStatusPanel
          user={user}
          myNote={myNote}
          threads={threads}
          myStatuses={myStatuses}
          peerStatuses={peerStatuses}
          onStatusCreated={(saved) =>
            setMyStatuses((prev) => [
              saved,
              ...prev.filter((s) => s.id !== saved.id),
            ])
          }
          onStatusDeleted={(statusId) =>
            setMyStatuses((prev) => prev.filter((s) => s.id !== statusId))
          }
          onMarkStatusViewed={handleMarkStatusViewed}
          onRefreshStatuses={loadStatuses}
          mobileAddStep={mobileStatusAddStep}
          onSetMobileAddStep={setMobileStatusAddStep}
          onEditMyStatus={() => {
            setNoteDraft(myNote);
            setEditingNote(true);
          }}
          onUpdateMyStatusQuick={handleUpdateStatusQuick}
          onReplyToStatus={handleReplyToStatus}
          onOpenChatThread={(threadId) => {
            setNavSection("chats");
            selectThread(threadId);
          }}
          showMobileViewer={showMobileStatusViewer}
          onSetShowMobileViewer={setShowMobileStatusViewer}
        />
      ) : (
        <>
          {/* 2. Conversation List Card */}
          <section
            className={`relative flex h-full w-full shrink-0 flex-col overflow-hidden bg-[var(--chat-panel-bg,var(--chat-bg))] shadow-[0_12px_32px_rgba(35,34,52,0.06)] md:w-[256px] md:rounded-[26px] lg:w-[295px] xl:w-[345px] ${mobileShowChat || showMobileProfileScreen
              ? showDesktopSidebar
                ? "hidden md:flex"
                : "hidden"
              : showDesktopSidebar
                ? "flex"
                : "flex md:hidden"
              }`}
          >
            {/* Ambient glow for dark themes */}
            {appTheme.sidebarGlow !== "none" && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{ background: appTheme.sidebarGlow }}
              />
            )}

            {/* Mobile Brand Header (shows actual Hiee! logo larger, no background) */}
            <div className="relative z-20 flex items-center justify-between px-4 pt-3 pb-1 md:hidden">
              <BrandLogo size="2xl" surface="plain" className="-ml-3" />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    searchInputRef.current?.focus();
                    searchInputRef.current?.scrollIntoView({
                      block: "nearest",
                      behavior: "smooth",
                    });
                  }}
                  aria-label="Search chats"
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--chat-surface)] text-[var(--chat-text)] transition hover:bg-[var(--chat-surface-hover)]"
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
                    <circle cx="11" cy="11" r="8" />
                    <path d="m21 21-4.3-4.3" />
                  </svg>
                </button>
                <ChatTopMenu
                  user={user}
                  onUserUpdated={setUser}
                  soundEnabled={soundEnabled}
                  onToggleSound={handleToggleSound}
                  onMarkAllRead={handleMarkAllRead}
                  appThemeId={appThemeId}
                  onSelectAppTheme={handleSelectAppTheme}
                  onOpenModal={handleOpenMenuModal}
                />
              </div>
            </div>

            {/* Always-Visible Full-Width Search Pill */}
            <div className="relative z-10 px-2.5 pt-2 pb-3 md:px-3 md:pt-4">
              <input
                ref={searchInputRef}
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={chatStrings.searchChatsPlaceholder}
                className="w-full rounded-full bg-[var(--chat-input-bg)] px-4 py-3 text-sm text-[var(--chat-text)] outline-none transition placeholder:text-[var(--chat-text-faint)] focus:ring-2 focus:ring-[var(--chat-accent)]/25"
              />
            </div>

            {/* Section Header when viewing Calls / Updates */}
            {(navSection === "calls" || navSection === "updates") && (
              <div className="relative z-10 flex items-center justify-between px-3 pb-2">
                <h2 className="text-base font-bold text-[var(--chat-text)]">
                  {navSection === "calls" ? "Voice & Video Calls" : "Status & Notes"}
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setNoteDraft(myNote);
                    setEditingNote(true);
                  }}
                  className="text-xs font-semibold text-[var(--chat-accent)] hover:underline"
                >
                  {navSection === "updates" ? "Edit note" : ""}
                </button>
              </div>
            )}

            {/* Filter Pill Chips */}
            {navSection !== "calls" && navSection !== "updates" && (
              <div className="relative z-10 flex items-center gap-1.5 overflow-x-auto px-2.5 pt-0.5 pb-3.5 md:px-3">
                {(
                  [
                    { id: "all", label: `All ${activeThreads.length}` },
                    { id: "people", label: `Direct ${directThreads.length}` },
                    {
                      id: "unread",
                      label: totalUnread > 0 ? `Unread ${totalUnread}` : "Unread 0",
                    },
                    {
                      id: "archived",
                      label: `Archive ${archivedThreadsList.length}`,
                    },
                  ] as const
                ).map((chip) => {
                  const active = activeTab === chip.id;
                  return (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => setActiveTab(chip.id)}
                      className={`shrink-0 rounded-full px-3 py-2 text-xs font-semibold transition ${active
                        ? "bg-[var(--chat-pill-bg)] text-[var(--chat-pill-text)] shadow-xs"
                        : "bg-[var(--chat-surface)] text-[var(--chat-text)] hover:bg-[var(--chat-surface-hover)]"
                        }`}
                    >
                      {chip.label}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Scrollable List Body (Chats / Updates / Calls) */}
            <div className="relative z-10 flex-1 space-y-1.5 overflow-y-auto px-1.5 pb-24 md:space-y-1.5 md:px-2 md:pb-20">
              {navSection === "updates" ? (
                <div className="space-y-4 p-3">
                  <button
                    type="button"
                    onClick={() => {
                      setNoteDraft(myNote);
                      setEditingNote(true);
                    }}
                    className="flex w-full items-center gap-3 rounded-2xl border border-[var(--chat-border)] bg-[var(--chat-surface)] p-3 text-left backdrop-blur-md"
                  >
                    <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#8B2B58] to-[#5A1C46] text-sm font-bold text-white">
                      <AvatarContent
                        avatarUrl={user.avatarUrl}
                        name={user.name}
                        initials={user.name.slice(0, 2).toUpperCase()}
                      />
                      <span className="absolute -right-0.5 -bottom-0.5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-[var(--chat-bg)] bg-[#E9A87B] text-xs font-bold text-[#1A1618]">
                        +
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-[var(--chat-text)]">
                        My Status
                      </p>
                      <p className="truncate text-xs text-[var(--chat-accent-soft)]">
                        {myNote}
                      </p>
                    </div>
                  </button>

                  <div className="space-y-2">
                    {directThreads.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          setNavSection("chats");
                          selectThread(t.id);
                        }}
                        className="flex w-full items-center gap-3 rounded-2xl border border-[var(--chat-border)] bg-[var(--chat-surface)] p-2.5 text-left transition hover:bg-[var(--chat-surface-hover)]"
                      >
                        <div
                          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${t.avatarBg} text-sm font-bold text-[#232234] ring-2 ring-[var(--chat-accent-soft)]`}
                        >
                          <AvatarContent
                            avatarUrl={t.avatarUrl}
                            name={t.name}
                            initials={t.initials}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold text-[var(--chat-text)]">
                            {t.name}
                          </p>
                          <p className="truncate text-xs text-[var(--chat-text-muted)]">
                            {t.noteText || t.handle}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              ) : navSection === "calls" ? (
                <div className="space-y-2.5 p-3">
                  <p className="px-1 text-xs font-semibold uppercase tracking-wider text-[var(--chat-text-faint)]">
                    WebRTC Voice & Video Calls
                  </p>
                  {directThreads.length === 0 ? (
                    <div className="py-12 text-center text-xs text-[var(--chat-text-muted)]">
                      <p>No contacts yet to call.</p>
                      <button
                        type="button"
                        onClick={() => {
                          setNewChatError(null);
                          setNewChatOpen(true);
                        }}
                        className="mt-3 rounded-full bg-[var(--chat-accent)] px-4 py-2 font-semibold text-white"
                      >
                        Find a user
                      </button>
                    </div>
                  ) : (
                    directThreads.map((t) => {
                      const peerOnline = onlineUserIds.has(t.peerId);
                      return (
                        <div
                          key={t.id}
                          className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--chat-border)] bg-[var(--chat-surface)] p-3 backdrop-blur-md"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <div
                              className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${t.avatarBg} text-xs font-bold text-[#232234]`}
                            >
                              <AvatarContent
                                avatarUrl={t.avatarUrl}
                                name={t.name}
                                initials={t.initials}
                              />
                              {peerOnline && (
                                <span className="absolute right-0 bottom-0 h-3 w-3 rounded-full border-2 border-[var(--chat-bg)] bg-emerald-400" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-bold text-[var(--chat-text)]">
                                {t.name}
                              </p>
                              <p className="truncate text-xs text-[var(--chat-accent-soft)]">
                                {peerOnline ? "Online now" : "Offline"}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleCallClick("audio", t)}
                              aria-label={`Audio call ${t.name}`}
                              className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--chat-surface-strong)] text-[var(--chat-text)] transition hover:bg-[var(--chat-surface-hover)]"
                            >
                              <svg
                                aria-hidden="true"
                                viewBox="0 0 24 24"
                                className="h-4 w-4"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2.1"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              >
                                <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z" />
                              </svg>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCallClick("video", t)}
                              aria-label={`Video call ${t.name}`}
                              className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--chat-accent)] text-white transition hover:bg-[var(--chat-accent-hover)]"
                            >
                              <svg
                                aria-hidden="true"
                                viewBox="0 0 24 24"
                                className="h-4 w-4"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2.1"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              >
                                <polygon points="23 7 16 12 23 17 23 7" />
                                <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
                              </svg>
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              ) : filteredThreads.length === 0 ? (
                <div className="px-4 py-12 text-center text-sm text-[var(--chat-text-muted)]">
                  {activeTab === "archived" ? (
                    <>
                      <p>No archived chats yet.</p>
                      <p className="mt-1.5 text-xs text-[var(--chat-text-faint)]">
                        Press and hold or right-click any chat to archive it.
                      </p>
                    </>
                  ) : (
                    <>
                      <p>No conversations here yet.</p>
                      <button
                        type="button"
                        onClick={() => {
                          setNewChatError(null);
                          setNewChatOpen(true);
                        }}
                        className="mt-3 rounded-full bg-[var(--chat-accent)] px-4 py-1.5 text-xs font-semibold text-white"
                      >
                        Start a new chat
                      </button>
                    </>
                  )}
                </div>
              ) : (
                filteredThreads.map((thread) => {
                  const isSelected = activeThread?.id === thread.id;
                  const isPressing = pressingThreadId === thread.id;
                  const peerOnline =
                    !thread.isSelf &&
                    !blockedThreadIds.has(thread.id) &&
                    !thread.blockedByPeer &&
                    onlineUserIds.has(thread.peerId);
                  const peerTyping = Boolean(typingByThread[thread.id]);

                  return (
                    <button
                      key={thread.id}
                      type="button"
                      onClick={() => handleThreadRowClick(thread)}
                      onMouseDown={(e) => startThreadMousePress(thread, e)}
                      onMouseMove={handleThreadMouseMove}
                      onMouseUp={() => {
                        clearThreadLongPressTimer(false);
                        scheduleClearPressingThread(140);
                      }}
                      onMouseLeave={() => clearThreadLongPressTimer()}
                      onContextMenu={(e) => openThreadContextMenu(thread, e)}
                      onTouchStart={(e) => startThreadLongPress(thread, e)}
                      onTouchMove={handleThreadTouchMove}
                      onTouchEnd={() => {
                        clearThreadLongPressTimer(false);
                        scheduleClearPressingThread(180);
                      }}
                      onTouchCancel={() => clearThreadLongPressTimer()}
                      style={{ WebkitTouchCallout: "none" }}
                      className={`flex w-full select-none items-center gap-3 rounded-[20px] px-2.5 py-3 text-left transition duration-100 md:gap-3 md:rounded-[18px] md:px-2.5 md:py-2.5 ${isPressing
                        ? "scale-[0.985] bg-[var(--chat-surface-strong)]"
                        : isSelected
                          ? "md:bg-[var(--chat-surface-strong)]"
                          : "md:hover:bg-[var(--chat-surface)]"
                        }`}
                    >
                      <div
                        className={`relative flex h-[54px] w-[54px] shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${thread.avatarBg} text-[15px] font-bold text-[#232234] md:h-12 md:w-12 md:text-sm ${isPressing
                          ? "ring-[2.5px] ring-[var(--chat-panel-bg,#FFFFFF)]"
                          : isSelected
                            ? "md:ring-[2.5px] md:ring-[var(--chat-panel-bg,#FFFFFF)]"
                            : ""
                          }`}
                      >
                        <AvatarContent
                          avatarUrl={thread.avatarUrl}
                          name={thread.name}
                          initials={thread.initials}
                        />
                        {peerOnline && (
                          <span className="absolute right-0 bottom-0 h-3.5 w-3.5 rounded-full border-2 border-[var(--chat-panel-bg,#FFFFFF)] bg-[#36C575] md:h-3 md:w-3" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-[15.5px] font-bold text-[var(--chat-text)] md:text-sm">
                            {thread.name}
                          </span>
                          <span className="shrink-0 text-xs text-[var(--chat-text-faint)] md:text-[11px]">
                            {formatLocalThreadTime(
                              thread.lastMessageCreatedAt ?? thread.updatedAt,
                              thread.lastMessageTime
                            )}
                          </span>
                        </div>

                        <div className="mt-0.5 flex items-center justify-between gap-2">
                          <p
                            className={`flex min-w-0 items-center gap-1 truncate text-[13px] md:text-xs ${peerTyping
                              ? "font-semibold text-[var(--chat-accent-soft)]"
                              : thread.unreadCount > 0
                                ? "font-semibold text-[var(--chat-text)]"
                                : "text-[var(--chat-text-muted)]"
                              }`}
                          >
                            {!peerTyping &&
                              thread.lastMessageSenderIsMe &&
                              !thread.isSelf && (
                                <span
                                  className={`shrink-0 font-bold ${thread.lastMessageRead
                                    ? "text-[#28A8EA]"
                                    : "text-[var(--chat-text-faint)]"
                                    }`}
                                >
                                  {thread.lastMessageRead ||
                                    thread.lastMessageDelivered
                                    ? "✓✓"
                                    : "✓"}
                                </span>
                              )}
                            <span className="truncate">
                              {peerTyping ? "typing..." : thread.lastMessageText}
                            </span>
                          </p>

                          <div className="flex shrink-0 items-center gap-1.5">
                            {thread.pinnedText && (
                              <svg
                                aria-hidden="true"
                                viewBox="0 0 24 24"
                                className="h-3.5 w-3.5 text-[var(--chat-text-faint)]"
                                fill="currentColor"
                              >
                                <path d="M16 3H8v2l2 2v5l-2 2v2h3v5l1 1 1-1v-5h3v-2l-2-2V7l2-2V3z" />
                              </svg>
                            )}
                            {thread.unreadCount > 0 && (
                              <span className="flex h-5 min-w-[24px] items-center justify-center rounded-full bg-[var(--chat-accent)] px-2 text-[11px] font-bold text-white">
                                {thread.unreadCount}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {/* Desktop Floating "Hiee" AI Button inside Chats Page */}
            {!hieeAiOpen && (
              <button
                type="button"
                onClick={() => setHieeAiOpen(true)}
                aria-label="Chat with Hiee AI"
                title="Hiee AI"
                className="group absolute right-4 bottom-4 z-20 hidden h-13 w-13 items-center justify-center rounded-full border border-[var(--chat-border)] bg-[var(--chat-dock-bg)] shadow-[0_14px_30px_rgba(35,34,52,0.22)] ring-1 ring-[var(--chat-accent)]/20 backdrop-blur-xl transition hover:scale-105 active:scale-95 md:flex"
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-1 rounded-full bg-[var(--chat-surface-strong)]/45"
                />
                <HieeAiIcon className="relative h-8 w-8 transition-transform duration-300 group-hover:scale-105" />
              </button>
            )}

            {/* Mobile Floating Pill Dock (removed from inside Conversation List so it also works on People page) */}
          </section>

          {/* 3. Active Chat Area Card */}
          <section
            style={activeChatStyle}
            className={`relative flex h-full flex-1 flex-col overflow-hidden bg-[var(--chat-panel-bg,var(--chat-bg))] text-[var(--chat-text)] shadow-[0_12px_32px_rgba(35,34,52,0.06)] md:rounded-[26px] ${mobileShowChat && !showMobileProfileScreen ? "flex" : "hidden md:flex"
              }`}
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background: resolvedChatBackground,
              }}
            />

            {/* Serene Minimalist Skyline & Sun Backdrop (adapts to every Hiee! theme) */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 z-0 overflow-hidden"
            >
              <svg
                viewBox="0 0 900 220"
                preserveAspectRatio="none"
                className="h-44 w-full sm:h-52"
              >
                <circle
                  cx="655"
                  cy="94"
                  r="28"
                  fill="var(--chat-sun-color, #F3DB91)"
                  fillOpacity={appTheme.mode === "dark" ? "0.35" : "0.68"}
                />
                <g
                  fill="var(--chat-skyline-color, #9CB5B0)"
                  fillOpacity={appTheme.mode === "dark" ? "0.28" : "0.44"}
                >
                  <rect x="64" y="132" width="22" height="88" rx="2" />
                  <rect x="94" y="148" width="14" height="72" rx="2" />
                  <rect x="136" y="102" width="28" height="118" rx="2" />
                  <rect x="256" y="138" width="22" height="82" rx="2" />
                  <rect x="358" y="116" width="18" height="104" rx="2" />
                  <rect x="444" y="74" width="32" height="146" rx="2" />
                  <rect x="526" y="128" width="22" height="92" rx="2" />
                  <rect x="568" y="110" width="16" height="110" rx="2" />
                  <rect x="698" y="102" width="30" height="118" rx="2" />
                  <rect x="756" y="126" width="18" height="94" rx="2" />
                  <rect x="814" y="112" width="24" height="108" rx="2" />
                </g>
                {/* Soft layered wave + deep base behind composer */}
                <path
                  d="M0 176 C140 132, 280 138, 430 168 C580 196, 740 138, 900 162 L900 220 L0 220 Z"
                  fill="var(--chat-wave-color, #452F56)"
                  fillOpacity={appTheme.mode === "dark" ? "0.28" : "0.14"}
                />
                <path
                  d="M0 186 C180 164, 340 202, 520 180 C700 158, 810 180, 900 172 L900 220 L0 220 Z"
                  fill="var(--chat-wave-color, #452F56)"
                  fillOpacity="0.88"
                />
              </svg>
            </div>

            {activeThread ? (
              <>
                {/* Top Frosted Chat Header */}
                <header className="relative z-20 flex h-[70px] shrink-0 items-center justify-between gap-2 border-b border-[var(--chat-border)]/70 bg-[var(--chat-header-bg)] px-2.5 text-[var(--chat-text)] backdrop-blur-md sm:h-[76px] sm:px-6">
                  <div className="flex min-w-0 items-center gap-1.5 sm:gap-2.5">
                    {!showDesktopSidebar && (
                      <button
                        type="button"
                        onClick={() => setShowDesktopSidebar(true)}
                        aria-label="Open chats sidebar"
                        title="Show Chats sidebar"
                        className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--chat-header-btn-bg,var(--chat-surface))] text-[var(--chat-text)] shadow-[0_2px_8px_rgba(35,34,52,0.06)] transition hover:opacity-85 md:flex"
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
                          <rect x="3" y="3" width="18" height="18" rx="2" />
                          <line x1="9" y1="3" x2="9" y2="21" />
                        </svg>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setMobileShowChat(false)}
                      aria-label="Back to conversations"
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--chat-text)] transition hover:bg-[var(--chat-surface-hover)] md:hidden"
                    >
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 24 24"
                        className="h-5 w-5"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M15 18l-6-6 6-6" />
                      </svg>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setMobileProfileTarget("contact");
                        setDesktopProfileMode("contact");
                        setShowDesktopProfile(true);
                      }}
                      className="flex min-w-0 items-center gap-3 text-left"
                    >
                      <div
                        className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${activeThread.avatarBg} text-sm font-bold text-[#232234] ring-[3px] ring-[var(--chat-header-btn-bg,#FFFFFF)]`}
                      >
                        <AvatarContent
                          avatarUrl={activeThread.avatarUrl}
                          name={activeThread.name}
                          initials={activeThread.initials}
                        />
                        {isThreadPeerOnline && !activeThread.isSelf && (
                          <span className="absolute -right-0.5 -bottom-0.5 h-3 w-3 rounded-full border-2 border-[var(--chat-header-btn-bg,#FFFFFF)] bg-[#28C76F]" />
                        )}
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <h1 className="truncate text-sm font-bold text-[var(--chat-text)] sm:text-base">
                            {activeThread.name}
                          </h1>
                          {isActiveMuted && (
                            <span
                              title="Notifications muted"
                              className="rounded-full bg-[var(--chat-surface)] px-1.5 py-0.5 text-[10px] text-[var(--chat-text-muted)]"
                            >
                              Muted
                            </span>
                          )}
                        </div>
                        <p className="truncate text-xs text-[var(--chat-text-muted)]">
                          {isThreadPeerTyping
                            ? "typing..."
                            : activeThread.isSelf
                              ? activeThread.statusText
                              : isThreadPeerOnline
                                ? "online"
                                : (() => {
                                    const canShowLastSeen =
                                      showOnlineStatus &&
                                      privacySettings.lastSeenVis !== "Nobody" &&
                                      !blockedThreadIds.has(activeThread.id) &&
                                      !activeThread.blockedByPeer;
                                    const lastSeenLabel = canShowLastSeen
                                      ? formatLastSeen(
                                          lastSeenByPeerId[activeThread.peerId] ??
                                            activeThread.lastSeenAt
                                        )
                                      : null;
                                    return (
                                      lastSeenLabel ||
                                      activeThread.noteText ||
                                      `${activeThread.handle} · offline`
                                    );
                                  })()}
                        </p>
                      </div>
                    </button>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                    <button
                      type="button"
                      onClick={() => handleCallClick("video")}
                      aria-label="WebRTC video call"
                      title="Video Call (WebRTC)"
                      className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--chat-header-btn-bg,var(--chat-surface))] text-[var(--chat-text)] shadow-[0_2px_8px_rgba(35,34,52,0.06)] transition hover:opacity-85 sm:h-10 sm:w-10"
                    >
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 24 24"
                        className="h-4 w-4 sm:h-4.5 sm:w-4.5"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <polygon points="23 7 16 12 23 17 23 7" />
                        <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
                      </svg>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleCallClick("audio")}
                      aria-label="WebRTC audio call"
                      title="Audio Call (WebRTC)"
                      className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--chat-header-btn-bg,var(--chat-surface))] text-[var(--chat-text)] shadow-[0_2px_8px_rgba(35,34,52,0.06)] transition hover:opacity-85 sm:h-10 sm:w-10"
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
                        <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z" />
                      </svg>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setDesktopProfileMode("contact");
                        setShowDesktopProfile((prev) => !prev);
                      }}
                      aria-label="Toggle profile info panel"
                      className={`hidden h-10 w-10 items-center justify-center rounded-full shadow-[0_2px_8px_rgba(35,34,52,0.06)] transition md:flex ${showDesktopProfile
                        ? "bg-[var(--chat-surface-strong)] text-[var(--chat-text)]"
                        : "bg-[var(--chat-header-btn-bg,var(--chat-surface))] text-[var(--chat-text)] hover:opacity-85"
                        }`}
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
                        <circle cx="11" cy="11" r="8" />
                        <path d="m21 21-4.3-4.3" />
                      </svg>
                    </button>

                    <ChatInsideMenu
                      portalTarget={workspaceEl}
                      triggerClassName="h-9 w-9 bg-[var(--chat-header-btn-bg,var(--chat-surface))] text-[var(--chat-text)] shadow-[0_2px_8px_rgba(35,34,52,0.06)] hover:opacity-85 sm:h-10 sm:w-10"
                      contactName={activeThread.name}
                      isSelfChat={activeThread.isSelf}
                      isMuted={isActiveMuted}
                      isBlocked={isActiveBlocked}
                      isArchived={archivedThreadIds.has(activeThread.id)}
                      activeThemeId={activeThemeId}
                      onToggleArchive={() => toggleArchiveThread(activeThread.id)}
                      onClearChat={() =>
                        setThreadConfirmAction({
                          thread: activeThread,
                          mode: "clear",
                        })
                      }
                      onDeleteChat={() =>
                        setThreadConfirmAction({
                          thread: activeThread,
                          mode: "delete",
                        })
                      }
                      onViewContact={() => {
                        setMobileProfileTarget("contact");
                        setDesktopProfileMode("contact");
                        setShowDesktopProfile(true);
                      }}
                      onToggleMute={() => {
                        const id = activeThread.id;
                        setMutedThreadIds((prev) => {
                          const next = new Set(prev);
                          if (next.has(id)) next.delete(id);
                          else next.add(id);
                          return next;
                        });
                      }}
                      onToggleBlock={() => {
                        const id = activeThread.id;
                        if (blockedThreadIds.has(id)) {
                          void handleUnblockThread(id);
                        } else {
                          void handleBlockThread(id);
                        }
                      }}
                      onSelectTheme={(themeId) => {
                        setThemeByThread((prev) => ({
                          ...prev,
                          [activeThread.id]: themeId,
                        }));
                      }}
                      onReportSubmit={async ({
                        reason,
                        details,
                        blockAndClear,
                      }) => {
                        const threadId = activeThread.id;
                        const targetUserId = activeThread.peerId;
                        const targetName = activeThread.name;
                        const res = await fetch("/api/chat/report", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({
                            targetUserId,
                            conversationId: threadId,
                            reason,
                            details,
                            blockAndClear,
                          }),
                        });
                        if (!res.ok) {
                          const data = (await res
                            .json()
                            .catch(() => ({}))) as { error?: string };
                          setSendError(
                            data.error || "Could not submit report."
                          );
                          return;
                        }
                        if (blockAndClear) {
                          setBlockedThreadIds((prev) => {
                            const next = new Set(prev);
                            next.add(threadId);
                            return next;
                          });
                          setMessagesByThread((prev) => ({
                            ...prev,
                            [threadId]: [],
                          }));
                        }
                        void refreshThreads();
                        void loadStatuses();
                        setChatNotice(
                          blockAndClear
                            ? `Reported & blocked ${targetName}. Chat cleared.`
                            : `Reported ${targetName} (${reason}). Thank you for keeping Hiee! safe.`
                        );
                      }}
                    />
                  </div>
                </header>

                {chatNotice && (
                  <div className="relative z-10 flex items-center justify-between border-b border-[var(--chat-border)] bg-[var(--chat-notice-bg)] px-4 py-2 text-xs text-[var(--chat-notice-text)]">
                    <span>{chatNotice}</span>
                    <button
                      type="button"
                      onClick={() => setChatNotice(null)}
                      className="font-bold hover:underline"
                    >
                      Dismiss
                    </button>
                  </div>
                )}

                {webrtc.callError && (
                  <div className="relative z-10 flex items-center justify-between border-b border-red-400/20 bg-red-950/70 px-4 py-2 text-xs text-red-200">
                    <span>{webrtc.callError}</span>
                    <button
                      type="button"
                      onClick={webrtc.clearCallError}
                      className="font-bold hover:underline"
                    >
                      Dismiss
                    </button>
                  </div>
                )}

                {/* Pinned Message Bar */}
                {activeThread.pinnedText && (
                  <div className="relative z-10 flex items-center justify-between gap-3 border-b border-[var(--chat-border)] bg-[var(--chat-surface)] px-4 py-2 text-xs backdrop-blur-md">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="h-6 w-0.5 shrink-0 rounded-full bg-[var(--chat-accent-soft)]" />
                      <div className="min-w-0">
                        <p className="font-bold text-[var(--chat-accent-tint)]">
                          Pinned Message
                        </p>
                        <p className="truncate text-[var(--chat-text-muted)]">
                          {activeThread.pinnedText}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handlePin(null)}
                      aria-label="Unpin message"
                      className="shrink-0 text-[var(--chat-text-muted)] transition hover:text-[var(--chat-text)]"
                    >
                      ✕
                    </button>
                  </div>
                )}

                {/* Bookmarked filter indicator */}
                {showBookmarkedOnly && (
                  <div className="relative z-10 flex items-center justify-between border-b border-[var(--chat-border)] bg-[var(--chat-notice-bg)] px-4 py-2 text-xs text-[var(--chat-notice-text)]">
                    <span>Showing bookmarked messages</span>
                    <button
                      type="button"
                      onClick={() => setShowBookmarkedOnly(false)}
                      className="font-bold underline"
                    >
                      Show all
                    </button>
                  </div>
                )}

                {/* Message Feed */}
                <div
                  ref={messagesContainerRef}
                  onScroll={(e) => {
                    const el = e.currentTarget;
                    isNearBottomRef.current =
                      el.scrollHeight - el.scrollTop - el.clientHeight < 120;
                  }}
                  onClick={() => {
                    if (actionMsgId) setActionMsgId(null);
                    if (emojiMenuOpen) setEmojiMenuOpen(false);
                  }}
                  className="relative z-10 flex min-h-0 flex-1 flex-col overflow-y-auto px-3.5 pt-3 pb-1.5 sm:px-6 sm:pt-4 sm:pb-2"
                >
                  <div className="flex w-full flex-col gap-3">

                    {loadingThread && displayedMessages.length === 0 ? (
                      <div className="py-10 text-center text-xs text-[var(--chat-text-muted)]">
                        Loading messages...
                      </div>
                    ) : displayedMessages.length === 0 ? (
                      <div className="py-12 text-center text-sm text-[var(--chat-text-muted)]">
                        Say hi to{" "}
                        <span className="font-semibold text-[var(--chat-accent-soft)]">
                          {activeThread.name}
                        </span>{" "}
                        to start chatting!
                      </div>
                    ) : (
                      displayedMessages.map((msg) => {
                        const isMe = msg.sender === "me";
                        const showActionBar = actionMsgId === msg.id;
                        const isDeleted = Boolean(msg.deletedForEveryone);
                        const isMediaMsg = Boolean(
                          msg.attachmentUrl || msg.attachmentLabel
                        );
                        const canEditText = isMe && !isDeleted && !isMediaMsg;
                        const canDeleteEveryone = isMe && !isDeleted;
                        const canSwipeReply =
                          !isDeleted && !msg.id.startsWith("temp_");
                        const canInteractMsg = !msg.id.startsWith("temp_");
                        const isSwipingThis = swipeReply?.msgId === msg.id;
                        const swipeOffset = isSwipingThis
                          ? swipeReply.offset
                          : 0;
                        const swipeReady = Math.abs(swipeOffset) >= 44;

                        return (
                          <div
                            key={msg.id}
                            onContextMenu={
                              canInteractMsg
                                ? (e) => openMessageContextMenu(msg, e)
                                : undefined
                            }
                            onTouchStart={
                              canInteractMsg
                                ? (e) => {
                                  if (e.touches.length !== 1) return;
                                  composerFocusedOnTapRef.current =
                                    typeof document !== "undefined" &&
                                    document.activeElement ===
                                    messageInputRef.current;
                                  const targetEl = e.target as HTMLElement | null;
                                  if (
                                    targetEl?.closest(
                                      "video, audio, input, textarea"
                                    )
                                  ) {
                                    return;
                                  }
                                  startMessageLongPress(msg, e);
                                  if (!canSwipeReply) return;
                                  const t = e.touches[0];
                                  msgSwipeRef.current = {
                                    msgId: msg.id,
                                    startX: t.clientX,
                                    startY: t.clientY,
                                    locked: null,
                                    triggered: false,
                                    offset: 0,
                                  };
                                }
                                : undefined
                            }
                            onTouchMove={
                              canInteractMsg
                                ? (e) => {
                                  handleMessageTouchMoveForLongPress(e);
                                  if (!canSwipeReply) return;
                                  const s = msgSwipeRef.current;
                                  if (!s || s.msgId !== msg.id) return;
                                  if (e.touches.length !== 1) return;
                                  const t = e.touches[0];
                                  const dx = t.clientX - s.startX;
                                  const dy = t.clientY - s.startY;
                                  if (!s.locked) {
                                    if (
                                      Math.abs(dx) < 8 &&
                                      Math.abs(dy) < 8
                                    ) {
                                      return;
                                    }
                                    s.locked =
                                      Math.abs(dy) >= Math.abs(dx)
                                        ? "v"
                                        : "h";
                                  }
                                  if (s.locked !== "h") return;
                                  const clamped = Math.max(
                                    -64,
                                    Math.min(64, dx)
                                  );
                                  s.offset = clamped;
                                  if (
                                    Math.abs(clamped) >= 44 &&
                                    !s.triggered
                                  ) {
                                    s.triggered = true;
                                    if (typeof navigator !== "undefined") {
                                      navigator.vibrate?.(12);
                                    }
                                  }
                                  setSwipeReply({
                                    msgId: msg.id,
                                    offset: clamped,
                                  });
                                }
                                : undefined
                            }
                            onTouchEnd={
                              canInteractMsg
                                ? (e) => {
                                  clearMsgLongPressTimer();
                                  const s = msgSwipeRef.current;
                                  const wasHorizontal =
                                    Boolean(s && s.msgId === msg.id && s.locked === "h");
                                  const finalOffset =
                                    s && s.msgId === msg.id ? s.offset : 0;
                                  msgSwipeRef.current = null;
                                  setSwipeReply(null);
                                  if (msgLongPressFiredRef.current) {
                                    e.preventDefault();
                                    suppressBubbleClickRef.current = true;
                                    setTimeout(() => {
                                      suppressBubbleClickRef.current = false;
                                      msgLongPressFiredRef.current = false;
                                    }, 220);
                                    return;
                                  }
                                  if (wasHorizontal) {
                                    e.preventDefault();
                                    suppressBubbleClickRef.current = true;
                                    setTimeout(() => {
                                      suppressBubbleClickRef.current = false;
                                    }, 180);
                                    if (
                                      canSwipeReply &&
                                      Math.abs(finalOffset) >= 44
                                    ) {
                                      triggerReplyToMessage(msg);
                                    }
                                  }
                                }
                                : undefined
                            }
                            onTouchCancel={
                              canInteractMsg
                                ? () => {
                                  clearMsgLongPressTimer();
                                  msgSwipeRef.current = null;
                                  setSwipeReply(null);
                                }
                                : undefined
                            }
                            style={{ WebkitTouchCallout: "none" }}
                            className={`group relative flex touch-pan-y items-end gap-2 ${isMe ? "justify-end" : "justify-start"
                              }`}
                          >
                            {isSwipingThis && Math.abs(swipeOffset) > 10 && (
                              <div
                                aria-hidden="true"
                                className={`pointer-events-none absolute top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border shadow-sm transition-transform ${swipeOffset > 0 ? "left-1" : "right-1"
                                  } ${swipeReady
                                    ? "scale-110 border-[var(--chat-accent)] bg-[var(--chat-accent)] text-white"
                                    : "scale-95 border-[var(--chat-border)] bg-[var(--chat-surface-strong)] text-[var(--chat-accent-soft)]"
                                  }`}
                              >
                                <svg
                                  viewBox="0 0 24 24"
                                  className="h-4 w-4"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="2.2"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                >
                                  <polyline points="9 17 4 12 9 7" />
                                  <path d="M20 18v-2a4 4 0 0 0-4-4H4" />
                                </svg>
                              </div>
                            )}
                            {!isMe && (
                              <div
                                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${activeThread.avatarBg} text-[11px] font-bold text-[#232234] shadow-xs`}
                              >
                                <AvatarContent
                                  avatarUrl={activeThread.avatarUrl}
                                  name={activeThread.name}
                                  initials={activeThread.initials}
                                />
                              </div>
                            )}

                            {isMe && !msg.id.startsWith("temp_") && (
                              <div className="hidden items-center gap-1 opacity-0 transition group-hover:opacity-100 sm:flex">
                                {!isDeleted && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => triggerReplyToMessage(msg)}
                                      title="Reply"
                                      className="flex h-7 w-7 items-center justify-center rounded-full border border-[var(--chat-border)] bg-[var(--chat-surface)] text-xs text-[var(--chat-text-muted)] backdrop-blur-md hover:bg-[var(--chat-surface-hover)] hover:text-[var(--chat-text)]"
                                    >
                                      <svg
                                        aria-hidden="true"
                                        viewBox="0 0 24 24"
                                        className="h-3.5 w-3.5"
                                        fill="none"
                                        stroke="currentColor"
                                        strokeWidth="2"
                                      >
                                        <polyline points="9 17 4 12 9 7" />
                                        <path d="M20 18v-2a4 4 0 0 0-4-4H4" />
                                      </svg>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setReactingMsgId(
                                          reactingMsgId === msg.id ? null : msg.id
                                        )
                                      }
                                      title="React"
                                      className="flex h-7 w-7 items-center justify-center rounded-full border border-[var(--chat-border)] bg-[var(--chat-surface)] text-xs text-[var(--chat-text-muted)] backdrop-blur-md hover:bg-[var(--chat-surface-hover)] hover:text-[var(--chat-text)]"
                                    >
                                      <svg
                                        aria-hidden="true"
                                        viewBox="0 0 24 24"
                                        className="h-3.5 w-3.5"
                                        fill="none"
                                        stroke="currentColor"
                                        strokeWidth="2"
                                      >
                                        <circle cx="12" cy="12" r="10" />
                                        <path d="M8 14s1.5 2 4 2 4-2 4-2" />
                                        <line x1="9" y1="9" x2="9.01" y2="9" />
                                        <line x1="15" y1="9" x2="15.01" y2="9" />
                                      </svg>
                                    </button>
                                    {canEditText && (
                                      <button
                                        type="button"
                                        onClick={() => startEditMessage(msg)}
                                        title="Edit text message"
                                        className="flex h-7 w-7 items-center justify-center rounded-full border border-[var(--chat-border)] bg-[var(--chat-surface)] text-xs text-[var(--chat-text-muted)] backdrop-blur-md hover:bg-[var(--chat-surface-hover)] hover:text-[var(--chat-text)]"
                                      >
                                        <svg
                                          aria-hidden="true"
                                          viewBox="0 0 24 24"
                                          className="h-3.5 w-3.5"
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
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => void handlePin(msg.id)}
                                      title="Pin"
                                      className="flex h-7 w-7 items-center justify-center rounded-full border border-[var(--chat-border)] bg-[var(--chat-surface)] text-xs text-[var(--chat-text-muted)] backdrop-blur-md hover:bg-[var(--chat-surface-hover)] hover:text-[var(--chat-text)]"
                                    >
                                      <svg
                                        aria-hidden="true"
                                        viewBox="0 0 24 24"
                                        className="h-3.5 w-3.5"
                                        fill="currentColor"
                                      >
                                        <path d="M16 3H8v2l2 2v5l-2 2v2h3v5l1 1 1-1v-5h3v-2l-2-2V7l2-2V3z" />
                                      </svg>
                                    </button>
                                  </>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setActionMsgId(null);
                                    setDeleteTargetMsg(msg);
                                  }}
                                  title={
                                    canDeleteEveryone
                                      ? "Delete for me / Delete for everyone"
                                      : "Delete for me"
                                  }
                                  className="flex h-7 w-7 items-center justify-center rounded-full border border-[var(--chat-border)] bg-[var(--chat-surface)] text-xs text-[#E5484D] backdrop-blur-md hover:bg-red-500/15"
                                >
                                  <svg
                                    aria-hidden="true"
                                    viewBox="0 0 24 24"
                                    className="h-3.5 w-3.5"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="2"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                  >
                                    <polyline points="3 6 5 6 21 6" />
                                    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                                    <path d="M10 11v6" />
                                    <path d="M14 11v6" />
                                  </svg>
                                </button>
                              </div>
                            )}

                            <div
                              style={
                                isSwipingThis
                                  ? { transform: `translateX(${swipeOffset}px)` }
                                  : undefined
                              }
                              className={`relative max-w-[82%] sm:max-w-[70%] ${isSwipingThis
                                ? ""
                                : "transition-transform duration-150"
                                }`}
                            >
                              {reactingMsgId === msg.id && !isDeleted && (
                                <div
                                  className={`absolute -top-10 z-20 flex items-center gap-1 rounded-full border border-[var(--chat-border)] bg-[var(--chat-popover-bg)] px-2.5 py-1 shadow-xl backdrop-blur-md ${isMe ? "right-0" : "left-0"
                                    }`}
                                >
                                  {QUICK_EMOJIS.map((emoji) => (
                                    <button
                                      key={emoji}
                                      type="button"
                                      onClick={() =>
                                        void handleToggleReaction(msg.id, emoji)
                                      }
                                      className="rounded-full p-1 text-sm transition hover:scale-125"
                                    >
                                      {emoji}
                                    </button>
                                  ))}
                                </div>
                              )}

                              {msg.replyTo && !isDeleted && (
                                <div className="mb-1 rounded-xl border-l-2 border-[var(--chat-accent-soft)] bg-[var(--chat-surface)] px-3 py-1.5 text-[11px] text-[var(--chat-text)] backdrop-blur-xs">
                                  <p className="font-bold">
                                    Replying to {msg.replyTo.senderName}
                                  </p>
                                  <p className="truncate opacity-80">
                                    {msg.replyTo.text}
                                  </p>
                                </div>
                              )}

                              {!isDeleted &&
                                msg.attachmentType &&
                                msg.attachmentType !== "audio" &&
                                (msg.attachmentUrl || msg.attachmentLabel) &&
                                mediaVisible ? (
                                <div
                                  onMouseDown={(e) => {
                                    if (
                                      typeof document !== "undefined" &&
                                      document.activeElement ===
                                      messageInputRef.current
                                    ) {
                                      e.preventDefault();
                                    }
                                  }}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (
                                      suppressBubbleClickRef.current ||
                                      msgLongPressFiredRef.current
                                    ) {
                                      msgLongPressFiredRef.current = false;
                                      return;
                                    }
                                    setActionMsgId(showActionBar ? null : msg.id);
                                    if (composerFocusedOnTapRef.current) {
                                      composerFocusedOnTapRef.current = false;
                                      focusMessageInput();
                                    }
                                  }}
                                  onDoubleClick={() => {
                                    void handleToggleReaction(msg.id, "❤️");
                                  }}
                                  style={{
                                    background: isMe
                                      ? "var(--chat-bubble-me-bg)"
                                      : "var(--chat-bubble-them-bg)",
                                    color: isMe
                                      ? "var(--chat-bubble-me-text)"
                                      : "var(--chat-bubble-them-text)",
                                  }}
                                  className={`cursor-pointer overflow-hidden rounded-[22px] p-2 shadow-[0_8px_24px_rgba(35,34,52,0.08)] ${isMe
                                    ? "rounded-br-[6px]"
                                    : "rounded-bl-[6px]"
                                    }`}
                                >
                                  {msg.attachmentType === "image" &&
                                    msg.attachmentUrl ? (
                                    msg.sender === "me" ||
                                      downloadedMediaIds.has(msg.id) ||
                                      shouldAutoDownloadMedia(
                                        chatSettings.autoDownloadPhotos
                                      ) ? (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          if (
                                            suppressBubbleClickRef.current ||
                                            msgLongPressFiredRef.current
                                          ) {
                                            msgLongPressFiredRef.current = false;
                                            return;
                                          }
                                          setLightboxImageUrl(
                                            msg.attachmentUrl ?? null
                                          );
                                        }}
                                        className="block w-full overflow-hidden rounded-[15px] transition hover:opacity-95"
                                      >
                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                        <img
                                          src={msg.attachmentUrl}
                                          alt={msg.attachmentLabel || "Photo"}
                                          className="max-h-72 w-full max-w-[290px] object-cover"
                                        />
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setDownloadedMediaIds((prev) => {
                                            const next = new Set(prev);
                                            next.add(msg.id);
                                            return next;
                                          });
                                        }}
                                        className="flex min-w-[210px] items-center gap-3 rounded-[15px] bg-black/10 px-3.5 py-3 text-left transition hover:bg-black/15"
                                      >
                                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-black/15">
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
                                            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                                            <polyline points="7 10 12 15 17 10" />
                                            <line x1="12" y1="15" x2="12" y2="3" />
                                          </svg>
                                        </span>
                                        <div className="min-w-0 flex-1">
                                          <p className="truncate text-xs font-bold">
                                            {msg.attachmentLabel || "Photo"}
                                          </p>
                                          <p className="text-[11px] opacity-75">
                                            Tap to download
                                            {formatAttachmentBytes(
                                              msg.attachmentSize
                                            )
                                              ? ` · ${formatAttachmentBytes(
                                                msg.attachmentSize
                                              )}`
                                              : ""}
                                          </p>
                                        </div>
                                      </button>
                                    )
                                  ) : msg.attachmentType === "video" &&
                                    msg.attachmentUrl ? (
                                    msg.sender === "me" ||
                                      downloadedMediaIds.has(msg.id) ||
                                      shouldAutoDownloadMedia(
                                        chatSettings.autoDownloadVideos
                                      ) ? (
                                      <div
                                        onClick={(e) => e.stopPropagation()}
                                        className="overflow-hidden rounded-[15px] bg-black"
                                      >
                                        <video
                                          src={msg.attachmentUrl}
                                          controls
                                          playsInline
                                          preload="metadata"
                                          className="max-h-72 w-full max-w-[300px]"
                                        />
                                      </div>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setDownloadedMediaIds((prev) => {
                                            const next = new Set(prev);
                                            next.add(msg.id);
                                            return next;
                                          });
                                        }}
                                        className="flex min-w-[210px] items-center gap-3 rounded-[15px] bg-black/10 px-3.5 py-3 text-left transition hover:bg-black/15"
                                      >
                                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-black/15">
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
                                            <polygon points="5 3 19 12 5 21 5 3" />
                                          </svg>
                                        </span>
                                        <div className="min-w-0 flex-1">
                                          <p className="truncate text-xs font-bold">
                                            {msg.attachmentLabel || "Video"}
                                          </p>
                                          <p className="text-[11px] opacity-75">
                                            Tap to load video
                                            {formatAttachmentBytes(
                                              msg.attachmentSize
                                            )
                                              ? ` · ${formatAttachmentBytes(
                                                msg.attachmentSize
                                              )}`
                                              : ""}
                                          </p>
                                        </div>
                                      </button>
                                    )
                                  ) : msg.attachmentType === "file" &&
                                    msg.attachmentUrl ? (
                                    <DocumentAttachmentCard
                                      url={msg.attachmentUrl}
                                      label={msg.attachmentLabel}
                                      size={msg.attachmentSize}
                                      isMe={isMe}
                                      onOpenDocument={(doc) =>
                                        setViewingDocument(doc)
                                      }
                                    />
                                  ) : (
                                    <div className="rounded-[15px] bg-black/5 px-3 py-2 text-xs font-semibold">
                                      {msg.attachmentLabel}
                                    </div>
                                  )}

                                  {msg.text &&
                                    msg.text !== "📷 Photo" &&
                                    msg.text !== "🎥 Video" &&
                                    msg.text !== "📎 Shared an attachment" && (
                                      <p className="mt-2 px-1.5 text-sm leading-relaxed whitespace-pre-wrap break-words">
                                        {msg.text}
                                      </p>
                                    )}

                                  <div
                                    style={{
                                      color: isMe
                                        ? "var(--chat-bubble-me-muted)"
                                        : "var(--chat-bubble-them-muted)",
                                    }}
                                    className="mt-1.5 flex items-center justify-end gap-1.5 px-1 text-[10px]"
                                  >
                                    {msg.edited && (
                                      <span className="italic opacity-85">
                                        Edited
                                      </span>
                                    )}
                                    <span>
                                      {formatLocalMessageTime(
                                        msg.createdAt,
                                        msg.time
                                      )}
                                    </span>
                                    {isMe && (
                                      <span
                                        className={`font-bold ${msg.read ? "text-[#53BDEB]" : "opacity-75"
                                          }`}
                                      >
                                        {!msg.id.startsWith("temp_") &&
                                          (msg.read || msg.delivered)
                                          ? "✓✓"
                                          : "✓"}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              ) : (
                                <div
                                  onMouseDown={(e) => {
                                    if (
                                      typeof document !== "undefined" &&
                                      document.activeElement ===
                                      messageInputRef.current
                                    ) {
                                      e.preventDefault();
                                    }
                                  }}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (
                                      suppressBubbleClickRef.current ||
                                      msgLongPressFiredRef.current
                                    ) {
                                      msgLongPressFiredRef.current = false;
                                      return;
                                    }
                                    setActionMsgId(showActionBar ? null : msg.id);
                                    if (composerFocusedOnTapRef.current) {
                                      composerFocusedOnTapRef.current = false;
                                      focusMessageInput();
                                    }
                                  }}
                                  onDoubleClick={() => {
                                    if (!isDeleted) {
                                      void handleToggleReaction(msg.id, "❤️");
                                    }
                                  }}
                                  style={{
                                    background: isMe
                                      ? "var(--chat-bubble-me-bg)"
                                      : "var(--chat-bubble-them-bg)",
                                    color: isMe
                                      ? "var(--chat-bubble-me-text)"
                                      : "var(--chat-bubble-them-text)",
                                  }}
                                  className={`cursor-pointer leading-relaxed ${chatTextSize === "Large"
                                    ? "text-base"
                                    : chatTextSize === "Medium"
                                      ? "text-[15px]"
                                      : "text-sm"
                                    } ${bubbleStyle === "Compact"
                                      ? "rounded-xl px-3.5 py-2"
                                      : bubbleStyle === "Pill"
                                        ? "rounded-[26px] px-4.5 py-2.5"
                                        : "rounded-[22px] px-4 py-2.5"
                                    } ${isMe
                                      ? "rounded-br-[6px] shadow-[0_6px_18px_rgba(74,98,152,0.22)]"
                                      : "rounded-bl-[6px] shadow-[0_6px_18px_rgba(35,34,52,0.08)]"
                                    }`}
                                >
                                  {isDeleted ? (
                                    <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-1">
                                      <p className="flex items-center gap-1.5 text-xs italic opacity-75">
                                        <span aria-hidden="true">🚫</span>
                                        <span>This message was deleted</span>
                                      </p>
                                      <span
                                        style={{
                                          color: isMe
                                            ? "var(--chat-bubble-me-muted)"
                                            : "var(--chat-bubble-them-muted)",
                                        }}
                                        className="ml-auto text-[10px]"
                                      >
                                        {formatLocalMessageTime(
                                          msg.createdAt,
                                          msg.time
                                        )}
                                      </span>
                                    </div>
                                  ) : msg.attachmentType === "audio" &&
                                    msg.attachmentUrl ? (
                                    <div>
                                      <VoiceMessagePlayer
                                        src={msg.attachmentUrl}
                                        durationSeconds={msg.attachmentDuration}
                                        isMe={isMe}
                                      />
                                      <div
                                        style={{
                                          color: isMe
                                            ? "var(--chat-bubble-me-muted)"
                                            : "var(--chat-bubble-them-muted)",
                                        }}
                                        className="mt-1 flex items-center justify-end gap-1.5 text-[10px]"
                                      >
                                        <span>
                                          {formatLocalMessageTime(
                                            msg.createdAt,
                                            msg.time
                                          )}
                                        </span>
                                        {isMe && (
                                          <span
                                            className={`font-bold ${msg.read
                                              ? "text-[#53BDEB]"
                                              : "opacity-80"
                                              }`}
                                          >
                                            {!msg.id.startsWith("temp_") &&
                                              (msg.read || msg.delivered)
                                              ? "✓✓"
                                              : "✓"}
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  ) : (
                                    <div>
                                      <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-0.5">
                                        {(() => {
                                          const emojiCount =
                                            appearanceSettings.largeEmoji
                                              ? countShortEmojiOnly(msg.text)
                                              : 0;
                                          if (emojiCount > 0) {
                                            return (
                                              <p
                                                className={
                                                  emojiCount === 1
                                                    ? "text-4xl leading-tight"
                                                    : "text-3xl leading-tight"
                                                }
                                              >
                                                {msg.text.trim()}
                                              </p>
                                            );
                                          }
                                          const segments = splitTextWithUrls(
                                            msg.text
                                          );
                                          return (
                                            <p className="whitespace-pre-wrap break-words">
                                              {segments.map((seg, idx) =>
                                                seg.type === "url" ? (
                                                  <a
                                                    key={`${seg.value}-${idx}`}
                                                    href={seg.value}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    onClick={(e) =>
                                                      e.stopPropagation()
                                                    }
                                                    className="underline decoration-current/60 underline-offset-2 hover:opacity-80"
                                                  >
                                                    {seg.value}
                                                  </a>
                                                ) : (
                                                  <span key={idx}>
                                                    {seg.value}
                                                  </span>
                                                )
                                              )}
                                            </p>
                                          );
                                        })()}
                                        <span
                                          style={{
                                            color: isMe
                                              ? "var(--chat-bubble-me-muted)"
                                              : "var(--chat-bubble-them-muted)",
                                          }}
                                          className="ml-auto inline-flex shrink-0 items-center gap-1 text-[10px] leading-none"
                                        >
                                          {msg.edited && (
                                            <span className="italic opacity-85">
                                              Edited
                                            </span>
                                          )}
                                          <span>
                                            {formatLocalMessageTime(
                                              msg.createdAt,
                                              msg.time
                                            )}
                                          </span>
                                          {isMe && (
                                            <span
                                              className={`font-bold ${msg.read
                                                ? "text-[#53BDEB]"
                                                : "opacity-75"
                                                }`}
                                            >
                                              {!msg.id.startsWith("temp_") &&
                                                (msg.read || msg.delivered)
                                                ? "✓✓"
                                                : "✓"}
                                            </span>
                                          )}
                                        </span>
                                      </div>

                                      {appearanceSettings.showLinkPreviews &&
                                        (() => {
                                          const link =
                                            extractFirstMessageLink(msg.text);
                                          if (!link) return null;
                                          return (
                                            <a
                                              href={link.url}
                                              target="_blank"
                                              rel="noopener noreferrer"
                                              onClick={(e) =>
                                                e.stopPropagation()
                                              }
                                              className="mt-2 flex items-center gap-2.5 rounded-xl border border-current/15 bg-black/10 px-3 py-2 text-left transition hover:bg-black/15"
                                            >
                                              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-black/15">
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
                                                  <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                                                  <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
                                                </svg>
                                              </span>
                                              <div className="min-w-0 flex-1">
                                                <p className="truncate text-xs font-bold">
                                                  {link.hostname}
                                                </p>
                                                <p className="truncate text-[11px] opacity-75">
                                                  {link.pathname || link.url}
                                                </p>
                                              </div>
                                              <span className="shrink-0 text-[11px] font-semibold opacity-80">
                                                ↗
                                              </span>
                                            </a>
                                          );
                                        })()}
                                    </div>
                                  )}
                                </div>
                              )}

                              {!isDeleted && msg.reactions.length > 0 && (
                                <div
                                  className={`mt-1 flex flex-wrap gap-1 ${isMe ? "justify-end" : "justify-start"
                                    }`}
                                >
                                  {msg.reactions.map((r) => (
                                    <button
                                      key={r.emoji}
                                      type="button"
                                      onClick={() =>
                                        void handleToggleReaction(msg.id, r.emoji)
                                      }
                                      className={`rounded-full border px-2 py-0.5 text-xs backdrop-blur-md transition hover:scale-105 ${r.reactedByMe
                                        ? "border-[var(--chat-accent-soft)] bg-[var(--chat-surface-strong)] text-[var(--chat-text)]"
                                        : "border-[var(--chat-border)] bg-[var(--chat-surface)] text-[var(--chat-text)]"
                                        }`}
                                    >
                                      {r.emoji} {r.count > 1 ? r.count : ""}
                                    </button>
                                  ))}
                                </div>
                              )}

                              {showActionBar && !msg.id.startsWith("temp_") && (
                                <div
                                  onMouseDown={(e) => e.preventDefault()}
                                  onClick={(e) => e.stopPropagation()}
                                  className={`auth-fade-up mt-1 flex flex-wrap items-center gap-1 rounded-full border border-[var(--chat-border)]/60 bg-transparent px-2 py-0.5 text-[var(--chat-text)] shadow-sm backdrop-blur-md ${isMe ? "ml-auto w-fit" : "w-fit"
                                    }`}
                                >
                                  {isMe ? (
                                    <>
                                      {canEditText && (
                                        <KeepFocusButton
                                          onTap={() => startEditMessage(msg)}
                                          className="rounded-full px-1.5 py-0.5 text-[11px] font-semibold text-[var(--chat-text)] transition hover:bg-[var(--chat-surface-hover)]"
                                        >
                                          Edit
                                        </KeepFocusButton>
                                      )}
                                      {!isDeleted && (
                                        <KeepFocusButton
                                          disabled={deletingMsg}
                                          onTap={() =>
                                            void deleteMessageByTarget(
                                              msg,
                                              "everyone"
                                            )
                                          }
                                          className="rounded-full px-1.5 py-0.5 text-[11px] font-semibold text-[#E5484D] transition hover:bg-red-500/12 disabled:opacity-50"
                                        >
                                          Delete for everyone
                                        </KeepFocusButton>
                                      )}
                                      <KeepFocusButton
                                        disabled={deletingMsg}
                                        onTap={() =>
                                          void deleteMessageByTarget(msg, "me")
                                        }
                                        className="rounded-full px-1.5 py-0.5 text-[11px] font-semibold text-[#E5484D] transition hover:bg-red-500/12 disabled:opacity-50"
                                      >
                                        Delete
                                      </KeepFocusButton>
                                    </>
                                  ) : (
                                    <>
                                      {!isDeleted && (
                                        <>
                                          {QUICK_EMOJIS.map((emoji) => (
                                            <KeepFocusButton
                                              key={emoji}
                                              onTap={() =>
                                                void handleToggleReaction(
                                                  msg.id,
                                                  emoji
                                                )
                                              }
                                              className="rounded-full p-0.5 text-xs leading-none transition hover:scale-125"
                                            >
                                              {emoji}
                                            </KeepFocusButton>
                                          ))}
                                          <span className="h-3 w-px bg-[var(--chat-border)]/70" />
                                        </>
                                      )}
                                      <KeepFocusButton
                                        disabled={deletingMsg}
                                        onTap={() =>
                                          void deleteMessageByTarget(msg, "me")
                                        }
                                        className="rounded-full px-1.5 py-0.5 text-[11px] font-semibold text-[#E5484D] transition hover:bg-red-500/12 disabled:opacity-50"
                                      >
                                        Delete
                                      </KeepFocusButton>
                                    </>
                                  )}
                                </div>
                              )}
                            </div>

                            {!isMe && !msg.id.startsWith("temp_") && (
                              <div className="hidden items-center gap-1 opacity-0 transition group-hover:opacity-100 sm:flex">
                                {!isDeleted && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => triggerReplyToMessage(msg)}
                                      title="Reply"
                                      className="flex h-7 w-7 items-center justify-center rounded-full border border-[var(--chat-border)] bg-[var(--chat-surface)] text-xs text-[var(--chat-text-muted)] backdrop-blur-md hover:bg-[var(--chat-surface-hover)] hover:text-[var(--chat-text)]"
                                    >
                                      <svg
                                        aria-hidden="true"
                                        viewBox="0 0 24 24"
                                        className="h-3.5 w-3.5"
                                        fill="none"
                                        stroke="currentColor"
                                        strokeWidth="2"
                                      >
                                        <polyline points="9 17 4 12 9 7" />
                                        <path d="M20 18v-2a4 4 0 0 0-4-4H4" />
                                      </svg>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setReactingMsgId(
                                          reactingMsgId === msg.id ? null : msg.id
                                        )
                                      }
                                      title="React"
                                      className="flex h-7 w-7 items-center justify-center rounded-full border border-[var(--chat-border)] bg-[var(--chat-surface)] text-xs text-[var(--chat-text-muted)] backdrop-blur-md hover:bg-[var(--chat-surface-hover)] hover:text-[var(--chat-text)]"
                                    >
                                      <svg
                                        aria-hidden="true"
                                        viewBox="0 0 24 24"
                                        className="h-3.5 w-3.5"
                                        fill="none"
                                        stroke="currentColor"
                                        strokeWidth="2"
                                      >
                                        <circle cx="12" cy="12" r="10" />
                                        <path d="M8 14s1.5 2 4 2 4-2 4-2" />
                                        <line x1="9" y1="9" x2="9.01" y2="9" />
                                        <line x1="15" y1="9" x2="15.01" y2="9" />
                                      </svg>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void handlePin(msg.id)}
                                      title="Pin"
                                      className="flex h-7 w-7 items-center justify-center rounded-full border border-[var(--chat-border)] bg-[var(--chat-surface)] text-xs text-[var(--chat-text-muted)] backdrop-blur-md hover:bg-[var(--chat-surface-hover)] hover:text-[var(--chat-text)]"
                                    >
                                      <svg
                                        aria-hidden="true"
                                        viewBox="0 0 24 24"
                                        className="h-3.5 w-3.5"
                                        fill="currentColor"
                                      >
                                        <path d="M16 3H8v2l2 2v5l-2 2v2h3v5l1 1 1-1v-5h3v-2l-2-2V7l2-2V3z" />
                                      </svg>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => toggleBookmark(msg.id)}
                                      title={
                                        bookmarkedMessageIds.has(msg.id)
                                          ? "Remove bookmark"
                                          : "Save message"
                                      }
                                      className="flex h-7 w-7 items-center justify-center rounded-full border border-[var(--chat-border)] bg-[var(--chat-surface)] text-xs text-[var(--chat-text-muted)] backdrop-blur-md hover:bg-[var(--chat-surface-hover)] hover:text-[var(--chat-text)]"
                                    >
                                      <svg
                                        aria-hidden="true"
                                        viewBox="0 0 24 24"
                                        className="h-3.5 w-3.5"
                                        fill={
                                          bookmarkedMessageIds.has(msg.id)
                                            ? "currentColor"
                                            : "none"
                                        }
                                        stroke="currentColor"
                                        strokeWidth="2"
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                      >
                                        <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
                                      </svg>
                                    </button>
                                  </>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setActionMsgId(null);
                                    setDeleteTargetMsg(msg);
                                  }}
                                  title="Delete for me"
                                  className="flex h-7 w-7 items-center justify-center rounded-full border border-[var(--chat-border)] bg-[var(--chat-surface)] text-xs text-[#E5484D] backdrop-blur-md hover:bg-red-500/15"
                                >
                                  <svg
                                    aria-hidden="true"
                                    viewBox="0 0 24 24"
                                    className="h-3.5 w-3.5"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="2"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                  >
                                    <polyline points="3 6 5 6 21 6" />
                                    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                                    <path d="M10 11v6" />
                                    <path d="M14 11v6" />
                                  </svg>
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}

                    {isThreadPeerTyping && (
                      <div className="flex items-end justify-start gap-2">
                        <div
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${activeThread.avatarBg} text-[10px] font-bold text-[#232234]`}
                        >
                          <AvatarContent
                            avatarUrl={activeThread.avatarUrl}
                            name={activeThread.name}
                            initials={activeThread.initials}
                          />
                        </div>
                        <div
                          style={{
                            background: "var(--chat-bubble-them-bg)",
                            color: "var(--chat-bubble-them-text)",
                          }}
                          className="flex items-center gap-2 rounded-2xl rounded-bl-sm border border-[var(--chat-border)] px-3.5 py-2.5 shadow-sm backdrop-blur-md"
                        >
                          <span className="flex items-center gap-1">
                            <span
                              className="h-1.5 w-1.5 animate-bounce rounded-full bg-[var(--chat-accent-soft)]"
                              style={{ animationDelay: "0ms" }}
                            />
                            <span
                              className="h-1.5 w-1.5 animate-bounce rounded-full bg-[var(--chat-accent-soft)]"
                              style={{ animationDelay: "150ms" }}
                            />
                            <span
                              className="h-1.5 w-1.5 animate-bounce rounded-full bg-[var(--chat-accent-soft)]"
                              style={{ animationDelay: "300ms" }}
                            />
                          </span>
                          <span className="text-[11px] font-medium text-[var(--chat-text-muted)]">
                            typing...
                          </span>
                        </div>
                      </div>
                    )}

                  </div>
                </div>

                {/* Bottom Composer */}
                <div className="relative z-20 shrink-0 px-3 pt-1 pb-3 sm:px-5 sm:pt-1 sm:pb-4">
                  {sendError && (
                    <div className="mb-2 flex w-full items-center justify-between rounded-xl border border-red-400/20 bg-red-950/70 px-3 py-1.5 text-xs text-red-200">
                      <span>{sendError}</span>
                      <button
                        type="button"
                        onClick={() => setSendError(null)}
                        className="font-bold hover:underline"
                      >
                        ✕
                      </button>
                    </div>
                  )}

                  {editingMessage && (
                    <div className="mb-2 flex w-full items-center justify-between rounded-2xl border border-[var(--chat-accent-soft)] bg-[var(--chat-surface)] px-4 py-2 text-xs backdrop-blur-md">
                      <div className="min-w-0">
                        <p className="font-bold text-[var(--chat-accent-soft)]">
                          Editing message
                        </p>
                        <p className="truncate text-[var(--chat-text-muted)]">
                          {editingMessage.text}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={cancelEditMessage}
                        aria-label="Cancel editing"
                        className="ml-3 font-bold text-[var(--chat-text-muted)] hover:text-[var(--chat-text)]"
                      >
                        ✕
                      </button>
                    </div>
                  )}

                  {replyTo && (
                    <div className="mb-2 flex w-full items-center justify-between rounded-2xl border border-[var(--chat-border)] bg-[var(--chat-surface)] px-4 py-2 text-xs backdrop-blur-md">
                      <div className="min-w-0">
                        <p className="font-bold text-[var(--chat-accent-soft)]">
                          Replying to {replyTo.senderName}
                        </p>
                        <p className="truncate text-[var(--chat-text-muted)]">
                          {replyTo.text}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setReplyTo(null)}
                        className="ml-3 font-bold text-[var(--chat-text-muted)] hover:text-[var(--chat-text)]"
                      >
                        ✕
                      </button>
                    </div>
                  )}

                  {isActiveBlocked ? (
                    <div className="flex w-full items-center justify-between rounded-full border border-red-400/35 bg-red-500/15 px-4 py-2.5 text-xs text-[var(--chat-text)] backdrop-blur-md">
                      <span>
                        You blocked {activeThread.name}. Unblock to send messages.
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleUnblockThread(activeThread.id)}
                        className="ml-3 rounded-full bg-[var(--chat-pill-bg)] px-3 py-1 font-bold text-[var(--chat-pill-text)] hover:opacity-90"
                      >
                        Unblock
                      </button>
                    </div>
                  ) : voiceStatus !== "idle" ? (
                    <div className="flex w-full items-center gap-2.5">
                      <div className="flex min-w-0 flex-1 items-center justify-between gap-3 rounded-full border border-[var(--chat-border)] bg-[var(--chat-surface)] px-3.5 py-2 backdrop-blur-md">
                        <button
                          type="button"
                          onClick={discardVoiceRecording}
                          aria-label="Discard voice message"
                          title="Discard"
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-red-500/15 text-[#E5484D] transition hover:bg-red-500/25"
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
                            <polyline points="3 6 5 6 21 6" />
                            <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                            <path d="M10 11v6" />
                            <path d="M14 11v6" />
                          </svg>
                        </button>

                        {voiceStatus === "recording" ? (
                          <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[#E5484D]" />
                              <span className="text-xs font-bold text-[var(--chat-text)]">
                                Recording {formatAudioClock(voiceSeconds)}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => stopVoiceRecording(false)}
                              className="rounded-full border border-[var(--chat-border)] bg-[var(--chat-surface-strong)] px-2.5 py-1 text-[11px] font-semibold text-[var(--chat-text)] hover:bg-[var(--chat-surface-hover)]"
                            >
                              Preview
                            </button>
                          </div>
                        ) : (
                          <div className="flex min-w-0 flex-1 items-center gap-2">
                            {voicePreviewUrl && (
                              <audio
                                src={voicePreviewUrl}
                                controls
                                className="h-8 min-w-0 flex-1"
                              />
                            )}
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={sending}
                        onClick={() => stopVoiceRecording(true)}
                        aria-label="Send voice message"
                        title="Send Voice Message"
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--chat-accent)] text-white shadow-lg transition hover:bg-[var(--chat-accent-hover)] active:scale-95 disabled:opacity-60"
                      >
                        <svg
                          aria-hidden="true"
                          viewBox="0 0 24 24"
                          className="h-5 w-5 translate-x-0.5"
                          fill="currentColor"
                        >
                          <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
                        </svg>
                      </button>
                    </div>
                  ) : (
                    <form
                      onSubmit={handleSendMessage}
                      className="relative flex w-full items-center gap-2.5"
                    >
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.rtf,.odt,.ods,.odp,.zip,.rar,.7z,.tar,.gz,.apk,.json,.md,.log"
                        className="hidden"
                        onChange={(e) => {
                          const selected = e.target.files?.[0] ?? null;
                          if (selected) {
                            setPendingMediaFile(selected);
                          }
                          e.target.value = "";
                        }}
                      />

                      {emojiMenuOpen && (
                        <EmojiPickerPopover
                          onSelectEmoji={(emoji) => {
                            const input = messageInputRef.current;
                            if (
                              input &&
                              typeof input.selectionStart === "number" &&
                              typeof input.selectionEnd === "number"
                            ) {
                              const start = input.selectionStart;
                              const end = input.selectionEnd;
                              const nextDraft = `${draft.slice(0, start)}${emoji}${draft.slice(end)}`;
                              handleDraftChange(nextDraft);
                              requestAnimationFrame(() => {
                                const el = messageInputRef.current;
                                if (!el) return;
                                el.focus({ preventScroll: true });
                                const caret = start + emoji.length;
                                el.setSelectionRange(caret, caret);
                              });
                            } else {
                              handleDraftChange(`${draft}${emoji}`);
                              focusMessageInput();
                            }
                          }}
                          onClose={() => {
                            setEmojiMenuOpen(false);
                            focusMessageInput();
                          }}
                        />
                      )}

                      <div className="flex min-w-0 flex-1 items-end gap-1 rounded-[24px] border border-[var(--chat-border)] bg-[var(--chat-panel-bg,var(--chat-surface))] py-1.5 pr-1.5 pl-2.5 shadow-[0_8px_24px_rgba(35,34,52,0.10)] focus-within:ring-2 focus-within:ring-[var(--chat-accent)]/25 sm:gap-1.5 sm:pl-3">
                        <KeepFocusButton
                          onTap={() => setEmojiMenuOpen((prev) => !prev)}
                          aria-label="Insert emoji"
                          title="Emojis"
                          className="mb-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--chat-text-muted)] transition hover:bg-[var(--chat-surface-hover)] hover:text-[var(--chat-text)]"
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
                            <circle cx="12" cy="12" r="10" />
                            <path d="M8 14s1.5 2 4 2 4-2 4-2" />
                            <line x1="9" y1="9" x2="9.01" y2="9" />
                            <line x1="15" y1="9" x2="15.01" y2="9" />
                          </svg>
                        </KeepFocusButton>

                        <textarea
                          ref={messageInputRef}
                          rows={1}
                          value={draft}
                          enterKeyHint={enterKeySends ? "send" : "enter"}
                          onChange={(e) => handleDraftChange(e.target.value)}
                          onKeyDown={(e) => {
                            if (
                              e.key === "Enter" &&
                              !e.shiftKey &&
                              !e.nativeEvent.isComposing &&
                              enterKeySends
                            ) {
                              e.preventDefault();
                              if (editingMessage) {
                                void handleSaveEditMessage();
                              } else {
                                void sendPayload(draft);
                              }
                              focusMessageInput();
                            }
                          }}
                          onBlur={() => emitTyping(false)}
                          placeholder={
                            editingMessage
                              ? "Edit your message..."
                              : `${chatStrings.typeMessagePlaceholder}...`
                          }
                          className="max-h-36 min-h-[36px] min-w-0 flex-1 resize-none overflow-y-auto bg-transparent py-2 text-sm leading-5 whitespace-pre-wrap break-words text-[var(--chat-text)] outline-none placeholder:text-[var(--chat-text-faint)]"
                        />

                        <button
                          type="button"
                          disabled={sending}
                          onClick={() => fileInputRef.current?.click()}
                          aria-label="Send media or file"
                          title="Send Photo, Video, or File"
                          className="mb-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--chat-surface)] text-[var(--chat-text)] transition hover:bg-[var(--chat-surface-hover)] disabled:opacity-50 sm:h-9 sm:w-9"
                        >
                          <svg
                            aria-hidden="true"
                            viewBox="0 0 24 24"
                            className="h-4 w-4 sm:h-4.5 sm:w-4.5"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48" />
                          </svg>
                        </button>

                        <button
                          type="button"
                          disabled={sending}
                          onClick={() => setCameraOpen(true)}
                          aria-label="Open camera to take photo"
                          title="Take Photo with Camera"
                          className="mb-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--chat-surface)] text-[var(--chat-text)] transition hover:bg-[var(--chat-surface-hover)] disabled:opacity-50 sm:h-9 sm:w-9"
                        >
                          <svg
                            aria-hidden="true"
                            viewBox="0 0 24 24"
                            className="h-4 w-4 sm:h-4.5 sm:w-4.5"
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

                        {draft.trim() ? (
                          <KeepFocusButton
                            disabled={sending}
                            onTap={() => submitComposer()}
                            aria-label="Send message"
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--chat-accent)] text-white shadow-sm transition hover:bg-[var(--chat-accent-hover)] active:scale-95 disabled:opacity-60 sm:h-10 sm:w-10"
                          >
                            <svg
                              aria-hidden="true"
                              viewBox="0 0 24 24"
                              className="h-4.5 w-4.5 translate-x-0.5"
                              fill="currentColor"
                            >
                              <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
                            </svg>
                          </KeepFocusButton>
                        ) : (
                          <button
                            type="button"
                            disabled={sending}
                            onClick={() => void startVoiceRecording()}
                            aria-label="Record voice message"
                            title="Record Voice Message"
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--chat-accent)] text-white shadow-sm transition hover:bg-[var(--chat-accent-hover)] active:scale-95 disabled:opacity-60 sm:h-10 sm:w-10"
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
                              <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
                              <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                              <line x1="12" y1="19" x2="12" y2="22" />
                            </svg>
                          </button>
                        )}
                      </div>
                    </form>
                  )}
                </div>
              </>
            ) : (
              <div className="relative z-10 flex flex-1 items-center justify-center text-sm text-[var(--chat-text-muted)]">
                Select a conversation to start chatting
              </div>
            )}
          </section>

          {/* 4. Desktop Screen 3 Right Panel (overlay on md-lg tablets, docked column on xl+) */}
          {showDesktopProfile && (
            <aside className="fixed inset-y-3 right-3 z-30 hidden w-[300px] shrink-0 overflow-hidden shadow-2xl md:block md:rounded-[26px] xl:static xl:inset-auto xl:z-auto xl:h-full xl:w-[330px] xl:shadow-[0_12px_32px_rgba(35,34,52,0.06)]">
              <ChatProfilePanel
                {...profileProps}
                onBack={() => setShowDesktopProfile(false)}
              />
            </aside>
          )}
        </>
      )}

      {/* Mobile Floating Pill Dock (shared across Chats, People, Calls, Status, Settings) */}
      {!mobileShowChat &&
        !showMobileProfileScreen &&
        !(navSection === "people" && showMobileAddContact) &&
        !(navSection === "settings" && showMobileSettingsDetail) &&
        !(navSection === "calls" && showMobileCallsDetail) &&
        !(navSection === "updates" && showMobileStatusViewer) && (
          <div className="pointer-events-none fixed inset-x-0 bottom-5 z-30 flex items-center justify-center gap-2 px-2.5 sm:gap-2.5 sm:px-3 md:hidden">
            <nav className="pointer-events-auto flex max-w-[330px] min-w-0 flex-1 items-center justify-between rounded-full border border-[var(--chat-border)] bg-[var(--chat-dock-bg)] px-1 py-1.5 shadow-[0_18px_40px_rgba(0,0,0,0.28)] backdrop-blur-xl sm:px-1.5">
              {(
                [
                  { id: "chats", label: "Chats" },
                  { id: "people", label: "People" },
                  { id: "calls", label: "Call" },
                  { id: "updates", label: "Status" },
                  { id: "profile", label: "Profile" },
                ] as const
              ).map((item) => {
                const active = navSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setMobileProfileTarget(null);
                      setShowMobileAddContact(false);
                      setShowMobileCallsDetail(false);
                      setShowMobileStatusViewer(false);
                      setNavSection(item.id);
                    }}
                    className={`relative flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-full px-1.5 py-1.5 text-[9.5px] font-semibold transition sm:px-2.5 sm:text-[10px] ${active
                      ? "bg-[var(--chat-pill-bg)] text-[var(--chat-pill-text)]"
                      : "text-[var(--chat-text-muted)] hover:text-[var(--chat-text)]"
                      }`}
                  >
                    {item.id === "chats" && (
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 24 24"
                        className="h-4 w-4"
                        fill={active ? "currentColor" : "none"}
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                      </svg>
                    )}
                    {item.id === "people" && (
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
                        <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                        <circle cx="9" cy="7" r="4" />
                        <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                        <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                      </svg>
                    )}
                    {item.id === "calls" && (
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 24 24"
                        className="h-4 w-4"
                        fill={active ? "currentColor" : "none"}
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z" />
                      </svg>
                    )}
                    {item.id === "updates" && (
                      <span className="relative flex items-center justify-center">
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
                          <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
                        </svg>
                        {unseenStatusCount > 0 && (
                          <span className="absolute -top-1 -right-1.5 h-2 w-2 rounded-full bg-[#25D366]" />
                        )}
                      </span>
                    )}
                    {item.id === "profile" && (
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
                        <circle cx="12" cy="8" r="4" />
                        <path d="M4 20c0-3.5 3.6-6 8-6s8 2.5 8 6" />
                      </svg>
                    )}
                    <span>{item.label}</span>
                    {item.id === "chats" && totalUnread > 0 && !active && (
                      <span className="absolute top-1.5 right-2.5 h-2 w-2 rounded-full bg-[#E5484D]" />
                    )}
                  </button>
                );
              })}
            </nav>

            <button
              type="button"
              onClick={() => setMobileSaveContactOpen(true)}
              aria-label="Save contact"
              className="pointer-events-auto flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[var(--chat-border)] bg-[var(--chat-dock-bg)] text-2xl font-light text-[var(--chat-text)] shadow-[0_14px_30px_rgba(0,0,0,0.25)] backdrop-blur-xl transition active:scale-95 sm:h-12 sm:w-12"
            >
              +
            </button>
          </div>
        )}

      {/* Saved Contact Toast */}
      {savedContactToast && (
        <div className="pointer-events-none fixed inset-x-0 top-5 z-50 flex justify-center px-4">
          <div className="rounded-full border border-[var(--chat-border)] bg-[var(--chat-dock-bg)] px-4 py-2 text-xs font-semibold text-[var(--chat-text)] shadow-lg backdrop-blur-xl">
            {savedContactToast}
          </div>
        </div>
      )}

      {/* Mobile Save Contact Fullscreen Page (+ button next to mobile dock) */}
      <MobileSaveContactModal
        open={mobileSaveContactOpen}
        currentUserId={user.id}
        appMode={appTheme.mode}
        onClose={() => setMobileSaveContactOpen(false)}
        onSaveContact={handleSaveContact}
      />

      {/* Mobile Floating "Hiee" AI Chatbot Button (above + dock button) */}
      {!hieeAiOpen &&
        !mobileSaveContactOpen &&
        !activeModal &&
        !lightboxImageUrl &&
        !viewingDocument &&
        !mobileShowChat &&
        !showMobileProfileScreen &&
        !(navSection === "people" && showMobileAddContact) &&
        !(navSection === "settings" && showMobileSettingsDetail) &&
        !(navSection === "calls" && showMobileCallsDetail) &&
        navSection !== "updates" && (
          <button
            type="button"
            onClick={() => setHieeAiOpen(true)}
            aria-label="Chat with Hiee AI"
            title="Hiee AI"
            className="group fixed right-4 bottom-[84px] z-30 flex h-12 w-12 items-center justify-center rounded-full border border-[var(--chat-border)] bg-[var(--chat-dock-bg)] shadow-[0_14px_30px_rgba(35,34,52,0.22)] ring-1 ring-[var(--chat-accent)]/20 backdrop-blur-xl transition hover:scale-105 active:scale-95 md:hidden"
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-1 rounded-full bg-[var(--chat-surface-strong)]/45"
            />
            <HieeAiIcon className="relative h-7.5 w-7.5 transition-transform duration-300 group-hover:scale-105" />
          </button>
        )}

      {/* WhatsApp-style "Hiee" AI Chatbot Conversation View */}
      <HieeAiChat
        open={hieeAiOpen}
        userId={user.id}
        userName={user.name}
        onClose={() => setHieeAiOpen(false)}
      />

      {/* Edit Note Modal */}
      {editingNote && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSaveNote}
            className="auth-fade-up w-full max-w-xs rounded-3xl border border-[var(--chat-border)] bg-[var(--chat-modal-bg)] p-5 text-[var(--chat-text)] shadow-2xl"
          >
            <h3 className="text-base font-bold text-[var(--chat-text)]">
              Update Your Note
            </h3>
            <p className="mt-0.5 text-xs text-[var(--chat-text-muted)]">
              Saved to your Hiee! profile status
            </p>
            <input
              type="text"
              maxLength={60}
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              className="mt-3 w-full rounded-xl border border-[var(--chat-border)] bg-[var(--chat-input-bg)] px-3.5 py-2 text-sm text-[var(--chat-text)] outline-none focus:border-[var(--chat-accent-soft)]"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingNote(false)}
                className="rounded-full px-3.5 py-1.5 text-xs font-semibold text-[var(--chat-text-muted)] hover:bg-[var(--chat-surface-hover)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingNote}
                className="rounded-full bg-[var(--chat-pill-bg)] px-4 py-1.5 text-xs font-bold text-[var(--chat-pill-text)] hover:opacity-90 disabled:opacity-60"
              >
                {savingNote ? "Saving..." : "Share Note"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* New Chat Modal */}
      {newChatOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm">
          <div className="auth-fade-up w-full max-w-sm rounded-3xl border border-[var(--chat-border)] bg-[var(--chat-modal-bg)] p-6 text-[var(--chat-text)] shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-[var(--chat-text)]">
                  New Message
                </h3>
                <p className="mt-0.5 text-xs text-[var(--chat-text-muted)]">
                  Select any Hiee! user or search by @username, phone number, or email
                </p>
              </div>
              <button
                type="button"
                onClick={() => setNewChatOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--chat-surface)] text-[var(--chat-text-muted)] hover:bg-[var(--chat-surface-hover)] hover:text-[var(--chat-text)]"
              >
                ✕
              </button>
            </div>

            {newChatError && (
              <div className="mb-3 rounded-xl border border-red-400/35 bg-red-500/15 px-3 py-2 text-xs text-red-500">
                {newChatError}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (newChatQuery.trim()) {
                  void startChatWith({ identifier: newChatQuery.trim() });
                }
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={newChatQuery}
                onChange={(e) => setNewChatQuery(e.target.value)}
                placeholder="@username, phone number or email"
                className="min-w-0 flex-1 rounded-xl border border-[var(--chat-border)] bg-[var(--chat-input-bg)] px-3.5 py-2 text-sm text-[var(--chat-text)] outline-none placeholder:text-[var(--chat-text-faint)] focus:border-[var(--chat-accent-soft)]"
              />
              <button
                type="submit"
                disabled={!newChatQuery.trim()}
                className="rounded-xl bg-[var(--chat-pill-bg)] px-3.5 py-2 text-xs font-bold text-[var(--chat-pill-text)] hover:opacity-90 disabled:opacity-50"
              >
                Chat
              </button>
            </form>

            <div className="mt-4 max-h-60 space-y-1.5 overflow-y-auto">
              {effectiveLoadingUsers ? (
                <p className="py-6 text-center text-xs text-[var(--chat-text-faint)]">
                  Searching users...
                </p>
              ) : !hasNewChatSearch ? (
                !newChatQuery.trim() &&
                  savedContacts.some((sc) => sc.matchedUserId) ? (
                  savedContacts
                    .filter((sc): sc is SavedContact & { matchedUserId: string } =>
                      Boolean(sc.matchedUserId)
                    )
                    .map((person) => (
                      <button
                        key={person.id}
                        type="button"
                        onClick={() =>
                          void startChatWith({
                            recipientId: person.matchedUserId,
                          })
                        }
                        className="flex w-full items-center gap-3 rounded-2xl px-3 py-2 text-left transition hover:bg-[var(--chat-surface-hover)]"
                      >
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#8B2B58] to-[#5A1C46] text-xs font-bold text-white">
                          <AvatarContent
                            avatarUrl={null}
                            name={person.name}
                            initials={person.name.slice(0, 2).toUpperCase()}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold text-[var(--chat-text)]">
                            {person.name}
                          </p>
                          <p className="truncate text-xs text-[var(--chat-accent-soft)]">
                            {person.username
                              ? `@${person.username}`
                              : person.phoneNumber}
                          </p>
                        </div>
                      </button>
                    ))
                ) : (
                  <p className="py-6 text-center text-xs text-[var(--chat-text-faint)]">
                    Search by name (2+ characters), @username, exact email, or
                    phone number (6+ digits) to find someone.
                  </p>
                )
              ) : effectiveDirectoryUsers.length === 0 ? (
                <p className="py-6 text-center text-xs text-[var(--chat-text-faint)]">
                  No matching registered users found.
                </p>
              ) : (
                effectiveDirectoryUsers.map((person) => (
                  <button
                    key={person.id}
                    type="button"
                    onClick={() => void startChatWith({ recipientId: person.id })}
                    className="flex w-full items-center gap-3 rounded-2xl px-3 py-2 text-left transition hover:bg-[var(--chat-surface-hover)]"
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#8B2B58] to-[#5A1C46] text-xs font-bold text-white">
                      <AvatarContent
                        avatarUrl={person.avatarUrl}
                        name={person.name}
                        initials={person.name.slice(0, 2).toUpperCase()}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-[var(--chat-text)]">
                        {person.id === user.id
                          ? `${person.name} (Saved Messages)`
                          : person.name}
                      </p>
                      <p className="truncate text-xs text-[var(--chat-accent-soft)]">
                        {person.username ? `@${person.username}` : person.email}
                        {person.phoneNumber ? ` · ${person.phoneNumber}` : ""}
                      </p>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
      {/* Camera Photo / Video Capture Modal */}
      <CameraCaptureModal
        open={cameraOpen}
        sending={sending}
        onClose={() => setCameraOpen(false)}
        onPickFromDevice={() => fileInputRef.current?.click()}
        onSendPhoto={(file, caption, kind) =>
          uploadAndSendFile(file, caption, kind ?? "image")
        }
      />

      {/* Media File Preview & Send Modal */}
      <MediaPreviewModal
        file={pendingMediaFile}
        sending={sending}
        onClose={() => setPendingMediaFile(null)}
        onSend={async (file, caption) => {
          await uploadAndSendFile(file, caption);
          setPendingMediaFile(null);
        }}
      />

      {/* Chat Thread Context Menu (Desktop click-press/right-click & Mobile long-press) */}
      {threadMenu && (
        <div
          onClick={() => {
            if (getCurrentTimestampMs() - threadMenuOpenedAtRef.current < 350) {
              return;
            }
            setThreadMenu(null);
          }}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-4 backdrop-blur-[2px] md:block md:bg-transparent md:p-0 md:backdrop-blur-none"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={
              threadMenu.x !== undefined && threadMenu.y !== undefined
                ? { left: threadMenu.x, top: threadMenu.y }
                : undefined
            }
            className={`auth-fade-up w-full max-w-sm rounded-3xl border border-[var(--chat-border)] bg-[var(--chat-popover-bg,var(--chat-modal-bg))] p-2 text-[var(--chat-text)] shadow-[0_20px_50px_rgba(0,0,0,0.28)] md:w-[220px] md:rounded-2xl ${threadMenu.x !== undefined && threadMenu.y !== undefined
              ? "md:fixed"
              : "md:mx-auto md:mt-24"
              }`}
          >
            <div className="border-b border-[var(--chat-border)] px-3 py-2">
              <p className="truncate text-xs font-bold text-[var(--chat-text)]">
                {threadMenu.thread.name}
              </p>
              <p className="truncate text-[11px] text-[var(--chat-text-muted)]">
                {threadMenu.thread.handle}
              </p>
            </div>

            <div className="mt-1 space-y-0.5">
              <button
                type="button"
                onClick={() => {
                  const target = threadMenu.thread;
                  setThreadMenu(null);
                  selectThread(target.id);
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-semibold text-[var(--chat-text)] transition hover:bg-[var(--chat-surface-hover)]"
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
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                </svg>
                <span>Open chat</span>
              </button>

              {!threadMenu.thread.isSelf && (
                <button
                  type="button"
                  onClick={() => {
                    const id = threadMenu.thread.id;
                    setThreadMenu(null);
                    setMutedThreadIds((prev) => {
                      const next = new Set(prev);
                      if (next.has(id)) next.delete(id);
                      else next.add(id);
                      return next;
                    });
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-semibold text-[var(--chat-text)] transition hover:bg-[var(--chat-surface-hover)]"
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
                    <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
                    <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                  </svg>
                  <span>
                    {mutedThreadIds.has(threadMenu.thread.id)
                      ? "Unmute notifications"
                      : "Mute notifications"}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  const id = threadMenu.thread.id;
                  setThreadMenu(null);
                  toggleArchiveThread(id);
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-semibold text-[var(--chat-text)] transition hover:bg-[var(--chat-surface-hover)]"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="h-4 w-4 text-[var(--chat-accent)]"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <polyline points="21 8 21 21 3 21 3 8" />
                  <rect x="1" y="3" width="22" height="5" />
                  <line x1="10" y1="12" x2="14" y2="12" />
                </svg>
                <span>
                  {archivedThreadIds.has(threadMenu.thread.id)
                    ? chatStrings.unarchiveChat
                    : chatStrings.archiveChat}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const target = threadMenu.thread;
                  setThreadMenu(null);
                  setThreadConfirmAction({ thread: target, mode: "clear" });
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-semibold text-[var(--chat-text)] transition hover:bg-[var(--chat-surface-hover)]"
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
                  <path d="M3 6h18" />
                  <path d="M8 6V4h8v2" />
                  <path d="M5 6l1 14a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-14" />
                </svg>
                <span>
                  {threadMenu.thread.isSelf ? "Clear messages" : "Clear chat"}
                </span>
              </button>

              {!threadMenu.thread.isSelf && (
                <button
                  type="button"
                  onClick={() => {
                    const target = threadMenu.thread;
                    setThreadMenu(null);
                    setThreadConfirmAction({ thread: target, mode: "delete" });
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-bold text-[#D93848] transition hover:bg-red-500/12"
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
                    <polyline points="3 6 5 6 21 6" />
                    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                    <path d="M10 11v6" />
                    <path d="M14 11v6" />
                  </svg>
                  <span>Delete chat</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setThreadMenu(null)}
                className="flex w-full items-center justify-center rounded-xl px-3 py-2 text-xs font-semibold text-[var(--chat-text-muted)] transition hover:bg-[var(--chat-surface-hover)] md:hidden"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clear / Delete Chat Confirmation Modal */}
      {threadConfirmAction && (
        <div
          onClick={() => !deletingThread && setThreadConfirmAction(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="auth-fade-up w-full max-w-xs rounded-3xl border border-[var(--chat-border)] bg-[var(--chat-modal-bg)] p-5 text-[var(--chat-text)] shadow-2xl"
          >
            <h3 className="text-base font-bold text-[var(--chat-text)]">
              {threadConfirmAction.thread.isSelf
                ? "Clear Saved Messages?"
                : threadConfirmAction.mode === "clear"
                  ? `Clear chat with ${threadConfirmAction.thread.name}?`
                  : `Delete chat with ${threadConfirmAction.thread.name}?`}
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--chat-text-muted)]">
              {threadConfirmAction.thread.isSelf
                ? "This clears all messages in Saved Messages for you."
                : threadConfirmAction.mode === "clear"
                  ? "This clears all messages in this chat for you, while keeping the chat in your list."
                  : "This clears the messages and removes this chat from your chat list."}
            </p>

            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                disabled={deletingThread}
                onClick={() => void handleConfirmThreadAction()}
                className="w-full rounded-full bg-[#D93848] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#B82837] disabled:opacity-50"
              >
                {deletingThread
                  ? threadConfirmAction.mode === "clear" ||
                    threadConfirmAction.thread.isSelf
                    ? "Clearing..."
                    : "Deleting..."
                  : threadConfirmAction.thread.isSelf
                    ? "Clear messages"
                    : threadConfirmAction.mode === "clear"
                      ? "Clear chat"
                      : "Delete chat"}
              </button>
              <button
                type="button"
                disabled={deletingThread}
                onClick={() => setThreadConfirmAction(null)}
                className="w-full rounded-full px-4 py-2 text-xs font-semibold text-[var(--chat-text-muted)] transition hover:bg-[var(--chat-surface-hover)]"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Message Context Menu (Desktop two-finger/right-click & Phone click-press / long-press) */}
      {messageMenu && (
        <div
          onClick={() => setMessageMenu(null)}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-4 backdrop-blur-[2px] md:block md:bg-transparent md:p-0 md:backdrop-blur-none"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={
              messageMenu.x !== undefined && messageMenu.y !== undefined
                ? { left: messageMenu.x, top: messageMenu.y }
                : undefined
            }
            className={`auth-fade-up w-full max-w-sm rounded-3xl border border-[var(--chat-border)] bg-[var(--chat-popover-bg,var(--chat-modal-bg))] p-2 text-[var(--chat-text)] shadow-[0_20px_50px_rgba(0,0,0,0.28)] md:w-[225px] md:rounded-2xl ${messageMenu.x !== undefined && messageMenu.y !== undefined
              ? "md:fixed"
              : "md:mx-auto md:mt-24"
              }`}
          >
            {messageMenu.msg.sender === "me" ? (
              <div className="space-y-0.5">
                {!messageMenu.msg.deletedForEveryone &&
                  !(
                    messageMenu.msg.attachmentUrl ||
                    messageMenu.msg.attachmentLabel
                  ) && (
                    <button
                      type="button"
                      onClick={() => {
                        const targetMsg = messageMenu.msg;
                        setMessageMenu(null);
                        startEditMessage(targetMsg);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-semibold text-[var(--chat-text)] transition hover:bg-[var(--chat-surface-hover)]"
                    >
                      <span>Edit message</span>
                    </button>
                  )}

                {!messageMenu.msg.deletedForEveryone && (
                  <button
                    type="button"
                    disabled={deletingMsg}
                    onClick={() =>
                      void deleteMessageByTarget(messageMenu.msg, "everyone")
                    }
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-bold text-[#D93848] transition hover:bg-red-500/12 disabled:opacity-50"
                  >
                    <span>
                      {deletingMsg ? "Deleting..." : "Delete for everyone"}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={deletingMsg}
                  onClick={() =>
                    void deleteMessageByTarget(messageMenu.msg, "me")
                  }
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-semibold text-[#D93848] transition hover:bg-red-500/12 disabled:opacity-50"
                >
                  <span>{deletingMsg ? "Deleting..." : "Delete for me"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setMessageMenu(null)}
                  className="flex w-full items-center justify-center rounded-xl px-3 py-2 text-xs font-semibold text-[var(--chat-text-muted)] transition hover:bg-[var(--chat-surface-hover)] md:hidden"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <div className="space-y-1">
                {!messageMenu.msg.deletedForEveryone && (
                  <div className="flex items-center justify-between gap-1 border-b border-[var(--chat-border)] px-2 py-2">
                    {QUICK_EMOJIS.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => {
                          const msgId = messageMenu.msg.id;
                          setMessageMenu(null);
                          void handleToggleReaction(msgId, emoji);
                        }}
                        className="flex h-9 w-9 items-center justify-center rounded-full text-lg transition hover:scale-115 hover:bg-[var(--chat-surface-hover)]"
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  disabled={deletingMsg}
                  onClick={() =>
                    void deleteMessageByTarget(messageMenu.msg, "me")
                  }
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-bold text-[#D93848] transition hover:bg-red-500/12 disabled:opacity-50"
                >
                  <span>{deletingMsg ? "Deleting..." : "Delete"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setMessageMenu(null)}
                  className="flex w-full items-center justify-center rounded-xl px-3 py-2 text-xs font-semibold text-[var(--chat-text-muted)] transition hover:bg-[var(--chat-surface-hover)] md:hidden"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Delete Message / Media Confirmation Modal */}
      {deleteTargetMsg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="auth-fade-up w-full max-w-xs rounded-3xl border border-[var(--chat-border)] bg-[var(--chat-modal-bg)] p-5 text-[var(--chat-text)] shadow-2xl">
            <h3 className="text-base font-bold text-[var(--chat-text)]">
              {deleteTargetMsg.attachmentUrl || deleteTargetMsg.attachmentLabel
                ? "Delete media?"
                : "Delete message?"}
            </h3>
            <p className="mt-1 truncate text-xs text-[var(--chat-text-muted)]">
              {deleteTargetMsg.deletedForEveryone
                ? "Remove this deleted notice from your chat?"
                : deleteTargetMsg.text}
            </p>

            <div className="mt-4 flex flex-col gap-2">
              {deleteTargetMsg.sender === "me" &&
                !deleteTargetMsg.deletedForEveryone && (
                  <button
                    type="button"
                    disabled={deletingMsg}
                    onClick={() => void handleDeleteMessage("everyone")}
                    className="w-full rounded-full bg-[#D93848] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#B82837] disabled:opacity-50"
                  >
                    {deletingMsg ? "Deleting..." : "Delete for everyone"}
                  </button>
                )}

              <button
                type="button"
                disabled={deletingMsg}
                onClick={() => void handleDeleteMessage("me")}
                className="w-full rounded-full border border-[var(--chat-border)] bg-[var(--chat-surface)] px-4 py-2.5 text-xs font-semibold text-[var(--chat-text)] transition hover:bg-[var(--chat-surface-hover)] disabled:opacity-50"
              >
                {deletingMsg ? "Deleting..." : "Delete for me"}
              </button>

              <button
                type="button"
                disabled={deletingMsg}
                onClick={() => setDeleteTargetMsg(null)}
                className="w-full rounded-full px-4 py-2 text-xs font-semibold text-[var(--chat-text-muted)] transition hover:bg-[var(--chat-surface-hover)]"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Unified Theme Customizer Modal */}
      {activeModal === "theme" && (
        <ChatThemeModal
          open
          appThemeId={appThemeId}
          onSelectTheme={handleSelectAppTheme}
          onClose={() => setActiveModal(null)}
        />
      )}

      {/* Unified Settings / Profile / Switch Account Modal */}
      {(activeModal === "settings" ||
        activeModal === "profile" ||
        activeModal === "switch") && (
          <ChatSettingsModal
            key={activeModal}
            open
            initialTab={
              (activeModal === "profile"
                ? "profile"
                : activeModal === "switch"
                  ? "account"
                  : "general") as SettingsTab
            }
            user={user}
            onUserUpdated={setUser}
            onOpenProfilePhoto={() => setProfilePhotoOpen(true)}
            onOpenFullSettings={() => {
              setNavSection("settings");
              setShowMobileSettingsDetail(false);
            }}
            statusNote={myNote}
            onStatusNoteUpdated={setMyNote}
            appThemeId={appThemeId}
            onOpenThemes={() => setNavSection("theme")}
            onQuickThemeMode={(mode) =>
              handleSelectAppTheme(
                mode === "dark" ? "hiee-midnight" : "hiee-daylight"
              )
            }
            soundEnabled={soundEnabled}
            onToggleSound={handleToggleSound}
            mediaVisible={mediaVisible}
            onToggleMediaVisible={() => setMediaVisible((prev) => !prev)}
            onMarkAllRead={handleMarkAllRead}
            threads={threads}
            mutedThreadIds={mutedThreadIds}
            onUnmuteThread={(id) =>
              setMutedThreadIds((prev) => {
                const next = new Set(prev);
                next.delete(id);
                return next;
              })
            }
            blockedThreadIds={blockedThreadIds}
            onUnblockThread={(id) => void handleUnblockThread(id)}
            bookmarkedCount={bookmarkedMessageIds.size}
            onClose={() => setActiveModal(null)}
          />
        )}

      {/* WhatsApp-style Profile Photo Menu / Camera / Crop-Rotate Editor */}
      <ProfilePhotoModal
        open={profilePhotoOpen}
        userName={user.name}
        initials={user.name.slice(0, 2).toUpperCase()}
        currentAvatarUrl={user.avatarUrl ?? null}
        onClose={() => setProfilePhotoOpen(false)}
        onAvatarChanged={(nextUrl) => {
          setUser((prev) => ({ ...prev, avatarUrl: nextUrl }));
          try {
            if (nextUrl) {
              window.localStorage.setItem(`hi_user_avatar_${user.id}`, nextUrl);
            } else {
              window.localStorage.removeItem(`hi_user_avatar_${user.id}`);
            }
          } catch {
            // Ignore storage write errors.
          }
        }}
      />

      {/* Document Viewer Modal */}
      <DocumentViewerModal
        doc={viewingDocument}
        onClose={() => setViewingDocument(null)}
      />

      {/* Fullscreen Photo Lightbox */}
      {lightboxImageUrl && (
        <div
          onClick={() => setLightboxImageUrl(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-md"
        >
          <button
            type="button"
            onClick={() => setLightboxImageUrl(null)}
            aria-label="Close photo preview"
            className="absolute top-5 right-5 flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-lg text-white hover:bg-white/25"
          >
            ✕
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={lightboxImageUrl}
            alt="Full size media"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90dvh] max-w-[92vw] rounded-2xl object-contain shadow-2xl"
          />
        </div>
      )}
      {/* App Lock Overlay */}
      {isAppLocked && appLockPin && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-5 backdrop-blur-xl">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (appLockInput.trim() === appLockPin) {
                setIsAppLocked(false);
                setAppLockInput("");
                setAppLockError(null);
              } else {
                setAppLockError("Incorrect PIN. Please try again.");
                setAppLockInput("");
              }
            }}
            className="auth-fade-up w-full max-w-xs rounded-3xl border border-[var(--chat-border)] bg-[var(--chat-modal-bg)] p-6 text-center text-[var(--chat-text)] shadow-2xl"
          >
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[var(--chat-surface-strong)] text-[var(--chat-accent)]">
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-6 w-6"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <rect x="3" y="11" width="18" height="11" rx="2" />
                <path d="M7 11V7a5 5 0 0 1 10 0v4" />
              </svg>
            </div>
            <h2 className="text-lg font-bold text-[var(--chat-text)]">
              Hiee! is locked
            </h2>
            <p className="mt-1 text-xs text-[var(--chat-text-muted)]">
              Enter your App Lock PIN to continue
            </p>
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              autoFocus
              value={appLockInput}
              onChange={(e) => {
                setAppLockInput(e.target.value.replace(/\D/g, ""));
                setAppLockError(null);
              }}
              placeholder="••••"
              className="mt-4 w-full rounded-2xl border border-[var(--chat-border)] bg-[var(--chat-input-bg)] px-4 py-3 text-center text-lg font-bold tracking-[0.4em] text-[var(--chat-text)] outline-none focus:border-[var(--chat-accent)]"
            />
            {appLockError && (
              <p className="mt-2 text-xs font-medium text-red-500">
                {appLockError}
              </p>
            )}
            <button
              type="submit"
              className="mt-4 w-full rounded-full bg-[var(--chat-accent)] py-2.5 text-sm font-bold text-white transition hover:bg-[var(--chat-accent-hover)]"
            >
              Unlock
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
