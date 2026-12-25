"use client";

import { useEffect, useRef, useState } from "react";
import { AvatarContent } from "@/components/chat/user-avatar";
import { getAvatarGradient } from "@/lib/chat/avatar";
import type {
  CallPeerInfo,
  CallStatus,
  CallType,
  ConferenceParticipant,
} from "@/components/chat/use-webrtc-call";

function RemoteAudioSink({
  stream,
  muted,
}: {
  stream: MediaStream | null;
  muted: boolean;
}) {
  const audioRef = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.srcObject = stream ?? null;
    el.muted = muted;
    if (stream) {
      void el.play().catch(() => {});
    }
  }, [stream, muted]);
  return <audio ref={audioRef} autoPlay />;
}

function ConferenceVideoTile({
  participant,
  videoFitCover,
}: {
  participant: ConferenceParticipant;
  videoFitCover: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const hasVideo = Boolean(
    participant.remoteStream &&
      participant.remoteStream.getVideoTracks().length > 0
  );

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    el.srcObject = participant.remoteStream ?? null;
    if (participant.remoteStream) {
      void el.play().catch(() => {});
    }
  }, [participant.remoteStream]);

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-2xl border border-white/10 bg-black/30">
      {participant.remoteStream && (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          className={`h-full w-full transition-opacity ${
            videoFitCover ? "object-cover" : "object-contain bg-black"
          } ${hasVideo ? "opacity-100" : "opacity-0"}`}
        />
      )}
      {!hasVideo && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[var(--chat-rail-bg,#452F56)]/80">
          <div
            className={`flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br ${getAvatarGradient(participant.peer.id)} text-lg font-bold text-[#232234] shadow-lg`}
          >
            <AvatarContent
              avatarUrl={participant.peer.avatarUrl}
              name={participant.peer.name}
              initials={participant.peer.initials}
            />
          </div>
          <span className="text-xs font-medium text-white/80">
            {participant.status === "outgoing"
              ? participant.ringing
                ? "Ringing..."
                : "Calling..."
              : "Camera off"}
          </span>
        </div>
      )}
      <span className="pointer-events-none absolute bottom-2.5 left-3 rounded-full bg-black/50 px-2.5 py-0.5 text-xs font-semibold text-white backdrop-blur-xs">
        {participant.peer.name}
      </span>
    </div>
  );
}

export interface CallInviteContact {
  id: string;
  peerId: string;
  name: string;
  handle: string;
  initials: string;
  avatarUrl?: string | null;
  online?: boolean;
}

interface WebRtcCallOverlayProps {
  status: CallStatus;
  callType: CallType;
  peer: CallPeerInfo | null;
  participants?: ConferenceParticipant[];
  peerOnline?: boolean;
  peerRinging?: boolean;
  micMuted: boolean;
  cameraOff: boolean;
  speakerOn?: boolean;
  elapsedSeconds: number;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  onAccept: () => void;
  onDecline: () => void;
  onEnd: () => void;
  onToggleMic: () => void;
  onToggleCamera: () => void;
  onToggleSpeaker?: () => void;
  onSwitchCamera?: () => void;
  onSwitchCallType?: (nextType: CallType) => void;
  minimized?: boolean;
  onToggleMinimize?: (minimized: boolean) => void;
  onOpenCallChat?: () => void;
  contacts?: CallInviteContact[];
  onAddParticipant?: (contact: CallInviteContact) => Promise<void> | void;
  onInviteContactToCall?: (
    threadId: string,
    inviteText: string
  ) => Promise<void> | void;
  onCallContactInstead?: (contact: CallInviteContact) => void;
}

function formatDuration(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60)
    .toString()
    .padStart(2, "0");
  const secs = (totalSeconds % 60).toString().padStart(2, "0");
  return `${mins}:${secs}`;
}

export function WebRtcCallOverlay({
  status,
  callType,
  peer,
  participants = [],
  peerOnline = false,
  peerRinging = false,
  micMuted,
  cameraOff,
  speakerOn = false,
  elapsedSeconds,
  localStream,
  remoteStream,
  onAccept,
  onDecline,
  onEnd,
  onToggleMic,
  onToggleCamera,
  onToggleSpeaker,
  onSwitchCamera,
  onSwitchCallType,
  minimized = false,
  onToggleMinimize,
  onOpenCallChat,
  contacts = [],
  onAddParticipant,
  onInviteContactToCall,
  onCallContactInstead,
}: WebRtcCallOverlayProps) {
  const mainVideoRef = useRef<HTMLVideoElement>(null);
  const popupVideoRef = useRef<HTMLVideoElement>(null);
  const remoteAudioRef = useRef<HTMLAudioElement>(null);
  const pipCardRef = useRef<HTMLDivElement>(null);
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    width: number;
    height: number;
    moved: boolean;
  } | null>(null);

  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [hasNativeSpeakerBridge, setHasNativeSpeakerBridge] = useState(false);
  const [keypadOpen, setKeypadOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [dtmfDigits, setDtmfDigits] = useState("");
  const [overlayNotice, setOverlayNotice] = useState<string | null>(null);
  const [swapVideos, setSwapVideos] = useState(false);
  const [videoFitCover, setVideoFitCover] = useState(true);
  const [controlsHidden, setControlsHidden] = useState(false);
  const [pipPos, setPipPos] = useState<{ x: number; y: number } | null>(null);
  const [addCallOpen, setAddCallOpen] = useState(false);
  const [addCallQuery, setAddCallQuery] = useState("");
  const [invitedThreadIds, setInvitedThreadIds] = useState<Set<string>>(
    () => new Set()
  );

  useEffect(() => {
    void Promise.resolve().then(() => {
      setHasNativeSpeakerBridge(
        typeof window !== "undefined" &&
          Boolean(window.HieeNativeCall?.setSpeakerphoneOn)
      );
    });
  }, []);

  useEffect(() => {
    if (status === "idle") {
      void Promise.resolve().then(() => {
        setSwapVideos(false);
        setVideoFitCover(true);
        setControlsHidden(false);
        setPipPos(null);
        setAddCallOpen(false);
        setAddCallQuery("");
        setInvitedThreadIds(new Set());
        setSpeakerMuted(false);
        setKeypadOpen(false);
        setMoreMenuOpen(false);
      });
    }
  }, [status]);

  useEffect(() => {
    void Promise.resolve().then(() => {
      setPipPos(null);
      setControlsHidden(false);
      setMoreMenuOpen(false);
    });
  }, [minimized]);

  const hasRemoteVideoTrack = Boolean(
    remoteStream && remoteStream.getVideoTracks().length > 0
  );
  const hasLocalVideoTrack = Boolean(
    localStream && localStream.getVideoTracks().length > 0
  );

  // Before remote video arrives, always show your own camera fullscreen (like WhatsApp)
  const showingSelfMain =
    callType === "video" &&
    !minimized &&
    (!hasRemoteVideoTrack || swapVideos);

  const mainStream =
    callType === "video"
      ? minimized
        ? remoteStream
        : showingSelfMain
          ? localStream
          : remoteStream
      : null;

  // Show movable popup when both streams are active or when peer video is main
  const popupStream =
    callType === "video" && !minimized && hasRemoteVideoTrack
      ? showingSelfMain
        ? remoteStream
        : localStream
      : null;

  useEffect(() => {
    const el = mainVideoRef.current;
    if (!el) return;
    el.srcObject = mainStream ?? null;
    if (mainStream) {
      void el.play().catch(() => {});
    }
  }, [mainStream, status, callType, minimized, showingSelfMain]);

  useEffect(() => {
    const el = popupVideoRef.current;
    if (!el) return;
    el.srcObject = popupStream ?? null;
    if (popupStream) {
      void el.play().catch(() => {});
    }
  }, [popupStream, status, callType, minimized, showingSelfMain]);

  useEffect(() => {
    const resumeVideos = () => {
      if (mainVideoRef.current && mainStream) {
        void mainVideoRef.current.play().catch(() => {});
      }
      if (popupVideoRef.current && popupStream) {
        void popupVideoRef.current.play().catch(() => {});
      }
    };
    const handleVisibility = () => {
      if (document.visibilityState === "visible") resumeVideos();
    };
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("hiee-app-resumed", resumeVideos);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("hiee-app-resumed", resumeVideos);
    };
  }, [mainStream, popupStream]);

  useEffect(() => {
    if (remoteAudioRef.current && remoteStream) {
      remoteAudioRef.current.srcObject = remoteStream;
      remoteAudioRef.current.muted = hasNativeSpeakerBridge
        ? false
        : speakerMuted;
      void remoteAudioRef.current.play().catch(() => {});
    }
  }, [
    remoteStream,
    status,
    callType,
    speakerMuted,
    minimized,
    hasNativeSpeakerBridge,
  ]);

  function showNotice(message: string) {
    setOverlayNotice(message);
    setTimeout(() => {
      setOverlayNotice((prev) => (prev === message ? null : prev));
    }, 2400);
  }

  function handleSpeakerButtonPress() {
    if (hasNativeSpeakerBridge && onToggleSpeaker) {
      const next = !speakerOn;
      onToggleSpeaker();
      showNotice(next ? "Speaker on" : "Earpiece on");
      return;
    }
    const nextMuted = !speakerMuted;
    setSpeakerMuted(nextMuted);
    if (remoteAudioRef.current) {
      remoteAudioRef.current.muted = nextMuted;
    }
    showNotice(nextMuted ? "Speaker muted" : "Speaker unmuted");
  }

  async function handleCopyInvite() {
    if (!peer) return;
    const url =
      typeof window !== "undefined"
        ? `${window.location.origin}/chat?call=${encodeURIComponent(peer.conversationId)}`
        : `/chat?call=${encodeURIComponent(peer.conversationId)}`;
    try {
      await navigator.clipboard.writeText(url);
      showNotice("Call link copied");
    } catch {
      showNotice("Ready to share call");
    }
  }

  async function handleShareCall() {
    if (!peer) return;
    const url =
      typeof window !== "undefined"
        ? `${window.location.origin}/chat?call=${encodeURIComponent(peer.conversationId)}`
        : `/chat?call=${encodeURIComponent(peer.conversationId)}`;
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: `Hiee! ${callType === "video" ? "Video" : "Voice"} Call`,
          text: `Join my Hiee! ${callType} call`,
          url,
        });
        return;
      } catch {
        // Fall through to invite sheet/copy.
      }
    }
    setAddCallOpen(true);
  }

  function beginPipDrag(event: React.PointerEvent<HTMLDivElement>) {
    if ((event.target as HTMLElement | null)?.closest("button")) return;
    const el = pipCardRef.current;
    if (!el || typeof window === "undefined") return;
    const rect = el.getBoundingClientRect();
    dragStateRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: rect.left,
      originY: rect.top,
      width: rect.width,
      height: rect.height,
      moved: false,
    };
    try {
      el.setPointerCapture(event.pointerId);
    } catch {
      // Ignore pointer capture errors.
    }
  }

  function movePipDrag(event: React.PointerEvent<HTMLDivElement>) {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) > 6) {
      drag.moved = true;
    }
    if (!drag.moved || typeof window === "undefined") return;
    const maxX = Math.max(12, window.innerWidth - drag.width - 12);
    const maxY = Math.max(12, window.innerHeight - drag.height - 12);
    setPipPos({
      x: Math.min(maxX, Math.max(12, drag.originX + dx)),
      y: Math.min(maxY, Math.max(12, drag.originY + dy)),
    });
  }

  function endPipDrag(
    event: React.PointerEvent<HTMLDivElement>,
    onTap: () => void
  ) {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragStateRef.current = null;
    try {
      pipCardRef.current?.releasePointerCapture(event.pointerId);
    } catch {
      // Ignore release errors.
    }
    if (!drag.moved) {
      onTap();
    }
  }

  if (status === "idle" || !peer) {
    return null;
  }

  const avatarBg = getAvatarGradient(peer.id);
  const isRinging = Boolean(peerOnline || peerRinging);
  const canMinimize = status === "outgoing" || status === "connected";
  const statusLabel =
    status === "outgoing"
      ? isRinging
        ? "Ringing..."
        : "Calling..."
      : formatDuration(elapsedSeconds);
  const speakerActive = hasNativeSpeakerBridge ? speakerOn : !speakerMuted;
  const activeParticipants: ConferenceParticipant[] =
    participants.length > 0
      ? participants
      : [
          {
            peer,
            status: status === "connected" ? "connected" : "outgoing",
            ringing: isRinging,
            remoteStream,
          },
        ];
  const isConference = activeParticipants.length > 1;
  const displayTitle = isConference
    ? `${peer.name} + ${activeParticipants.length - 1}`
    : peer.name;
  const themeCardStyle = {
    background:
      "color-mix(in srgb, var(--chat-rail-bg, #452F56) 72%, rgba(16, 16, 26, 0.85))",
  };
  const themePillStyle = {
    background:
      "color-mix(in srgb, var(--chat-rail-bg, #452F56) 62%, rgba(14, 14, 22, 0.78))",
  };

  const audioMutedNow = hasNativeSpeakerBridge ? false : speakerMuted;
  const persistentAudioSink =
    participants.length > 0 ? (
      <>
        {participants.map((p) => (
          <RemoteAudioSink
            key={p.peer.id}
            stream={p.remoteStream}
            muted={audioMutedNow}
          />
        ))}
      </>
    ) : (
      <audio ref={remoteAudioRef} autoPlay />
    );

  const addCallSheet = addCallOpen ? (
    <div
      onClick={() => setAddCallOpen(false)}
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/60 p-3 backdrop-blur-xs sm:items-center"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={themeCardStyle}
        className="w-full max-w-md overflow-hidden rounded-3xl border border-white/15 text-white shadow-2xl backdrop-blur-xl"
      >
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3.5">
          <div>
            <h3 className="text-sm font-bold">Add to call</h3>
            <p className="text-[11px] text-white/65">
              Send a live call invite or switch to another contact
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAddCallOpen(false)}
            aria-label="Close add participant sheet"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white/80 hover:bg-white/20"
          >
            ✕
          </button>
        </div>

        <div className="space-y-3 p-4">
          <div className="flex items-center gap-2">
            <input
              type="search"
              value={addCallQuery}
              onChange={(e) => setAddCallQuery(e.target.value)}
              placeholder="Search contacts..."
              className="flex-1 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-xs text-white outline-none placeholder:text-white/50 focus:border-white/35"
            />
            <button
              type="button"
              onClick={() => void handleCopyInvite()}
              className="shrink-0 rounded-full bg-white/15 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-white/25"
            >
              Copy link
            </button>
          </div>

          <div className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
            {contacts
              .filter((c) => c.peerId !== peer.id)
              .filter((c) => {
                const q = addCallQuery.trim().toLowerCase();
                if (!q) return true;
                return (
                  c.name.toLowerCase().includes(q) ||
                  c.handle.toLowerCase().includes(q)
                );
              })
              .map((contact) => {
                const invited = invitedThreadIds.has(contact.id);
                return (
                  <div
                    key={contact.id}
                    className="flex items-center justify-between gap-2 rounded-2xl bg-white/[0.08] px-3 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div
                        className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${getAvatarGradient(contact.peerId)} text-xs font-bold text-[#232234]`}
                      >
                        <AvatarContent
                          avatarUrl={contact.avatarUrl}
                          name={contact.name}
                          initials={contact.initials}
                        />
                        {contact.online && (
                          <span className="absolute right-0 bottom-0 h-2.5 w-2.5 rounded-full border-2 border-[#2A2038] bg-emerald-400" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-white">
                          {contact.name}
                        </p>
                        <p className="truncate text-[11px] text-white/60">
                          {contact.handle}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      {(() => {
                        const existingParticipant = activeParticipants.find(
                          (p) => p.peer.id === contact.peerId
                        );
                        if (existingParticipant) {
                          return (
                            <span className="rounded-full bg-emerald-500/25 px-3 py-1.5 text-[11px] font-bold text-emerald-200">
                              {existingParticipant.status === "connected"
                                ? "In call ✓"
                                : "Ringing..."}
                            </span>
                          );
                        }
                        return (
                          <>
                            {onAddParticipant && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await onAddParticipant(contact);
                                  setAddCallOpen(false);
                                  showNotice(`Calling ${contact.name}...`);
                                }}
                                className="rounded-full bg-[var(--chat-accent,#4B6396)] px-3.5 py-1.5 text-[11px] font-bold text-white transition hover:opacity-90"
                              >
                                Add to call
                              </button>
                            )}
                            {!onAddParticipant && onCallContactInstead && (
                              <button
                                type="button"
                                onClick={() => {
                                  setAddCallOpen(false);
                                  onCallContactInstead(contact);
                                }}
                                className="rounded-full bg-[var(--chat-accent,#4B6396)] px-3 py-1.5 text-[11px] font-bold text-white transition hover:opacity-90"
                              >
                                Call
                              </button>
                            )}
                            {onInviteContactToCall && (
                              <button
                                type="button"
                                disabled={invited}
                                onClick={async () => {
                                  const url =
                                    typeof window !== "undefined"
                                      ? `${window.location.origin}/chat?call=${encodeURIComponent(peer.conversationId)}`
                                      : `/chat?call=${encodeURIComponent(peer.conversationId)}`;
                                  await onInviteContactToCall(
                                    contact.id,
                                    `📞 Join my ${callType} call on Hiee!: ${url}`
                                  );
                                  setInvitedThreadIds((prev) => {
                                    const next = new Set(prev);
                                    next.add(contact.id);
                                    return next;
                                  });
                                  showNotice(`Invited ${contact.name}`);
                                }}
                                className={`rounded-full px-3 py-1.5 text-[11px] font-bold transition ${
                                  invited
                                    ? "bg-emerald-500/25 text-emerald-200"
                                    : "bg-white/15 text-white hover:bg-white/25"
                                }`}
                              >
                                {invited ? "Sent ✓" : "Link"}
                              </button>
                            )}
                          </>
                        );
                      })()}
                    </div>
                  </div>
                );
              })}
            {contacts.filter((c) => c.peerId !== peer.id).length === 0 && (
              <p className="py-6 text-center text-xs text-white/60">
                No other contacts available yet.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  ) : null;

  const moreMenuSheet = moreMenuOpen ? (
    <div
      onClick={() => setMoreMenuOpen(false)}
      className="fixed inset-0 z-[65] flex items-end justify-center bg-black/45 p-4 backdrop-blur-[2px] sm:items-center"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={themeCardStyle}
        className="w-full max-w-xs space-y-1.5 rounded-3xl border border-white/15 p-2.5 text-white shadow-2xl backdrop-blur-xl"
      >
        {onOpenCallChat && (
          <button
            type="button"
            onClick={() => {
              setMoreMenuOpen(false);
              onOpenCallChat();
            }}
            className="flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left text-xs font-semibold transition hover:bg-white/10"
          >
            <span>💬</span>
            <span>Message {peer.name}</span>
          </button>
        )}
        {callType === "audio" && (
          <button
            type="button"
            onClick={() => {
              setMoreMenuOpen(false);
              setKeypadOpen((prev) => !prev);
            }}
            className="flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left text-xs font-semibold transition hover:bg-white/10"
          >
            <span>#</span>
            <span>{keypadOpen ? "Hide keypad" : "Show keypad"}</span>
          </button>
        )}
        {callType === "video" && (
          <button
            type="button"
            onClick={() => {
              setMoreMenuOpen(false);
              setVideoFitCover((prev) => !prev);
            }}
            className="flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left text-xs font-semibold transition hover:bg-white/10"
          >
            <span>⛶</span>
            <span>
              {videoFitCover ? "Switch to normal view" : "Switch to fullscreen"}
            </span>
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            setMoreMenuOpen(false);
            setAddCallOpen(true);
          }}
          className="flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left text-xs font-semibold transition hover:bg-white/10"
        >
          <span>👤+</span>
          <span>Add participant</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setMoreMenuOpen(false);
            void handleCopyInvite();
          }}
          className="flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left text-xs font-semibold transition hover:bg-white/10"
        >
          <span>🔗</span>
          <span>Copy call link</span>
        </button>
      </div>
    </div>
  ) : null;

  if (status === "incoming") {
    return (
      <div
        style={themeCardStyle}
        className="fixed inset-x-4 top-5 z-50 mx-auto max-w-sm rounded-[24px] border border-white/15 p-5 text-white shadow-[0_24px_60px_rgba(24,16,38,0.45)] backdrop-blur-xl sm:inset-x-auto sm:right-6"
      >
        <div className="flex items-center gap-3.5">
          <div
            className={`flex h-12 w-12 shrink-0 animate-pulse items-center justify-center rounded-full bg-gradient-to-br ${avatarBg} text-sm font-bold text-[#232234] ring-4 ring-white/15`}
          >
            <AvatarContent
              avatarUrl={peer.avatarUrl}
              name={peer.name}
              initials={peer.initials}
            />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-white/70">
              Incoming {callType === "video" ? "Video" : "Voice"} Call
            </p>
            <p className="truncate text-base font-bold text-white">
              {peer.name}
            </p>
            <p className="truncate text-xs text-white/70">{peer.handle}</p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onDecline}
            className="rounded-full bg-[#D93848] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#B82837]"
          >
            Decline
          </button>
          <button
            type="button"
            onClick={onAccept}
            className="rounded-full bg-[var(--chat-accent,#4B6396)] px-4 py-2.5 text-xs font-bold text-white transition hover:opacity-90"
          >
            Accept
          </button>
        </div>
      </div>
    );
  }

  // Minimized Floating Call Bar (voice) or Movable Floating PiP (video)
  if (canMinimize && minimized) {
    if (callType === "video") {
      const pipShowSelf = !hasRemoteVideoTrack;
      const pipStreamToDisplay = pipShowSelf ? localStream : remoteStream;
      const pipHasVideo = pipShowSelf
        ? hasLocalVideoTrack && !cameraOff
        : hasRemoteVideoTrack;
      return (
        <>
          {persistentAudioSink}
          <div
            ref={pipCardRef}
            onPointerDown={beginPipDrag}
            onPointerMove={movePipDrag}
            onPointerUp={(e) =>
              endPipDrag(e, () => onToggleMinimize?.(false))
            }
            onPointerCancel={(e) =>
              endPipDrag(e, () => onToggleMinimize?.(false))
            }
            style={{
              touchAction: "none",
              ...(pipPos
                ? { left: pipPos.x, top: pipPos.y, right: "auto" }
                : {}),
            }}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onToggleMinimize?.(false);
              }
            }}
            aria-label={`Drag or tap to return to video call with ${peer.name}`}
            className={`fixed z-50 h-44 w-32 cursor-grab overflow-hidden rounded-2xl border border-white/25 bg-[var(--chat-rail-bg,#452F56)] text-white shadow-[0_18px_45px_rgba(18,12,30,0.5)] active:cursor-grabbing sm:h-48 sm:w-36 ${
              pipPos ? "" : "top-3 right-3 sm:top-5 sm:right-5"
            }`}
          >
            {pipStreamToDisplay && (
              <video
                ref={mainVideoRef}
                autoPlay
                playsInline
                muted={pipShowSelf}
                className={`h-full w-full object-cover transition-opacity ${
                  pipShowSelf ? "-scale-x-100" : ""
                } ${pipHasVideo ? "opacity-100" : "opacity-0"}`}
              />
            )}
            {!pipHasVideo && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-[var(--chat-rail-bg,#452F56)] px-2">
                <div
                  className={`flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br ${avatarBg} text-sm font-bold text-[#232234]`}
                >
                  <AvatarContent
                    avatarUrl={peer.avatarUrl}
                    name={peer.name}
                    initials={peer.initials}
                  />
                </div>
              </div>
            )}

            <div className="absolute inset-x-0 top-0 flex items-center justify-between bg-gradient-to-b from-black/65 to-transparent px-2 py-1.5">
              <span className="flex items-center gap-1 text-[10px] font-bold text-emerald-300">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                {statusLabel}
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleMinimize?.(false);
                }}
                aria-label="Fullscreen video call"
                title="Fullscreen"
                className="flex h-6 w-6 items-center justify-center rounded-full bg-black/45 text-white transition hover:bg-black/70"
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
                  <polyline points="15 3 21 3 21 9" />
                  <polyline points="9 21 3 21 3 15" />
                  <line x1="21" y1="3" x2="14" y2="10" />
                  <line x1="3" y1="21" x2="10" y2="14" />
                </svg>
              </button>
            </div>

            <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-1 bg-gradient-to-t from-black/80 via-black/45 to-transparent px-2 py-1.5">
              <span className="truncate text-[11px] font-semibold text-white">
                {peer.name}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleMic();
                  }}
                  aria-label={micMuted ? "Unmute microphone" : "Mute microphone"}
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition ${
                    micMuted
                      ? "bg-white text-[#232234]"
                      : "bg-white/20 text-white"
                  }`}
                >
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
                    {micMuted ? (
                      <>
                        <line x1="1" y1="1" x2="23" y2="23" />
                        <path d="M9 9v3a3 3 0 0 0 5.12 2.12" />
                      </>
                    ) : (
                      <>
                        <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
                        <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                      </>
                    )}
                  </svg>
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onEnd();
                  }}
                  aria-label="End call"
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#D93848] text-white transition hover:bg-[#B82837]"
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    className="h-3 w-3 rotate-[135deg]"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z" />
                  </svg>
                </button>
              </div>
            </div>
          </div>
        </>
      );
    }

    return (
      <>
        {persistentAudioSink}
        <div
          onClick={() => onToggleMinimize?.(false)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onToggleMinimize?.(false);
            }
          }}
          aria-label={`Return to call with ${peer.name}`}
          style={{
            background:
              "color-mix(in srgb, var(--chat-rail-bg, #452F56) 86%, var(--chat-accent, #4B6396) 14%)",
          }}
          className="fixed inset-x-3 top-2.5 z-50 mx-auto flex max-w-md cursor-pointer items-center justify-between gap-2.5 rounded-full border border-white/15 px-3 py-2 text-white shadow-[0_14px_34px_rgba(16,24,20,0.4)] backdrop-blur-xl transition hover:opacity-95 sm:inset-x-auto sm:top-4 sm:right-5 sm:w-80"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <div
              className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${avatarBg} text-xs font-bold text-[#232234]`}
            >
              <AvatarContent
                avatarUrl={peer.avatarUrl}
                name={peer.name}
                initials={peer.initials}
              />
              <span className="absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 animate-pulse rounded-full border-2 border-[var(--chat-rail-bg,#452F56)] bg-emerald-400" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-white">
                {peer.name}
              </p>
              <p className="truncate text-[11px] font-medium text-white/80">
                {statusLabel} · Tap to return
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleMic();
              }}
              aria-label={micMuted ? "Unmute microphone" : "Mute microphone"}
              className={`flex h-8 w-8 items-center justify-center rounded-full transition ${
                micMuted
                  ? "bg-white text-[var(--chat-rail-bg,#232234)]"
                  : "bg-white/15 text-white hover:bg-white/25"
              }`}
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
                {micMuted ? (
                  <>
                    <line x1="1" y1="1" x2="23" y2="23" />
                    <path d="M9 9v3a3 3 0 0 0 5.12 2.12M15 9.34V4a3 3 0 0 0-5.94-.6" />
                    <path d="M17 16.95A7 7 0 0 1 5 12v-2m14 0v2a7 7 0 0 1-.11 1.23" />
                  </>
                ) : (
                  <>
                    <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
                    <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                  </>
                )}
              </svg>
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onEnd();
              }}
              aria-label="End call"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-[#D93848] text-white transition hover:bg-[#B82837]"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-4 w-4 rotate-[135deg]"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z" />
              </svg>
            </button>
          </div>
        </div>
      </>
    );
  }

  // Video Call Interface (matches uploaded video mockup + app theme colors + movable popup)
  if (callType === "video") {
    const mainHasVideo = showingSelfMain
      ? hasLocalVideoTrack && !cameraOff
      : hasRemoteVideoTrack;
    const popupHasVideo = showingSelfMain
      ? hasRemoteVideoTrack
      : hasLocalVideoTrack && !cameraOff;

    return (
      <div
        style={{
          background:
            "linear-gradient(165deg, color-mix(in srgb, var(--chat-rail-bg, #452F56) 85%, #111 15%) 0%, color-mix(in srgb, var(--chat-accent, #4B6396) 55%, #14141c 45%) 100%)",
        }}
        className="fixed inset-0 z-50 overflow-hidden text-white"
      >
        {persistentAudioSink}

        {/* Fullscreen Video Layer: Conference Grid when 2+ peers, otherwise 1-to-1 WhatsApp layout */}
        {isConference ? (
          <div
            onClick={() => setControlsHidden((prev) => !prev)}
            className={`absolute inset-0 grid cursor-pointer gap-2 p-2 pt-20 pb-28 ${
              activeParticipants.length === 2
                ? "grid-cols-1 sm:grid-cols-2"
                : "grid-cols-2"
            }`}
          >
            {activeParticipants.map((participant) => (
              <ConferenceVideoTile
                key={participant.peer.id}
                participant={participant}
                videoFitCover={videoFitCover}
              />
            ))}
          </div>
        ) : (
          <div
            onClick={() => setControlsHidden((prev) => !prev)}
            className="absolute inset-0 cursor-pointer"
          >
            {mainStream && (
              <video
                ref={mainVideoRef}
                autoPlay
                playsInline
                muted={showingSelfMain}
                className={`h-full w-full transition-opacity duration-300 ${
                  videoFitCover ? "object-cover" : "object-contain bg-black"
                } ${showingSelfMain ? "-scale-x-100" : ""} ${
                  mainHasVideo ? "opacity-100" : "opacity-0"
                }`}
              />
            )}

            {!mainHasVideo && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="flex flex-col items-center">
                  <div
                    className={`flex h-28 w-28 items-center justify-center rounded-full bg-gradient-to-br ${avatarBg} text-3xl font-bold text-[#232234] shadow-2xl ring-8 ring-white/10`}
                  >
                    {showingSelfMain ? (
                      "You"
                    ) : (
                      <AvatarContent
                        avatarUrl={peer.avatarUrl}
                        name={peer.name}
                        initials={peer.initials}
                      />
                    )}
                  </div>
                  <p className="mt-4 text-sm font-medium text-white/80">
                    {showingSelfMain
                      ? cameraOff
                        ? "Camera is off"
                        : "Starting camera..."
                      : status === "outgoing"
                        ? isRinging
                          ? `Ringing ${peer.name}...`
                          : `Calling ${peer.name}...`
                        : "Waiting for camera video..."}
                  </p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Subtle Top Legibility Scrim */}
        {!controlsHidden && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/45 to-transparent"
          />
        )}

        {/* Top Bar: Left Minimize+Chat | Center Name+E2EE | Right Vertical 3-Button Stack */}
        {!controlsHidden && (
          <div className="relative z-20 flex items-start justify-between px-4 pt-4 sm:px-6 sm:pt-6">
            {/* Top-Left Minimize + Message Quick Icon */}
            <div className="flex items-center gap-2">
              {onToggleMinimize && (
                <button
                  type="button"
                  onClick={() => onToggleMinimize(true)}
                  aria-label="Minimize call to chat"
                  title="Minimize call"
                  style={themePillStyle}
                  className="flex h-11 w-11 items-center justify-center rounded-full border border-white/15 text-white backdrop-blur-md transition hover:opacity-90"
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
                    <polyline points="4 14 10 14 10 20" />
                    <polyline points="20 10 14 10 14 4" />
                    <line x1="14" y1="10" x2="21" y2="3" />
                    <line x1="3" y1="21" x2="10" y2="14" />
                  </svg>
                </button>
              )}
              {onOpenCallChat && (
                <button
                  type="button"
                  onClick={onOpenCallChat}
                  aria-label="Open chat during call"
                  title="Open chat"
                  style={themePillStyle}
                  className="flex h-11 w-11 items-center justify-center rounded-full border border-white/15 text-white backdrop-blur-md transition hover:opacity-90"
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
                    <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
                  </svg>
                </button>
              )}
            </div>

            {/* Top-Center Name + Encryption / Timer */}
            <div className="min-w-0 px-2 text-center">
              <div className="flex items-center justify-center gap-1.5">
                <h2 className="truncate text-base font-bold tracking-tight text-white drop-shadow sm:text-lg">
                  {displayTitle}
                </h2>
                {micMuted && (
                  <span className="rounded-full bg-[#D93848] px-2 py-0.5 text-[10px] font-bold text-white">
                    Muted
                  </span>
                )}
              </div>
              <p className="mt-0.5 flex items-center justify-center gap-1 text-[11px] font-medium text-white/85 drop-shadow">
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="h-3 w-3 shrink-0"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                  <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                </svg>
                <span>
                  {status === "connected"
                    ? `${statusLabel} · End-to-end encrypted`
                    : `${statusLabel} · End-to-end encrypted`}
                </span>
              </p>
            </div>

            {/* Top-Right Vertical Stack of 3 Buttons (Add, Flip Camera, Fullscreen/Normal) */}
            <div className="flex flex-col items-center gap-2.5">
              <button
                type="button"
                onClick={() => setAddCallOpen(true)}
                aria-label="Add participant to call"
                title="Add to call"
                style={themePillStyle}
                className="flex h-11 w-11 items-center justify-center rounded-full border border-white/15 text-white backdrop-blur-md transition hover:opacity-90"
              >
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
                  <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                  <circle cx="8.5" cy="7" r="4" />
                  <line x1="20" y1="8" x2="20" y2="14" />
                  <line x1="23" y1="11" x2="17" y2="11" />
                </svg>
              </button>

              <button
                type="button"
                onClick={() => {
                  onSwitchCamera?.();
                  showNotice("Switching camera");
                }}
                aria-label="Switch camera"
                title="Flip camera"
                style={themePillStyle}
                className="flex h-11 w-11 items-center justify-center rounded-full border border-white/15 text-white backdrop-blur-md transition hover:opacity-90"
              >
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
                  <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                  <path d="M9.5 13a3 3 0 0 1 5-1" />
                  <polyline points="15 9 15 12 12 12" />
                  <path d="M14.5 15a3 3 0 0 1-5 1" />
                  <polyline points="9 19 9 16 12 16" />
                </svg>
              </button>

              <button
                type="button"
                onClick={() => {
                  setVideoFitCover((prev) => {
                    const next = !prev;
                    showNotice(next ? "Fullscreen video" : "Normal view");
                    return next;
                  });
                }}
                aria-label={
                  videoFitCover ? "Normal video view" : "Fullscreen video view"
                }
                title={videoFitCover ? "Normal view" : "Fullscreen"}
                style={themePillStyle}
                className="flex h-11 w-11 items-center justify-center rounded-full border border-white/15 text-white backdrop-blur-md transition hover:opacity-90"
              >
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
                  <path d="m15 4-1 1 5 5 1-1a2.83 2.83 0 1 0-4-4Z" />
                  <path d="m13 6-8.5 8.5a2.12 2.12 0 1 0 3 3L16 9" />
                  <path d="M9 2v2" />
                  <path d="M5 5l1.5 1.5" />
                  <path d="M2 9h2" />
                </svg>
              </button>
            </div>
          </div>
        )}

        {/* Transient Notice Toast */}
        {overlayNotice && (
          <div className="pointer-events-none absolute top-24 left-1/2 z-30 -translate-x-1/2 rounded-full bg-black/60 px-4 py-1.5 text-xs font-semibold text-white backdrop-blur-md">
            {overlayNotice}
          </div>
        )}

        {/* Movable Popup Video Card (once peer video arrives or in conference; drag anywhere, tap to swap) */}
        {(hasRemoteVideoTrack || isConference) && (
          <div
            ref={pipCardRef}
            onPointerDown={beginPipDrag}
            onPointerMove={movePipDrag}
            onPointerUp={(e) =>
              endPipDrag(e, () => {
                if (!isConference) setSwapVideos((prev) => !prev);
              })
            }
            onPointerCancel={(e) =>
              endPipDrag(e, () => {
                if (!isConference) setSwapVideos((prev) => !prev);
              })
            }
            style={{
              touchAction: "none",
              ...(pipPos
                ? { left: pipPos.x, top: pipPos.y, right: "auto", bottom: "auto" }
                : {}),
            }}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if ((e.key === "Enter" || e.key === " ") && !isConference) {
                e.preventDefault();
                setSwapVideos((prev) => !prev);
              }
            }}
            aria-label="Drag to move video popup or tap to swap fullscreen"
            className={`fixed z-20 h-44 w-32 cursor-grab overflow-hidden rounded-2xl border border-white/50 bg-[var(--chat-rail-bg,#452F56)] shadow-2xl active:cursor-grabbing sm:h-48 sm:w-36 ${
              pipPos ? "" : "right-4 bottom-28 sm:right-8 sm:bottom-28"
            }`}
          >
            {(isConference ? localStream : popupStream) && (
              <video
                ref={popupVideoRef}
                autoPlay
                playsInline
                muted={isConference ? true : !showingSelfMain}
                className={`h-full w-full object-cover transition-opacity ${
                  isConference || !showingSelfMain ? "-scale-x-100" : ""
                } ${
                  (isConference
                    ? hasLocalVideoTrack && !cameraOff
                    : popupHasVideo)
                    ? "opacity-100"
                    : "opacity-0"
                }`}
              />
            )}
            {!(isConference
              ? hasLocalVideoTrack && !cameraOff
              : popupHasVideo) && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-[var(--chat-rail-bg,#452F56)]">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white/15 text-sm font-bold text-white">
                  {!isConference && showingSelfMain ? peer.initials : "You"}
                </div>
                <span className="text-[11px] font-medium text-white/85">
                  Camera off
                </span>
              </div>
            )}

            {!isConference && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSwapVideos((prev) => !prev);
                }}
                aria-label="Swap fullscreen and popup video"
                title="Swap fullscreen"
                className="absolute top-2 right-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-xs transition hover:bg-black/75"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="h-3.5 w-3.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <polyline points="16 3 21 3 21 8" />
                  <line x1="4" y1="20" x2="21" y2="3" />
                  <polyline points="21 16 21 21 16 21" />
                  <line x1="15" y1="15" x2="21" y2="21" />
                  <line x1="4" y1="4" x2="9" y2="9" />
                </svg>
              </button>
            )}

            <span className="pointer-events-none absolute right-2 bottom-2 left-2.5 truncate text-xs font-semibold text-white drop-shadow">
              {!isConference && showingSelfMain ? peer.name : "You"}
            </span>
          </div>
        )}

        {/* Bottom-Center Floating Pill Dock (5 circular buttons matching mockup 2 + app theme) */}
        {!controlsHidden && (
          <div className="absolute inset-x-0 bottom-6 z-30 flex justify-center px-4">
            <div
              style={themeCardStyle}
              className="flex items-center gap-3 rounded-full border border-white/15 px-3.5 py-2.5 shadow-2xl backdrop-blur-xl sm:gap-4 sm:px-4"
            >
              {/* 1. More (•••) */}
              <button
                type="button"
                onClick={() => setMoreMenuOpen((prev) => !prev)}
                aria-label="More call options"
                title="More"
                className="flex h-12 w-12 items-center justify-center rounded-full bg-white/12 text-white transition hover:bg-white/22"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="h-5 w-5"
                  fill="currentColor"
                >
                  <circle cx="5" cy="12" r="2" />
                  <circle cx="12" cy="12" r="2" />
                  <circle cx="19" cy="12" r="2" />
                </svg>
              </button>

              {/* 2. Speaker / Earpiece Toggle */}
              <button
                type="button"
                onClick={handleSpeakerButtonPress}
                aria-label={
                  hasNativeSpeakerBridge
                    ? speakerOn
                      ? "Switch to earpiece"
                      : "Switch to speaker"
                    : speakerMuted
                      ? "Unmute speaker"
                      : "Mute speaker"
                }
                title={
                  hasNativeSpeakerBridge
                    ? speakerOn
                      ? "Speaker on"
                      : "Earpiece"
                    : speakerMuted
                      ? "Unmute speaker"
                      : "Speaker"
                }
                className={`flex h-12 w-12 items-center justify-center rounded-full transition ${
                  speakerActive
                    ? "bg-white text-[var(--chat-rail-bg,#232234)]"
                    : "bg-white/12 text-white hover:bg-white/22"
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
                  <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                  {speakerActive ? (
                    <>
                      <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                      <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                    </>
                  ) : (
                    <>
                      <line x1="23" y1="9" x2="17" y2="15" />
                      <line x1="17" y1="9" x2="23" y2="15" />
                    </>
                  )}
                </svg>
              </button>

              {/* 3. Camera Toggle */}
              <button
                type="button"
                onClick={onToggleCamera}
                aria-label={cameraOff ? "Turn camera on" : "Turn camera off"}
                title={cameraOff ? "Turn camera on" : "Turn camera off"}
                className={`flex h-12 w-12 items-center justify-center rounded-full transition ${
                  cameraOff
                    ? "bg-white text-[var(--chat-rail-bg,#232234)]"
                    : "bg-white/12 text-white hover:bg-white/22"
                }`}
              >
                {cameraOff ? (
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
                    <path d="M16 16v1a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2m5.66 0H14a2 2 0 0 1 2 2v3.34l1 1L23 7v10" />
                    <line x1="1" y1="1" x2="23" y2="23" />
                  </svg>
                ) : (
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
                )}
              </button>

              {/* 4. Mute Mic */}
              <button
                type="button"
                onClick={onToggleMic}
                aria-label={micMuted ? "Unmute microphone" : "Mute microphone"}
                title={micMuted ? "Unmute microphone" : "Mute microphone"}
                className={`flex h-12 w-12 items-center justify-center rounded-full transition ${
                  micMuted
                    ? "bg-white text-[var(--chat-rail-bg,#232234)]"
                    : "bg-white/12 text-white hover:bg-white/22"
                }`}
              >
                {micMuted ? (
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
                    <line x1="1" y1="1" x2="23" y2="23" />
                    <path d="M9 9v3a3 3 0 0 0 5.12 2.12M15 9.34V4a3 3 0 0 0-5.94-.6" />
                    <path d="M17 16.95A7 7 0 0 1 5 12v-2m14 0v2a7 7 0 0 1-.11 1.23" />
                    <line x1="12" y1="19" x2="12" y2="23" />
                    <line x1="8" y1="23" x2="16" y2="23" />
                  </svg>
                ) : (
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
                    <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
                    <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                    <line x1="12" y1="19" x2="12" y2="23" />
                    <line x1="8" y1="23" x2="16" y2="23" />
                  </svg>
                )}
              </button>

              {/* 5. End Call */}
              <button
                type="button"
                onClick={onEnd}
                aria-label="End call"
                title="End call"
                className="flex h-12 w-12 items-center justify-center rounded-full bg-[#D93848] text-white shadow-lg transition hover:bg-[#B82837]"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="h-5 w-5 rotate-[135deg]"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z" />
                </svg>
              </button>
            </div>
          </div>
        )}

        {moreMenuSheet}
        {addCallSheet}
      </div>
    );
  }

  // Audio Call Interface (matches uploaded audio mockup + website/app theme colors)
  return (
    <div
      className="fixed inset-0 z-50 flex flex-col justify-between overflow-hidden px-4 pt-5 pb-6 text-white sm:px-8 sm:pt-7 sm:pb-8"
      style={{
        background:
          "linear-gradient(165deg, color-mix(in srgb, var(--chat-rail-bg, #452F56) 92%, #000 8%) 0%, color-mix(in srgb, var(--chat-rail-bg, #452F56) 66%, var(--chat-accent, #4B6396) 34%) 55%, color-mix(in srgb, var(--chat-accent, #4B6396) 72%, #111 28%) 100%)",
      }}
    >
      {/* Subtle Doodle Pattern Overlay matching mockup 1 */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120' viewBox='0 0 120 120' fill='none' stroke='%23ffffff' stroke-width='1.5'%3E%3Cpath d='M18 22h18a6 6 0 0 1 6 6v10a6 6 0 0 1-6 6H24l-6 5V22z'/%3E%3Ccircle cx='88' cy='28' r='10'/%3E%3Cpath d='M84 28l3 3 5-6'/%3E%3Cpath d='M25 84c4-8 14-8 18 0'/%3E%3Ccircle cx='34' cy='73' r='4'/%3E%3Cpath d='M78 78l16-8-6 18-4-6-6-4z'/%3E%3Cpath d='M58 46l3 6 6 1-4 4 1 6-6-3-6 3 1-6-4-4 6-1z'/%3E%3C/svg%3E")`,
          backgroundSize: "120px 120px",
        }}
      />

      {/* Audio sink */}
      {persistentAudioSink}

      {/* Top Bar: Left Minimize | Center Name & Encryption/Timer | Right Add Participant */}
      <div className="relative z-20 flex items-start justify-between">
        {onToggleMinimize ? (
          <button
            type="button"
            onClick={() => onToggleMinimize(true)}
            aria-label="Minimize call to chat"
            title="Minimize call"
            style={themePillStyle}
            className="flex h-11 w-11 items-center justify-center rounded-full border border-white/15 text-white backdrop-blur-md transition hover:opacity-90"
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
              <polyline points="4 14 10 14 10 20" />
              <polyline points="20 10 14 10 14 4" />
              <line x1="14" y1="10" x2="21" y2="3" />
              <line x1="3" y1="21" x2="10" y2="14" />
            </svg>
          </button>
        ) : (
          <span className="h-11 w-11" />
        )}

        <div className="min-w-0 px-2 text-center">
          <div className="flex items-center justify-center gap-1.5">
            <h2 className="truncate text-lg font-bold tracking-tight text-white">
              {displayTitle}
            </h2>
            {micMuted && (
              <span className="rounded-full bg-[#D93848] px-2 py-0.5 text-[10px] font-bold text-white">
                Muted
              </span>
            )}
          </div>
          <p className="mt-0.5 flex items-center justify-center gap-1 text-xs font-medium text-white/75">
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="h-3 w-3 shrink-0"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
              <path d="M7 11V7a5 5 0 0 1 10 0v4" />
            </svg>
            <span>
              {status === "connected"
                ? `${statusLabel} · End-to-end encrypted`
                : `${statusLabel} · End-to-end encrypted`}
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={() => setAddCallOpen(true)}
          aria-label="Add participant to call"
          title="Add to call"
          style={themePillStyle}
          className="flex h-11 w-11 items-center justify-center rounded-full border border-white/15 text-white backdrop-blur-md transition hover:opacity-90"
        >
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
            <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
            <circle cx="8.5" cy="7" r="4" />
            <line x1="20" y1="8" x2="20" y2="14" />
            <line x1="23" y1="11" x2="17" y2="11" />
          </svg>
        </button>
      </div>

      {/* Transient Notice Toast */}
      {overlayNotice && (
        <div className="pointer-events-none absolute top-20 left-1/2 z-30 -translate-x-1/2 rounded-full bg-black/50 px-4 py-1.5 text-xs font-semibold text-white backdrop-blur-md">
          {overlayNotice}
        </div>
      )}

      {/* Center Large Circular Avatar (1-on-1) or Participant Grid (Conference) */}
      <div className="relative z-10 flex flex-1 flex-col items-center justify-center py-4">
        {isConference ? (
          <div className="grid w-full max-w-sm grid-cols-2 gap-4 px-2">
            {activeParticipants.map((participant) => (
              <div
                key={participant.peer.id}
                className="flex flex-col items-center rounded-3xl border border-white/12 bg-white/[0.06] p-4 backdrop-blur-md"
              >
                <div
                  className={`flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br ${getAvatarGradient(participant.peer.id)} text-xl font-bold text-[#232234] shadow-lg ${
                    participant.status === "outgoing" ? "animate-pulse" : ""
                  }`}
                >
                  <AvatarContent
                    avatarUrl={participant.peer.avatarUrl}
                    name={participant.peer.name}
                    initials={participant.peer.initials}
                  />
                </div>
                <p className="mt-2.5 max-w-full truncate text-xs font-bold text-white">
                  {participant.peer.name}
                </p>
                <p className="mt-0.5 text-[11px] text-white/70">
                  {participant.status === "connected"
                    ? "Connected"
                    : participant.ringing
                      ? "Ringing..."
                      : "Calling..."}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <div
            className={`flex h-44 w-44 items-center justify-center rounded-full bg-white/[0.08] p-4 shadow-2xl ring-1 ring-white/15 sm:h-48 sm:w-48 ${
              status === "outgoing" ? "animate-pulse" : ""
            }`}
          >
            <div
              className={`flex h-full w-full items-center justify-center rounded-full bg-gradient-to-br ${avatarBg} text-4xl font-bold text-[#232234] shadow-inner`}
            >
              <AvatarContent
                avatarUrl={peer.avatarUrl}
                name={peer.name}
                initials={peer.initials}
              />
            </div>
          </div>
        )}

        {/* Optional Keypad Popover */}
        {keypadOpen && (
          <div
            style={themeCardStyle}
            className="mt-5 rounded-2xl border border-white/15 p-3 backdrop-blur-md"
          >
            <div className="mb-2 flex items-center justify-between px-1 text-xs text-white/75">
              <span>{dtmfDigits || "Keypad"}</span>
              {dtmfDigits && (
                <button
                  type="button"
                  onClick={() => setDtmfDigits("")}
                  className="text-[11px] text-white/60 hover:text-white"
                >
                  Clear
                </button>
              )}
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {["1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "0", "#"].map(
                (digit) => (
                  <button
                    key={digit}
                    type="button"
                    onClick={() => setDtmfDigits((prev) => `${prev}${digit}`)}
                    className="flex h-9 w-11 items-center justify-center rounded-lg bg-white/10 text-xs font-semibold text-white transition hover:bg-white/20"
                  >
                    {digit}
                  </button>
                )
              )}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Rounded 3x2 Control Card matching Mockup 1 & app theme */}
      <div className="relative z-20 mx-auto w-full max-w-sm">
        <div
          style={themeCardStyle}
          className="grid grid-cols-3 gap-x-4 gap-y-5 rounded-[30px] border border-white/12 px-5 py-6 shadow-2xl backdrop-blur-xl"
        >
          {/* 1. Speaker */}
          <button
            type="button"
            onClick={handleSpeakerButtonPress}
            className="flex flex-col items-center gap-2"
          >
            <span
              className={`flex h-14 w-14 items-center justify-center rounded-full transition ${
                speakerActive
                  ? "bg-white text-[var(--chat-rail-bg,#232234)] shadow-md"
                  : "bg-white/12 text-white hover:bg-white/20"
              }`}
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
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                {speakerActive ? (
                  <>
                    <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                    <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                  </>
                ) : (
                  <>
                    <line x1="23" y1="9" x2="17" y2="15" />
                    <line x1="17" y1="9" x2="23" y2="15" />
                  </>
                )}
              </svg>
            </span>
            <span className="text-xs font-medium text-white/90">Speaker</span>
          </button>

          {/* 2. Video */}
          <button
            type="button"
            onClick={() => {
              if (onSwitchCallType) {
                onSwitchCallType("video");
              } else {
                showNotice("Video unavailable right now");
              }
            }}
            className="flex flex-col items-center gap-2"
          >
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white/12 text-white transition hover:bg-white/20">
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
                <polygon points="23 7 16 12 23 17 23 7" />
                <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
              </svg>
            </span>
            <span className="text-xs font-medium text-white/90">Video</span>
          </button>

          {/* 3. Mute */}
          <button
            type="button"
            onClick={onToggleMic}
            className="flex flex-col items-center gap-2"
          >
            <span
              className={`flex h-14 w-14 items-center justify-center rounded-full transition ${
                micMuted
                  ? "bg-white text-[var(--chat-rail-bg,#232234)] shadow-md"
                  : "bg-white/12 text-white hover:bg-white/20"
              }`}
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
                {micMuted ? (
                  <>
                    <line x1="1" y1="1" x2="23" y2="23" />
                    <path d="M9 9v3a3 3 0 0 0 5.12 2.12M15 9.34V4a3 3 0 0 0-5.94-.6" />
                    <path d="M17 16.95A7 7 0 0 1 5 12v-2m14 0v2a7 7 0 0 1-.11 1.23" />
                    <line x1="12" y1="19" x2="12" y2="23" />
                    <line x1="8" y1="23" x2="16" y2="23" />
                  </>
                ) : (
                  <>
                    <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
                    <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                    <line x1="12" y1="19" x2="12" y2="23" />
                    <line x1="8" y1="23" x2="16" y2="23" />
                  </>
                )}
              </svg>
            </span>
            <span className="text-xs font-medium text-white/90">Mute</span>
          </button>

          {/* 4. More */}
          <button
            type="button"
            onClick={() => setMoreMenuOpen((prev) => !prev)}
            className="flex flex-col items-center gap-2"
          >
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white/12 text-white transition hover:bg-white/20">
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-6 w-6"
                fill="currentColor"
              >
                <circle cx="5" cy="12" r="2" />
                <circle cx="12" cy="12" r="2" />
                <circle cx="19" cy="12" r="2" />
              </svg>
            </span>
            <span className="text-xs font-medium text-white/90">More</span>
          </button>

          {/* 5. Share */}
          <button
            type="button"
            onClick={() => void handleShareCall()}
            className="flex flex-col items-center gap-2"
          >
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white/12 text-white transition hover:bg-white/20">
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-5.5 w-5.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <rect x="3" y="4" width="18" height="16" rx="3" />
                <polyline points="8 11 12 7 16 11" />
                <line x1="12" y1="7" x2="12" y2="16" />
              </svg>
            </span>
            <span className="text-xs font-medium text-white/90">Share</span>
          </button>

          {/* 6. End */}
          <button
            type="button"
            onClick={onEnd}
            className="flex flex-col items-center gap-2"
          >
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#D93848] text-white shadow-lg transition hover:bg-[#B82837]">
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-6 w-6 rotate-[135deg]"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z" />
              </svg>
            </span>
            <span className="text-xs font-medium text-white/90">End</span>
          </button>
        </div>
      </div>

      {moreMenuSheet}
      {addCallSheet}
    </div>
  );
}
