"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { AuthUser } from "@/components/auth-portal";
import { createClient as createSupabaseBrowserClient } from "@/lib/supabase/client";
import { sendUserBroadcast } from "@/lib/chat/supabase-realtime-client";
import { CHAT_THEMES, ChatInsideMenu } from "@/components/chat/chat-inside-menu";
import { ChatProfilePanel } from "@/components/chat/chat-profile-panel";
import { ChatTopMenu } from "@/components/chat/chat-top-menu";
import { CameraCaptureModal } from "@/components/chat/camera-capture-modal";
import { EmojiPickerPopover } from "@/components/chat/emoji-picker";
import { MediaPreviewModal } from "@/components/chat/media-preview-modal";
import { useWebRtcCall } from "@/components/chat/use-webrtc-call";
import {
  VoiceMessagePlayer,
  formatAudioClock,
} from "@/components/chat/voice-message-player";
import { WebRtcCallOverlay } from "@/components/chat/webrtc-call-overlay";
import {
  APP_THEME_STORAGE_KEY,
  DEFAULT_APP_THEME_ID,
  getAppTheme,
  getThemeStyleObject,
} from "@/lib/chat/themes";
import type {
  ChatDirectoryUser,
  SerializedMessage,
  SerializedThread,
} from "@/lib/chat/server";

const QUICK_EMOJIS = ["❤️", "🔥", "👍", "😂", "🙌", "✨"] as const;

function createTempMessageId(): string {
  return `temp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

function createVoiceFileName(ext: string): string {
  return `voice-${Date.now()}.${ext}`;
}

function getCurrentTimestampMs(): number {
  return Date.now();
}

type ChatTab = "all" | "favorites" | "unread" | "people";
type NavSection = "chats" | "calls" | "updates" | "profile";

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
  const [mobileProfileTarget, setMobileProfileTarget] = useState<
    "self" | "contact" | null
  >(null);
  const [desktopProfileMode, setDesktopProfileMode] = useState<
    "contact" | "self"
  >("contact");
  const [showDesktopProfile, setShowDesktopProfile] = useState(false);
  const [showDesktopSidebar, setShowDesktopSidebar] = useState(true);
  const [searchOpen, setSearchOpen] = useState(false);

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

  // User note & menu controls
  const [myNote, setMyNote] = useState(
    initialStatusNote || "Available to chat ✨"
  );
  const [editingNote, setEditingNote] = useState(false);
  const [noteDraft, setNoteDraft] = useState(myNote);
  const [savingNote, setSavingNote] = useState(false);

  const [soundEnabled, setSoundEnabled] = useState(true);
  const [appThemeId, setAppThemeId] = useState<string>(DEFAULT_APP_THEME_ID);
  const [externalModal, setExternalModal] = useState<
    "profile" | "switch" | "theme" | null
  >(null);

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
  const [editingMessage, setEditingMessage] =
    useState<SerializedMessage | null>(null);
  const [deleteTargetMsg, setDeleteTargetMsg] =
    useState<SerializedMessage | null>(null);
  const [deletingMsg, setDeletingMsg] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState<
    "idle" | "recording" | "preview"
  >("idle");
  const [voiceSeconds, setVoiceSeconds] = useState(0);
  const [voiceBlob, setVoiceBlob] = useState<Blob | null>(null);
  const [voicePreviewUrl, setVoicePreviewUrl] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const supabaseRef = useRef<SupabaseClient | null>(null);
  const onlineUserIdsRef = useRef<Set<string>>(new Set([initialUser.id]));
  const selectedIdRef = useRef<string | null>(selectedId);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const typingExpiryTimersRef = useRef<
    Map<string, ReturnType<typeof setTimeout>>
  >(new Map());
  const lastTypingEmitRef = useRef(0);
  const messageInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const voiceStreamRef = useRef<MediaStream | null>(null);
  const voiceChunksRef = useRef<BlobPart[]>([]);
  const voiceTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const voiceDurationRef = useRef(0);
  const voiceSendOnStopRef = useRef(false);

  useEffect(() => {
    selectedIdRef.current = selectedId;
  }, [selectedId]);

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        const saved = window.localStorage.getItem(APP_THEME_STORAGE_KEY);
        if (saved) {
          setAppThemeId(saved);
        }
      } catch {
        // Ignore storage read errors in restricted environments.
      }
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  function handleSelectAppTheme(nextThemeId: string) {
    setAppThemeId(nextThemeId);
    try {
      window.localStorage.setItem(APP_THEME_STORAGE_KEY, nextThemeId);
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
      await sendUserBroadcast(
        supabaseRef.current,
        targetUserId,
        eventName,
        payload
      );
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
    sendSignal: sendRtcSignal,
  });

  const webrtcSignalRef = useRef(webrtc.handleSignalEvent);
  useEffect(() => {
    webrtcSignalRef.current = webrtc.handleSignalEvent;
  }, [webrtc.handleSignalEvent]);

  const activeThread =
    threads.find((t) => t.id === selectedId) ?? threads[0] ?? null;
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
    if (activeTab === "unread") return thread.unreadCount > 0;
    if (activeTab === "favorites") return favoriteThreadIds.has(thread.id);
    if (activeTab === "people") return !thread.isSelf;
    return true;
  });

  const loadMessages = useCallback(async (threadId: string, silent = false) => {
    if (!silent) setLoadingThread(true);
    try {
      const response = await fetch(`/api/chat/threads/${threadId}/messages`, {
        cache: "no-store",
      });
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
                unreadCount: 0,
                pinnedMessageId: data.pinnedMessageId,
                pinnedText: data.pinnedText,
              }
            : t
        )
      );
    } finally {
      if (!silent) setLoadingThread(false);
    }
  }, []);

  const refreshThreads = useCallback(async () => {
    try {
      const response = await fetch("/api/chat/threads", {
        cache: "no-store",
      });
      if (!response.ok) return;
      const data = (await response.json()) as { threads: SerializedThread[] };
      setThreads(data.threads);
    } catch {
      // Ignore transient background poll errors.
    }
  }, []);

  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    supabaseRef.current = supabase;

    const inboxChannel = supabase.channel(`user:${user.id}`, {
      config: { broadcast: { self: false } },
    });

    const presenceChannel = supabase.channel("hi:presence", {
      config: { presence: { key: user.id } },
    });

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

        const isViewing = selectedIdRef.current === conversationId;
        if (isViewing && message.sender === "them") {
          void loadMessages(conversationId, true);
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
                  lastMessageRead: message.read,
                  lastMessageTime: message.time,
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
      { event: "chat:messages-read" },
      ({ payload: rawPayload }) => {
        const payload = rawPayload as { conversationId: string };
        if (!payload?.conversationId) return;

        setMessagesByThread((prev) => ({
          ...prev,
          [payload.conversationId]: (prev[payload.conversationId] ?? []).map(
            (m) => (m.sender === "me" ? { ...m, read: true } : m)
          ),
        }));
        setThreads((prev) =>
          prev.map((t) =>
            t.id === payload.conversationId
              ? { ...t, lastMessageRead: true }
              : t
          )
        );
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

    for (const rtcEvent of [
      "webrtc:offer",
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
      setSocketConnected(status === "SUBSCRIBED");
    });

    presenceChannel.on("presence", { event: "sync" }, () => {
      const state = presenceChannel.presenceState();
      const nextOnline = new Set<string>(Object.keys(state));
      nextOnline.add(user.id);
      onlineUserIdsRef.current = nextOnline;
      setOnlineUserIds(nextOnline);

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
      if (status === "SUBSCRIBED") {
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
      void supabase.removeChannel(inboxChannel);
      void supabase.removeChannel(presenceChannel);
      supabaseRef.current = null;
    };
  }, [loadMessages, refreshThreads, user.id]);

  useEffect(() => {
    if (socketConnected) return;
    const timer = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      void refreshThreads();
      if (selectedId) {
        void loadMessages(selectedId, true);
      }
    }, 3500);
    return () => clearInterval(timer);
  }, [loadMessages, refreshThreads, selectedId, socketConnected]);

  useEffect(() => {
    if (!newChatOpen) return;
    let active = true;
    const controller = new AbortController();

    const timer = setTimeout(async () => {
      setLoadingUsers(true);
      try {
        const res = await fetch(
          `/api/chat/users?q=${encodeURIComponent(newChatQuery.trim())}`,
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
    void loadMessages(threadId, Boolean(messagesByThread[threadId]));
  }

  interface AttachmentSendMeta {
    attachmentLabel?: string | null;
    attachmentType?: string | null;
    attachmentUrl?: string | null;
    attachmentDuration?: number | null;
  }

  async function sendPayload(text: string, attachment?: AttachmentSendMeta) {
    if (!activeThread || sending) return;
    const trimmed = text.trim();
    const hasAttachment = Boolean(
      attachment?.attachmentUrl || attachment?.attachmentLabel
    );
    if (!trimmed && !hasAttachment) return;

    setSending(true);
    setSendError(null);
    emitTyping(false);

    const fallbackText =
      attachment?.attachmentType === "audio"
        ? "🎤 Voice message"
        : attachment?.attachmentType === "image"
          ? "📷 Photo"
          : attachment?.attachmentType === "video"
            ? "🎥 Video"
            : "📎 Shared an attachment";

    const optimisticId = createTempMessageId();
    const optimisticMsg: SerializedMessage = {
      id: optimisticId,
      sender: "me",
      senderId: user.id,
      senderName: "You",
      text: trimmed || fallbackText,
      time: new Date().toLocaleTimeString("en-US", {
        hour: "numeric",
        minute: "2-digit",
      }),
      createdAt: new Date().toISOString(),
      read: activeThread.isSelf,
      reactions: [],
      attachmentLabel: attachment?.attachmentLabel ?? null,
      attachmentType: attachment?.attachmentType ?? null,
      attachmentUrl: attachment?.attachmentUrl ?? null,
      attachmentDuration: attachment?.attachmentDuration ?? null,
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
      [activeThread.id]: [...(prev[activeThread.id] ?? []), optimisticMsg],
    }));
    setDraft("");
    setReplyTo(null);
    setEmojiMenuOpen(false);

    try {
      const response = await fetch(
        `/api/chat/threads/${activeThread.id}/messages`,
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
        const list = prev[activeThread.id] ?? [];
        const hasRealAlready = list.some((m) => m.id === saved.id);
        return {
          ...prev,
          [activeThread.id]: hasRealAlready
            ? list.filter((m) => m.id !== optimisticId)
            : list.map((m) => (m.id === optimisticId ? saved : m)),
        };
      });
      setThreads((prev) =>
        prev.map((t) =>
          t.id === activeThread.id
            ? {
                ...t,
                lastMessageText: saved.text,
                lastMessageSenderIsMe: true,
                lastMessageRead: saved.read,
                lastMessageTime: saved.time,
                updatedAt: saved.createdAt,
              }
            : t
        )
      );
    } catch (err) {
      setMessagesByThread((prev) => ({
        ...prev,
        [activeThread.id]: (prev[activeThread.id] ?? []).filter(
          (m) => m.id !== optimisticId
        ),
      }));
      if (trimmed) setDraft(trimmed);
      setSendError(
        err instanceof Error ? err.message : "Could not send message."
      );
    } finally {
      setSending(false);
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
            file.type.split(";")[0].trim() || "application/octet-stream",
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
    setTimeout(() => {
      messageInputRef.current?.focus();
    }, 0);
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

  async function handleDeleteMessage(scope: "me" | "everyone") {
    if (!activeThread || !deleteTargetMsg || deletingMsg) return;
    const target = deleteTargetMsg;
    if (target.id.startsWith("temp_")) {
      setDeleteTargetMsg(null);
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
      setActionMsgId(null);
    } catch (err) {
      setSendError(
        err instanceof Error ? err.message : "Could not delete message."
      );
    } finally {
      setDeletingMsg(false);
    }
  }

  function handleSendMessage(event: React.FormEvent) {
    event.preventDefault();
    if (editingMessage) {
      void handleSaveEditMessage();
      return;
    }
    void sendPayload(draft);
  }

  async function handleToggleReaction(messageId: string, emoji: string) {
    if (!activeThread || messageId.startsWith("temp_")) return;
    setReactingMsgId(null);
    setActionMsgId(null);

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
    await fetch("/api/chat/read-all", { method: "POST" }).catch(() => {});
    setThreads((prev) => prev.map((t) => ({ ...t, unreadCount: 0 })));
  }

  async function startChatWith(payload: {
    recipientId?: string;
    identifier?: string;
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

  function handleCallClick(type: "audio" | "video", thread = activeThread) {
    if (!thread) return;
    if (thread.isSelf) {
      setSendError(
        "Select a direct conversation with another user to start an audio or video call."
      );
      return;
    }
    void webrtc.startCall(
      {
        id: thread.peerId,
        name: thread.name,
        handle: thread.handle,
        initials: thread.initials,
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

  const totalUnread = threads.reduce((acc, t) => acc + t.unreadCount, 0);
  const directThreads = threads.filter((t) => !t.isSelf);
  const isThreadPeerOnline = activeThread
    ? activeThread.isSelf || onlineUserIds.has(activeThread.peerId)
    : false;
  const isThreadPeerTyping = activeThread
    ? Boolean(typingByThread[activeThread.id])
    : false;

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeThread?.id, activeMessages.length, isThreadPeerTyping]);

  const appTheme = getAppTheme(appThemeId);
  const appThemeStyle = getThemeStyleObject(appTheme);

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
          getAppTheme(activeTheme.mode === "light" ? "light" : "amber-plum")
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
    : user.phoneNumber;
  const profileInitials = profileViewIsContact
    ? activeThread.initials
    : user.name.slice(0, 2).toUpperCase();
  const profileGradient = profileViewIsContact
    ? activeThread.avatarBg
    : "from-[#8B2B58] to-[#5A1C46]";
  const profileMediaItems = (
    profileViewIsContact ? activeMessages : Object.values(messagesByThread).flat()
  ).filter((m) => Boolean(m.attachmentLabel || m.attachmentUrl));
  const profileLocked =
    profileViewIsContact && activeThread
      ? lockedThreadIds.has(activeThread.id)
      : false;
  const profileFavorited =
    profileViewIsContact && activeThread
      ? favoriteThreadIds.has(activeThread.id)
      : false;

  const showMobileProfileScreen =
    mobileProfileTarget !== null ||
    (!mobileShowChat && navSection === "profile");

  const profileProps = {
    user,
    onUserUpdated: setUser,
    displayName: profileDisplayName,
    displaySubtitle: profileDisplaySub,
    initials: profileInitials,
    avatarGradient: profileGradient,
    isContactView: profileViewIsContact,
    messageCount: profileViewIsContact
      ? activeMessages.length
      : Object.values(messagesByThread).flat().length,
    chatCount: threads.length,
    mediaItems: profileMediaItems,
    soundEnabled,
    onToggleSound: () => setSoundEnabled((prev) => !prev),
    mediaVisible,
    onToggleMediaVisible: () => setMediaVisible((prev) => !prev),
    isFavorited: profileFavorited,
    onToggleFavorite: () => {
      if (activeThread) toggleFavorite(activeThread.id);
    },
    bookmarkedCount: bookmarkedMessageIds.size,
    onOpenBookmarks: () => {
      setShowBookmarkedOnly((prev) => !prev);
      setMobileProfileTarget(null);
    },
    isLocked: profileLocked,
    onToggleLock: () => {
      if (activeThread) toggleLock(activeThread.id);
    },
    onOpenEditProfile: () => setExternalModal("profile"),
    onMarkAllRead: handleMarkAllRead,
    appThemeId,
    onSelectAppTheme: handleSelectAppTheme,
    profileGlow: appTheme.profileGlow,
    externalModal,
    onClearExternalModal: () => setExternalModal(null),
  };

  return (
    <div
      style={appThemeStyle}
      className="flex h-[100dvh] w-full overflow-hidden bg-[var(--chat-bg)] text-[var(--chat-text)] transition-colors duration-200"
    >
      {/* WebRTC Audio/Video Call Modal + Incoming Call Banner */}
      <WebRtcCallOverlay
        status={webrtc.status}
        callType={webrtc.callType}
        peer={webrtc.peer}
        micMuted={webrtc.micMuted}
        cameraOff={webrtc.cameraOff}
        elapsedSeconds={webrtc.elapsedSeconds}
        localStream={webrtc.localStream}
        remoteStream={webrtc.remoteStream}
        onAccept={() => void webrtc.acceptCall()}
        onDecline={webrtc.declineCall}
        onEnd={webrtc.endCall}
        onToggleMic={webrtc.toggleMic}
        onToggleCamera={webrtc.toggleCamera}
      />

      {/* 1. Desktop Navigation Rail */}
      <aside
        className={`hidden w-[72px] shrink-0 flex-col items-center justify-between border-r border-[var(--chat-border)] bg-[var(--chat-rail-bg)] py-5 ${
          showDesktopSidebar ? "lg:flex" : "lg:hidden"
        }`}
      >
        <div className="flex flex-col items-center gap-6">
          <button
            type="button"
            onClick={() => {
              setNavSection("chats");
              setActiveTab("all");
            }}
            aria-label="H!. Chat Home"
            className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-[#8B2B58] to-[#5A1C46] text-base font-black text-[#FCE6CF] shadow-sm ring-1 ring-[var(--chat-border)] transition hover:scale-105"
          >
            H!
          </button>

          <nav className="flex flex-col items-center gap-2.5">
            {(
              [
                { id: "chats", label: "Chats" },
                { id: "calls", label: "Calls" },
                { id: "updates", label: "Updates" },
                { id: "profile", label: "Profile" },
              ] as const
            ).map((item) => {
              const active = navSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  title={item.label}
                  onClick={() => {
                    setNavSection(item.id);
                    if (item.id === "profile") {
                      setDesktopProfileMode("self");
                      setShowDesktopProfile(true);
                    }
                  }}
                  className={`relative flex h-11 w-11 items-center justify-center rounded-2xl transition ${
                    active
                      ? "bg-[var(--chat-pill-bg)] text-[var(--chat-pill-text)]"
                      : "text-[var(--chat-text-muted)] hover:bg-[var(--chat-surface-hover)] hover:text-[var(--chat-text)]"
                  }`}
                >
                  {item.id === "chats" && (
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      className="h-5 w-5"
                      fill={active ? "currentColor" : "none"}
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                    </svg>
                  )}
                  {item.id === "calls" && (
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      className="h-5 w-5"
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
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      className="h-5 w-5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                    >
                      <path d="M12 3a9 9 0 0 1 6.36 2.64" />
                      <path d="M21 12a9 9 0 0 1-2.64 6.36" />
                      <path d="M12 21a9 9 0 0 1-6.36-2.64" />
                      <path d="M3 12a9 9 0 0 1 2.64-6.36" />
                      <circle cx="12" cy="12" r="2.5" fill="currentColor" />
                    </svg>
                  )}
                  {item.id === "profile" && (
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
                      <circle cx="12" cy="8" r="4" />
                      <path d="M4 20c0-3.5 3.6-6 8-6s8 2.5 8 6" />
                    </svg>
                  )}
                  {item.id === "chats" && totalUnread > 0 && !active && (
                    <span className="absolute top-2 right-2 h-2 w-2 rounded-full bg-[#E5484D]" />
                  )}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => {
                setNewChatError(null);
                setNewChatOpen(true);
              }}
              title="New Message"
              className="mt-1 flex h-11 w-11 items-center justify-center rounded-full border border-[var(--chat-border)] bg-[var(--chat-surface)] text-xl font-light text-[var(--chat-text)] transition hover:bg-[var(--chat-surface-hover)]"
            >
              +
            </button>
          </nav>
        </div>

        <div className="flex flex-col items-center gap-3">
          <span
            title={
              socketConnected
                ? "Supabase Realtime Connected"
                : "Reconnecting Realtime..."
            }
            className={`h-2.5 w-2.5 rounded-full ${
              socketConnected ? "bg-emerald-400" : "bg-amber-300"
            }`}
          />
          <button
            type="button"
            onClick={() => setExternalModal("profile")}
            title="Profile Settings"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-[#8B2B58] to-[#5A1C46] text-xs font-bold text-white ring-2 ring-[var(--chat-accent-soft)] transition hover:scale-105"
          >
            {user.name.slice(0, 2).toUpperCase()}
          </button>
        </div>
      </aside>

      {/* Mobile Fullscreen Profile View (Screen 3) */}
      {showMobileProfileScreen && (
        <section className="flex h-full w-full md:hidden">
          <ChatProfilePanel
            {...profileProps}
            onBack={() => {
              setMobileProfileTarget(null);
              if (!mobileShowChat) setNavSection("chats");
            }}
          />
        </section>
      )}

      {/* 2. Conversation List Sidebar (Screen 2 on BOTH Desktop & Mobile) */}
      <section
        className={`relative flex h-full w-full shrink-0 flex-col border-r border-[var(--chat-border)] bg-[var(--chat-bg)] md:w-[340px] xl:w-[360px] ${
          mobileShowChat || showMobileProfileScreen
            ? showDesktopSidebar
              ? "hidden md:flex"
              : "hidden"
            : showDesktopSidebar
              ? "flex"
              : "flex md:hidden"
        }`}
      >
        {/* Warm ambient radial glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background: appTheme.sidebarGlow,
          }}
        />

        {/* Top Header (same Screen 2 layout on mobile & desktop) */}
        <div className="relative z-20 flex items-center justify-between px-4 pt-5 pb-3">
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-[var(--chat-text)]">
              {navSection === "calls"
                ? "Calls"
                : navSection === "updates"
                  ? "Updates"
                  : "Chats"}
            </h1>
            <span
              title={socketConnected ? "Live" : "Syncing"}
              className={`h-2 w-2 rounded-full ${
                socketConnected ? "bg-emerald-400" : "bg-amber-300"
              }`}
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSearchOpen((prev) => !prev)}
              aria-label="Search chats"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--chat-border)] bg-[var(--chat-surface)] text-[var(--chat-text)] backdrop-blur-md transition hover:bg-[var(--chat-surface-hover)]"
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

            <button
              type="button"
              onClick={() => {
                setNoteDraft(myNote);
                setEditingNote(true);
              }}
              aria-label="Update status note"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--chat-border)] bg-[var(--chat-surface)] text-[var(--chat-text)] backdrop-blur-md transition hover:bg-[var(--chat-surface-hover)]"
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

            <ChatTopMenu
              user={user}
              onUserUpdated={setUser}
              soundEnabled={soundEnabled}
              onToggleSound={() => setSoundEnabled((prev) => !prev)}
              onMarkAllRead={handleMarkAllRead}
              appThemeId={appThemeId}
              onSelectAppTheme={handleSelectAppTheme}
              externalModal={externalModal}
              onClearExternalModal={() => setExternalModal(null)}
            />

            <button
              type="button"
              onClick={() => setShowDesktopSidebar(false)}
              aria-label="Close sidebar for fullscreen chat"
              title="Close sidebar (Fullscreen chat)"
              className="hidden h-10 w-10 items-center justify-center rounded-full border border-[var(--chat-border)] bg-[var(--chat-surface)] text-[var(--chat-text-muted)] backdrop-blur-md transition hover:bg-[var(--chat-surface-hover)] hover:text-[var(--chat-text)] md:flex"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-4 w-4"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
        </div>

        {/* Expandable Search Bar */}
        {searchOpen && (
          <div className="relative z-10 px-4 pb-2">
            <div className="relative">
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--chat-text-faint)]"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.3-4.3" />
              </svg>
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search chats or @username"
                className="w-full rounded-full border border-[var(--chat-border)] bg-[var(--chat-surface)] py-2 pr-4 pl-10 text-sm text-[var(--chat-text)] outline-none backdrop-blur-md transition placeholder:text-[var(--chat-text-faint)] focus:border-[var(--chat-accent-soft)]"
              />
            </div>
          </div>
        )}

        {/* Vertical Story Cards Row (Same on Desktop & Mobile!) */}
        {navSection !== "calls" && (
          <div className="relative z-10 flex gap-3 overflow-x-auto px-4 pt-1 pb-3">
            <button
              type="button"
              onClick={() => {
                setNoteDraft(myNote);
                setEditingNote(true);
              }}
              className="flex shrink-0 flex-col items-center gap-1.5"
            >
              <div className="flex h-[74px] w-[58px] items-center justify-center rounded-2xl border border-dashed border-[var(--chat-border)] bg-[var(--chat-surface)] text-lg font-medium text-[var(--chat-text-muted)] backdrop-blur-xs transition hover:border-[var(--chat-accent-soft)]">
                +
              </div>
              <span className="text-[11px] font-medium text-[var(--chat-text-muted)]">
                You
              </span>
            </button>

            <div className="my-2 w-px shrink-0 bg-[var(--chat-border)]" />

            {threads.map((t, idx) => (
              <button
                key={t.id}
                type="button"
                onClick={() => selectThread(t.id)}
                className="flex shrink-0 flex-col items-center gap-1.5"
              >
                <div
                  className={`relative flex h-[74px] w-[58px] flex-col justify-between overflow-hidden rounded-2xl bg-gradient-to-br ${t.avatarBg} p-1.5 shadow-md ring-1 ring-[var(--chat-border)] transition hover:scale-[1.03]`}
                >
                  <span className="ml-auto flex h-4 min-w-4 items-center justify-center rounded-full bg-black/45 px-1 text-[9px] font-bold text-white">
                    {t.unreadCount > 0 ? t.unreadCount : idx + 1}
                  </span>
                  <span className="text-left text-xs font-extrabold text-white/95">
                    {t.initials}
                  </span>
                </div>
                <span className="max-w-[58px] truncate text-[11px] font-medium text-[var(--chat-text-muted)]">
                  {t.isSelf ? "Saved" : t.name.split(" ")[0]}
                </span>
              </button>
            ))}
          </div>
        )}

        {/* Filter Pill Chips (Same on Desktop & Mobile!) */}
        {navSection !== "calls" && navSection !== "updates" && (
          <div className="relative z-10 flex gap-2 overflow-x-auto px-4 pt-1 pb-2.5">
            {(
              [
                { id: "all", label: "All" },
                { id: "favorites", label: "Favorites" },
                {
                  id: "unread",
                  label: totalUnread > 0 ? `Unread (${totalUnread})` : "Unread",
                },
                { id: "people", label: "Direct" },
              ] as const
            ).map((chip) => {
              const active = activeTab === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setActiveTab(chip.id)}
                  className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                    active
                      ? "bg-[var(--chat-pill-bg)] text-[var(--chat-pill-text)]"
                      : "border border-[var(--chat-border)] bg-[var(--chat-surface)] text-[var(--chat-text-muted)] backdrop-blur-xs hover:bg-[var(--chat-surface-hover)]"
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>
        )}

        {/* Scrollable List Body (Chats / Updates / Calls) */}
        <div className="relative z-10 flex-1 overflow-y-auto px-2 pb-24 md:pb-4">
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
                  {user.name.slice(0, 2).toUpperCase()}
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
                      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${t.avatarBg} text-sm font-bold text-white ring-2 ring-[var(--chat-accent-soft)]`}
                    >
                      {t.initials}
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
                          className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${t.avatarBg} text-xs font-bold text-white`}
                        >
                          {t.initials}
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
            </div>
          ) : (
            filteredThreads.map((thread) => {
              const isSelected = activeThread?.id === thread.id;
              const peerOnline =
                !thread.isSelf && onlineUserIds.has(thread.peerId);
              const peerTyping = Boolean(typingByThread[thread.id]);

              return (
                <button
                  key={thread.id}
                  type="button"
                  onClick={() => selectThread(thread.id)}
                  className={`flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition ${
                    isSelected
                      ? "bg-[var(--chat-surface-strong)]"
                      : "hover:bg-[var(--chat-surface)]"
                  }`}
                >
                  <div
                    className={`relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${thread.avatarBg} text-sm font-bold text-white`}
                  >
                    {thread.initials}
                    {peerOnline && (
                      <span className="absolute right-0 bottom-0 h-3 w-3 rounded-full border-2 border-[var(--chat-bg)] bg-emerald-400" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-bold text-[var(--chat-text)]">
                        {thread.name}
                      </span>
                      <span className="shrink-0 text-[11px] text-[var(--chat-text-faint)]">
                        {thread.lastMessageTime}
                      </span>
                    </div>

                    <div className="mt-0.5 flex items-center justify-between gap-2">
                      <p
                        className={`flex min-w-0 items-center gap-1 truncate text-xs ${
                          peerTyping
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
                              className={`shrink-0 font-bold ${
                                thread.lastMessageRead
                                  ? "text-[var(--chat-accent-soft)]"
                                  : "text-[var(--chat-text-faint)]"
                              }`}
                            >
                              {thread.lastMessageRead ? "✓✓" : "✓"}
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
                          <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#E5484D] px-1.5 text-[10px] font-bold text-white">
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

        {/* Mobile Floating Pill Dock + Separate Circular + Button */}
        <div className="pointer-events-none fixed inset-x-0 bottom-5 z-30 flex items-center justify-center gap-3 px-4 md:hidden">
          <nav className="pointer-events-auto flex max-w-[300px] flex-1 items-center justify-between rounded-full border border-[var(--chat-border)] bg-[var(--chat-dock-bg)] px-2 py-1.5 shadow-[0_18px_40px_rgba(0,0,0,0.28)] backdrop-blur-xl">
            {(
              [
                { id: "chats", label: "Chats" },
                { id: "calls", label: "Call" },
                { id: "updates", label: "Updates" },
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
                    setNavSection(item.id);
                  }}
                  className={`relative flex flex-col items-center justify-center gap-0.5 rounded-full px-3.5 py-1.5 text-[10px] font-semibold transition ${
                    active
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
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      className="h-4 w-4"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                    >
                      <path d="M12 3a9 9 0 0 1 6.36 2.64" />
                      <path d="M21 12a9 9 0 0 1-2.64 6.36" />
                      <path d="M12 21a9 9 0 0 1-6.36-2.64" />
                      <path d="M3 12a9 9 0 0 1 2.64-6.36" />
                      <circle cx="12" cy="12" r="2.5" fill="currentColor" />
                    </svg>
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
                    <span className="absolute top-1.5 right-3 h-2 w-2 rounded-full bg-[#E5484D]" />
                  )}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={() => {
              setNewChatError(null);
              setNewChatOpen(true);
            }}
            aria-label="New chat"
            className="pointer-events-auto flex h-13 w-13 shrink-0 items-center justify-center rounded-full border border-[var(--chat-border)] bg-[var(--chat-dock-bg)] text-2xl font-light text-[var(--chat-text)] shadow-[0_14px_30px_rgba(0,0,0,0.25)] backdrop-blur-xl transition active:scale-95"
          >
            +
          </button>
        </div>
      </section>

      {/* 3. Active Chat Area (Theme-Aware on BOTH Desktop & Mobile) */}
      <section
        style={activeChatStyle}
        className={`relative flex h-full flex-1 flex-col bg-[var(--chat-bg)] text-[var(--chat-text)] ${
          mobileShowChat && !showMobileProfileScreen ? "flex" : "hidden md:flex"
        }`}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background: resolvedChatBackground,
          }}
        />

        {activeThread ? (
          <>
            {/* Top Frosted Chat Header */}
            <header className="relative z-20 flex h-16 shrink-0 items-center justify-between border-b border-[var(--chat-border)] bg-[var(--chat-header-bg)] px-2.5 text-[var(--chat-text)] backdrop-blur-xl sm:px-5">
              <div className="flex min-w-0 items-center gap-2">
                {!showDesktopSidebar && (
                  <button
                    type="button"
                    onClick={() => setShowDesktopSidebar(true)}
                    aria-label="Open chats sidebar"
                    title="Show Chats sidebar"
                    className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--chat-border)] bg-[var(--chat-surface)] text-[var(--chat-text)] transition hover:bg-[var(--chat-surface-hover)] md:flex"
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
                  className="flex min-w-0 items-center gap-2.5 text-left"
                >
                  <div
                    className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${activeThread.avatarBg} text-xs font-bold text-white`}
                  >
                    {activeThread.initials}
                    {isThreadPeerOnline && !activeThread.isSelf && (
                      <span className="absolute right-0 bottom-0 h-2.5 w-2.5 rounded-full border-2 border-[var(--chat-bg)] bg-emerald-400" />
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
                          : `${activeThread.handle} · ${
                              isThreadPeerOnline ? "online" : "offline"
                            }`}
                    </p>
                  </div>
                </button>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => handleCallClick("video")}
                  aria-label="WebRTC video call"
                  title="Video Call (WebRTC)"
                  className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--chat-text-muted)] transition hover:bg-[var(--chat-surface-hover)] hover:text-[var(--chat-text)]"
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
                    <polygon points="23 7 16 12 23 17 23 7" />
                    <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
                  </svg>
                </button>

                <button
                  type="button"
                  onClick={() => handleCallClick("audio")}
                  aria-label="WebRTC audio call"
                  title="Audio Call (WebRTC)"
                  className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--chat-text-muted)] transition hover:bg-[var(--chat-surface-hover)] hover:text-[var(--chat-text)]"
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
                  className={`hidden h-9 w-9 items-center justify-center rounded-full transition md:flex ${
                    showDesktopProfile
                      ? "bg-[var(--chat-surface-strong)] text-[var(--chat-text)]"
                      : "text-[var(--chat-text-muted)] hover:bg-[var(--chat-surface-hover)] hover:text-[var(--chat-text)]"
                  }`}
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
                    <line x1="12" y1="16" x2="12" y2="12" />
                    <line x1="12" y1="8" x2="12.01" y2="8" />
                  </svg>
                </button>

                <ChatInsideMenu
                  contactName={activeThread.name}
                  isMuted={isActiveMuted}
                  isBlocked={isActiveBlocked}
                  activeThemeId={activeThemeId}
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
                    setBlockedThreadIds((prev) => {
                      const next = new Set(prev);
                      if (next.has(id)) next.delete(id);
                      else next.add(id);
                      return next;
                    });
                  }}
                  onSelectTheme={(themeId) => {
                    setThemeByThread((prev) => ({
                      ...prev,
                      [activeThread.id]: themeId,
                    }));
                  }}
                  onReportSubmit={(reason) => {
                    setChatNotice(
                      `Reported ${activeThread.name} (${reason}). Thank you for keeping H!. safe.`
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

            {/* Message Feed (Theme-Aware Bubbles on Desktop & Mobile) */}
            <div
              onClick={() => {
                if (actionMsgId) setActionMsgId(null);
                if (emojiMenuOpen) setEmojiMenuOpen(false);
              }}
              className="relative z-10 flex-1 overflow-y-auto px-3.5 py-4 sm:px-6 sm:py-5"
            >
              <div className="flex w-full flex-col gap-3">
                <div className="my-2 flex justify-center">
                  <span className="rounded-full bg-[var(--chat-surface)] px-3.5 py-1 text-[11px] font-semibold text-[var(--chat-text-muted)] backdrop-blur-xs">
                    Today
                  </span>
                </div>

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

                    return (
                      <div
                        key={msg.id}
                        className={`group flex items-end gap-2 ${
                          isMe ? "justify-end" : "justify-start"
                        }`}
                      >
                        {!isMe && (
                          <div
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${activeThread.avatarBg} text-[10px] font-bold text-white`}
                          >
                            {activeThread.initials}
                          </div>
                        )}

                        {isMe && !msg.id.startsWith("temp_") && (
                          <div className="hidden items-center gap-1 opacity-0 transition group-hover:opacity-100 sm:flex">
                            {!isDeleted && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setReplyTo(msg)}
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

                        <div className="relative max-w-[82%] sm:max-w-[70%]">
                          {reactingMsgId === msg.id && !isDeleted && (
                            <div
                              className={`absolute -top-10 z-20 flex items-center gap-1 rounded-full border border-[var(--chat-border)] bg-[var(--chat-popover-bg)] px-2.5 py-1 shadow-xl backdrop-blur-md ${
                                isMe ? "right-0" : "left-0"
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

                          {showActionBar && !msg.id.startsWith("temp_") && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className={`mb-1.5 flex flex-wrap items-center gap-1.5 rounded-2xl border border-[var(--chat-border)] bg-[var(--chat-popover-bg)] px-2.5 py-1 text-[var(--chat-text)] shadow-xl backdrop-blur-md ${
                                isMe ? "ml-auto w-fit" : "w-fit"
                              }`}
                            >
                              {!isDeleted && (
                                <>
                                  {QUICK_EMOJIS.slice(0, 4).map((emoji) => (
                                    <button
                                      key={emoji}
                                      type="button"
                                      onClick={() =>
                                        void handleToggleReaction(msg.id, emoji)
                                      }
                                      className="p-0.5 text-sm"
                                    >
                                      {emoji}
                                    </button>
                                  ))}
                                  <span className="h-3.5 w-px bg-[var(--chat-border)]" />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setReplyTo(msg);
                                      setActionMsgId(null);
                                    }}
                                    className="px-1.5 text-xs font-semibold text-[var(--chat-accent-soft)]"
                                  >
                                    Reply
                                  </button>
                                  {canEditText && (
                                    <button
                                      type="button"
                                      onClick={() => startEditMessage(msg)}
                                      className="px-1.5 text-xs font-semibold text-[var(--chat-text)]"
                                    >
                                      Edit
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => void handlePin(msg.id)}
                                    className="px-1 text-xs font-semibold text-[var(--chat-text)]"
                                  >
                                    Pin
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => toggleBookmark(msg.id)}
                                    className="px-1 text-xs font-semibold text-[var(--chat-accent-soft)]"
                                  >
                                    {bookmarkedMessageIds.has(msg.id)
                                      ? "Saved"
                                      : "Save"}
                                  </button>
                                </>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setActionMsgId(null);
                                  setDeleteTargetMsg(msg);
                                }}
                                className="px-1.5 text-xs font-semibold text-[#E5484D]"
                              >
                                Delete
                              </button>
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
                            (msg.attachmentUrl || msg.attachmentLabel) &&
                            mediaVisible && (
                            <>
                              {msg.attachmentType === "image" && msg.attachmentUrl ? (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setLightboxImageUrl(msg.attachmentUrl ?? null);
                                  }}
                                  className="mb-1.5 block overflow-hidden rounded-2xl border border-[var(--chat-border)] shadow-md transition hover:opacity-95"
                                >
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    src={msg.attachmentUrl}
                                    alt={msg.attachmentLabel || "Photo"}
                                    className="max-h-72 w-full max-w-[290px] object-cover"
                                  />
                                </button>
                              ) : msg.attachmentType === "video" &&
                                msg.attachmentUrl ? (
                                <div
                                  onClick={(e) => e.stopPropagation()}
                                  className="mb-1.5 overflow-hidden rounded-2xl border border-[var(--chat-border)] bg-black shadow-md"
                                >
                                  <video
                                    src={msg.attachmentUrl}
                                    controls
                                    playsInline
                                    className="max-h-72 w-full max-w-[300px]"
                                  />
                                </div>
                              ) : msg.attachmentType === "audio" &&
                                msg.attachmentUrl ? null : msg.attachmentType ===
                                  "file" && msg.attachmentUrl ? (
                                <a
                                  href={msg.attachmentUrl}
                                  download={msg.attachmentLabel || "file"}
                                  onClick={(e) => e.stopPropagation()}
                                  className="mb-1.5 flex items-center gap-2.5 rounded-2xl border border-[var(--chat-border)] bg-[var(--chat-surface)] px-3 py-2.5 text-xs text-[var(--chat-text)] transition hover:bg-[var(--chat-surface-hover)]"
                                >
                                  <svg
                                    aria-hidden="true"
                                    viewBox="0 0 24 24"
                                    className="h-5 w-5 shrink-0 text-[var(--chat-accent-soft)]"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="2"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                  >
                                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                                    <polyline points="14 2 14 8 20 8" />
                                  </svg>
                                  <span className="min-w-0 flex-1 truncate font-semibold">
                                    {msg.attachmentLabel || "Download file"}
                                  </span>
                                  <span className="shrink-0 font-bold text-[var(--chat-accent-soft)]">
                                    Save
                                  </span>
                                </a>
                              ) : (
                                <div className="relative my-2 flex items-center justify-center py-2">
                                  <div className="h-28 w-24 -rotate-6 rounded-2xl border border-white/20 bg-gradient-to-br from-[#D66870]/80 to-[#78244C]/90 shadow-lg" />
                                  <div className="z-10 -mx-6 flex h-32 w-28 flex-col items-center justify-center rounded-2xl border border-white/30 bg-gradient-to-br from-[#FCE6CF] via-[#E9A87B] to-[#8B2B58] p-2 text-center shadow-xl">
                                    <svg
                                      aria-hidden="true"
                                      viewBox="0 0 24 24"
                                      className="mb-1 h-6 w-6 text-white"
                                      fill="none"
                                      stroke="currentColor"
                                      strokeWidth="2"
                                    >
                                      <rect x="3" y="3" width="18" height="18" rx="2" />
                                      <circle cx="8.5" cy="8.5" r="1.5" />
                                      <polyline points="21 15 16 10 5 21" />
                                    </svg>
                                    <span className="w-full truncate text-[10px] font-bold text-white">
                                      {msg.attachmentLabel}
                                    </span>
                                  </div>
                                  <div className="h-28 w-24 rotate-6 rounded-2xl border border-white/20 bg-gradient-to-br from-[#E39B4B]/80 to-[#5A1C46]/90 shadow-lg" />
                                </div>
                              )}
                            </>
                          )}

                          <div
                            onClick={(e) => {
                              e.stopPropagation();
                              setActionMsgId(showActionBar ? null : msg.id);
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
                            className={`cursor-pointer rounded-2xl border border-[var(--chat-border)] px-4 py-2.5 text-sm leading-relaxed shadow-sm ${
                              isMe
                                ? "rounded-br-sm"
                                : "rounded-bl-sm backdrop-blur-md"
                            }`}
                          >
                            {!isMe && (
                              <p className="mb-0.5 text-[11px] font-semibold text-[var(--chat-accent-soft)]">
                                {activeThread.name}
                              </p>
                            )}
                            {isDeleted ? (
                              <p className="flex items-center gap-1.5 text-xs italic opacity-75">
                                <span aria-hidden="true">🚫</span>
                                <span>This message was deleted</span>
                              </p>
                            ) : msg.attachmentType === "audio" &&
                              msg.attachmentUrl ? (
                              <VoiceMessagePlayer
                                src={msg.attachmentUrl}
                                durationSeconds={msg.attachmentDuration}
                                isMe={isMe}
                              />
                            ) : (
                              <p className="whitespace-pre-wrap">{msg.text}</p>
                            )}
                            <div
                              style={{
                                color: isMe
                                  ? "var(--chat-bubble-me-muted)"
                                  : "var(--chat-bubble-them-muted)",
                              }}
                              className="mt-1 flex items-center justify-end gap-1.5 text-[10px]"
                            >
                              {msg.edited && !isDeleted && (
                                <span className="italic opacity-80">Edited</span>
                              )}
                              <span>{msg.time}</span>
                              {!msg.id.startsWith("temp_") && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setActionMsgId(showActionBar ? null : msg.id);
                                  }}
                                  aria-label="Message options"
                                  title="Options (Edit / Delete)"
                                  className="rounded px-1 opacity-65 transition hover:bg-white/10 hover:opacity-100"
                                >
                                  ⋯
                                </button>
                              )}
                              {isMe && !isDeleted && (
                                <span
                                  className={`font-bold ${
                                    msg.read ? "text-[var(--chat-accent-soft)]" : ""
                                  }`}
                                >
                                  {msg.id.startsWith("temp_")
                                    ? "…"
                                    : msg.read
                                      ? "✓✓"
                                      : "✓"}
                                </span>
                              )}
                            </div>
                          </div>

                          {!isDeleted && msg.reactions.length > 0 && (
                            <div
                              className={`mt-1 flex flex-wrap gap-1 ${
                                isMe ? "justify-end" : "justify-start"
                              }`}
                            >
                              {msg.reactions.map((r) => (
                                <button
                                  key={r.emoji}
                                  type="button"
                                  onClick={() =>
                                    void handleToggleReaction(msg.id, r.emoji)
                                  }
                                  className={`rounded-full border px-2 py-0.5 text-xs backdrop-blur-md transition hover:scale-105 ${
                                    r.reactedByMe
                                      ? "border-[var(--chat-accent-soft)] bg-[var(--chat-surface-strong)] text-[var(--chat-text)]"
                                      : "border-[var(--chat-border)] bg-[var(--chat-surface)] text-[var(--chat-text)]"
                                  }`}
                                >
                                  {r.emoji} {r.count > 1 ? r.count : ""}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>

                        {!isMe && !msg.id.startsWith("temp_") && (
                          <div className="hidden items-center gap-1 opacity-0 transition group-hover:opacity-100 sm:flex">
                            {!isDeleted && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setReplyTo(msg)}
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
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${activeThread.avatarBg} text-[10px] font-bold text-white`}
                    >
                      {activeThread.initials}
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

                <div ref={messagesEndRef} />
              </div>
            </div>

            {/* Bottom Frosted Composer + Separate Circular + / Send Button (Same on Desktop & Mobile!) */}
            <div className="relative z-20 shrink-0 px-3 py-3 sm:px-5">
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
                    onClick={() => {
                      setBlockedThreadIds((prev) => {
                        const next = new Set(prev);
                        next.delete(activeThread.id);
                        return next;
                      });
                    }}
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
                  accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.txt,.zip"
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
                    onSelectEmoji={(emoji) =>
                      handleDraftChange(`${draft}${emoji}`)
                    }
                    onClose={() => setEmojiMenuOpen(false)}
                  />
                )}

                <div className="flex min-w-0 flex-1 items-center gap-1 rounded-full border border-[var(--chat-border)] bg-[var(--chat-surface)] px-2.5 py-1.5 backdrop-blur-md focus-within:border-[var(--chat-accent-soft)]">
                  <button
                    type="button"
                    onClick={() => setEmojiMenuOpen((prev) => !prev)}
                    aria-label="Insert emoji"
                    title="Emojis"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--chat-text-muted)] transition hover:bg-[var(--chat-surface-hover)] hover:text-[var(--chat-text)]"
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
                  </button>

                  <input
                    ref={messageInputRef}
                    type="text"
                    value={draft}
                    onChange={(e) => handleDraftChange(e.target.value)}
                    onBlur={() => emitTyping(false)}
                    placeholder={
                      editingMessage ? "Edit your message..." : "Type here"
                    }
                    className="min-w-0 flex-1 bg-transparent py-1.5 text-sm text-[var(--chat-text)] outline-none placeholder:text-[var(--chat-text-faint)]"
                  />

                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => fileInputRef.current?.click()}
                    aria-label="Send media or file"
                    title="Send Photo, Video, or File"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--chat-text-muted)] transition hover:bg-[var(--chat-surface-hover)] hover:text-[var(--chat-text)] disabled:opacity-50"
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
                      <path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48" />
                    </svg>
                  </button>

                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => setCameraOpen(true)}
                    aria-label="Open camera to take photo"
                    title="Take Photo with Camera"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--chat-text-muted)] transition hover:bg-[var(--chat-surface-hover)] hover:text-[var(--chat-text)] disabled:opacity-50"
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

                {draft.trim() ? (
                  <button
                    type="submit"
                    disabled={sending}
                    aria-label="Send message"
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
                ) : (
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => void startVoiceRecording()}
                    aria-label="Record voice message"
                    title="Record Voice Message"
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--chat-accent)] text-white shadow-lg transition hover:bg-[var(--chat-accent-hover)] active:scale-95 disabled:opacity-60"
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
                      <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
                      <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                      <line x1="12" y1="19" x2="12" y2="22" />
                    </svg>
                  </button>
                )}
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

      {/* 4. Desktop Screen 3 Right Panel (Profile / Contact Info) */}
      {showDesktopProfile && (
        <aside className="hidden h-full w-[300px] shrink-0 border-l border-[var(--chat-border)] md:block xl:w-[330px]">
          <ChatProfilePanel
            {...profileProps}
            onBack={() => setShowDesktopProfile(false)}
          />
        </aside>
      )}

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
              Saved to your H!. profile status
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
                  Select any registered H!. user or search by @username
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
                placeholder="@username or email"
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
              {loadingUsers ? (
                <p className="py-6 text-center text-xs text-[var(--chat-text-faint)]">
                  Searching users...
                </p>
              ) : directoryUsers.length === 0 ? (
                <p className="py-6 text-center text-xs text-[var(--chat-text-faint)]">
                  No matching registered users found.
                </p>
              ) : (
                directoryUsers.map((person) => (
                  <button
                    key={person.id}
                    type="button"
                    onClick={() => void startChatWith({ recipientId: person.id })}
                    className="flex w-full items-center gap-3 rounded-2xl px-3 py-2 text-left transition hover:bg-[var(--chat-surface-hover)]"
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#8B2B58] to-[#5A1C46] text-xs font-bold text-white">
                      {person.name.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-[var(--chat-text)]">
                        {person.id === user.id
                          ? `${person.name} (Saved Messages)`
                          : person.name}
                      </p>
                      <p className="truncate text-xs text-[var(--chat-accent-soft)]">
                        {person.username ? `@${person.username}` : person.email}
                      </p>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
      {/* Camera Photo Capture Modal */}
      <CameraCaptureModal
        open={cameraOpen}
        sending={sending}
        onClose={() => setCameraOpen(false)}
        onPickFromDevice={() => fileInputRef.current?.click()}
        onSendPhoto={(file, caption) =>
          uploadAndSendFile(file, caption, "image")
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
    </div>
  );
}
