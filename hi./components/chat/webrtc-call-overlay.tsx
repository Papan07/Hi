"use client";

import { useEffect, useRef, useState } from "react";
import { AvatarContent } from "@/components/chat/user-avatar";
import { getAvatarGradient } from "@/lib/chat/avatar";
import type {
  CallPeerInfo,
  CallStatus,
  CallType,
} from "@/components/chat/use-webrtc-call";

interface WebRtcCallOverlayProps {
  status: CallStatus;
  callType: CallType;
  peer: CallPeerInfo | null;
  peerOnline?: boolean;
  peerRinging?: boolean;
  micMuted: boolean;
  cameraOff: boolean;
  elapsedSeconds: number;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  onAccept: () => void;
  onDecline: () => void;
  onEnd: () => void;
  onToggleMic: () => void;
  onToggleCamera: () => void;
  onSwitchCallType?: (nextType: CallType) => void;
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
  peerOnline = false,
  peerRinging = false,
  micMuted,
  cameraOff,
  elapsedSeconds,
  localStream,
  remoteStream,
  onAccept,
  onDecline,
  onEnd,
  onToggleMic,
  onToggleCamera,
  onSwitchCallType,
}: WebRtcCallOverlayProps) {
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const remoteAudioRef = useRef<HTMLAudioElement>(null);

  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [keypadOpen, setKeypadOpen] = useState(false);
  const [dtmfDigits, setDtmfDigits] = useState("");
  const [overlayNotice, setOverlayNotice] = useState<string | null>(null);

  useEffect(() => {
    if (localVideoRef.current && localStream) {
      localVideoRef.current.srcObject = localStream;
    }
  }, [localStream, status, callType]);

  useEffect(() => {
    if (remoteVideoRef.current && remoteStream) {
      remoteVideoRef.current.srcObject = remoteStream;
    }
    if (remoteAudioRef.current && remoteStream) {
      remoteAudioRef.current.srcObject = remoteStream;
      remoteAudioRef.current.muted = speakerMuted;
    }
  }, [remoteStream, status, callType, speakerMuted]);

  function showNotice(message: string) {
    setOverlayNotice(message);
    setTimeout(() => {
      setOverlayNotice((prev) => (prev === message ? null : prev));
    }, 2400);
  }

  async function handleCopyInvite() {
    if (!peer) return;
    const url =
      typeof window !== "undefined"
        ? `${window.location.origin}/chat?call=${encodeURIComponent(peer.conversationId)}`
        : `/chat?call=${encodeURIComponent(peer.conversationId)}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Ignore clipboard failures in restricted contexts.
    }
    showNotice("Call link copied");
  }

  if (status === "idle" || !peer) {
    return null;
  }

  const avatarBg = getAvatarGradient(peer.id);
  const isRinging = Boolean(peerOnline || peerRinging);

  if (status === "incoming") {
    return (
      <div className="fixed inset-x-4 top-5 z-50 mx-auto max-w-sm rounded-[24px] border border-white/15 bg-[#452F56] p-5 text-white shadow-[0_24px_60px_rgba(24,16,38,0.45)] backdrop-blur-xl sm:inset-x-auto sm:right-6">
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
            className="rounded-full bg-[#A4432C] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#8E3823]"
          >
            Decline
          </button>
          <button
            type="button"
            onClick={onAccept}
            className="rounded-full bg-[#4E6B9C] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#3F5985]"
          >
            Accept
          </button>
        </div>
      </div>
    );
  }

  // Video Call Interface (matches video.png)
  if (callType === "video") {
    const hasRemoteVideo = Boolean(
      remoteStream && remoteStream.getVideoTracks().length > 0
    );

    return (
      <div className="fixed inset-0 z-50 overflow-hidden bg-[#453459] text-white">
        <audio ref={remoteAudioRef} autoPlay />

        {/* Live Remote Video Layer */}
        {remoteStream && (
          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
            className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${
              hasRemoteVideo ? "opacity-100" : "opacity-0"
            }`}
          />
        )}

        {/* Fallback Plum Avatar Silhouette while waiting for peer video */}
        {!hasRemoteVideo && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#453459]">
            <div className="flex flex-col items-center">
              <div
                className={`flex h-28 w-28 items-center justify-center rounded-full bg-gradient-to-br ${avatarBg} text-3xl font-bold text-[#232234] shadow-2xl ring-8 ring-white/10`}
              >
                <AvatarContent
                  avatarUrl={peer.avatarUrl}
                  name={peer.name}
                  initials={peer.initials}
                />
              </div>
              <p className="mt-4 text-sm font-medium text-white/75">
                {status === "outgoing"
                  ? isRinging
                    ? `Ringing ${peer.name}...`
                    : `Calling ${peer.name}...`
                  : "Waiting for camera video..."}
              </p>
            </div>
          </div>
        )}

        {/* Subtle Top Legibility Scrim */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/30 to-transparent"
        />

        {/* Top-Left Peer Name & Clock */}
        <div className="relative z-10 flex items-start justify-between px-6 pt-6 sm:px-8 sm:pt-7">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-white drop-shadow-xs">
              {peer.name}
            </h2>
            <p className="mt-0.5 text-xs font-medium text-white/80">
              {status === "outgoing"
                ? isRinging
                  ? "Ringing..."
                  : "Calling..."
                : `${formatDuration(elapsedSeconds)} · HD`}
            </p>
          </div>

          {/* Top-Right Add Participant Button */}
          <button
            type="button"
            onClick={() => void handleCopyInvite()}
            aria-label="Invite participant"
            title="Copy call invite link"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-md transition hover:bg-white/25"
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
          <div className="pointer-events-none absolute top-20 left-1/2 z-20 -translate-x-1/2 rounded-full bg-black/55 px-4 py-1.5 text-xs font-semibold text-white backdrop-blur-md">
            {overlayNotice}
          </div>
        )}

        {/* Bottom-Right Floating Self-View PiP Card */}
        <div className="absolute right-5 bottom-24 z-10 h-44 w-32 overflow-hidden rounded-2xl border border-white/50 bg-gradient-to-b from-[#99AEAF] to-[#566C8B] shadow-2xl sm:right-8 sm:bottom-8 sm:h-48 sm:w-36">
          {localStream && (
            <video
              ref={localVideoRef}
              autoPlay
              playsInline
              muted
              className={`h-full w-full -scale-x-100 object-cover transition-opacity ${
                cameraOff ? "opacity-0" : "opacity-100"
              }`}
            />
          )}
          {(!localStream || cameraOff) && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#241E38]/80 text-sm font-bold text-white">
                You
              </div>
              {cameraOff && (
                <span className="text-[11px] font-medium text-white/85">
                  Camera off
                </span>
              )}
            </div>
          )}
          <span className="pointer-events-none absolute bottom-2.5 left-3 text-xs font-semibold text-white drop-shadow">
            You
          </span>
        </div>

        {/* Bottom-Center 5-Button Control Dock */}
        <div className="absolute inset-x-0 bottom-7 z-20 flex items-center justify-center gap-3.5 px-4 sm:gap-4">
          {/* 1. Microphone */}
          <button
            type="button"
            onClick={onToggleMic}
            aria-label={micMuted ? "Unmute microphone" : "Mute microphone"}
            title={micMuted ? "Unmute microphone" : "Mute microphone"}
            className={`flex h-12 w-12 items-center justify-center rounded-full backdrop-blur-md transition ${
              micMuted
                ? "bg-white text-[#2E2542]"
                : "bg-white/20 text-white hover:bg-white/30"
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

          {/* 2. Camera */}
          <button
            type="button"
            onClick={onToggleCamera}
            aria-label={cameraOff ? "Turn camera on" : "Turn camera off"}
            title={cameraOff ? "Turn camera on" : "Turn camera off"}
            className={`flex h-12 w-12 items-center justify-center rounded-full backdrop-blur-md transition ${
              cameraOff
                ? "bg-white text-[#2E2542]"
                : "bg-white/20 text-white hover:bg-white/30"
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

          {/* 3. Screen Share */}
          <button
            type="button"
            onClick={() =>
              showNotice(
                hasRemoteVideo
                  ? "Peer video is active"
                  : "Waiting for HD connection"
              )
            }
            aria-label="Share screen"
            title="Screen options"
            className="flex h-12 w-12 items-center justify-center rounded-full bg-white/20 text-white backdrop-blur-md transition hover:bg-white/30"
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
              <rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
              <line x1="8" y1="21" x2="16" y2="21" />
              <line x1="12" y1="17" x2="12" y2="21" />
            </svg>
          </button>

          {/* 4. Audio-only / In-call Chat Info */}
          <button
            type="button"
            onClick={() => {
              if (onSwitchCallType) {
                onSwitchCallType("audio");
              } else {
                showNotice(`In call with ${peer.name}`);
              }
            }}
            aria-label="Call chat"
            title="Call info"
            className="flex h-12 w-12 items-center justify-center rounded-full bg-white/20 text-white backdrop-blur-md transition hover:bg-white/30"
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
              <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
            </svg>
          </button>

          {/* 5. End Call */}
          <button
            type="button"
            onClick={onEnd}
            aria-label="End call"
            title="End call"
            className="flex h-12 w-12 items-center justify-center rounded-full bg-[#A4432C] text-white shadow-lg transition hover:bg-[#8E3823]"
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
    );
  }

  // Audio Call Interface (matches audio.png)
  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden px-4 text-white"
      style={{
        background:
          "linear-gradient(135deg, #3A2949 0%, #463557 48%, #45567E 100%)",
      }}
    >
      {/* Audio sink */}
      <audio ref={remoteAudioRef} autoPlay />

      {/* Transient Notice Toast */}
      {overlayNotice && (
        <div className="pointer-events-none absolute top-6 left-1/2 z-20 -translate-x-1/2 rounded-full bg-black/45 px-4 py-1.5 text-xs font-semibold text-white backdrop-blur-md">
          {overlayNotice}
        </div>
      )}

      {/* Concentric Rings + Pastel Initial Avatar */}
      <div className="relative flex flex-col items-center">
        <div
          className={`flex h-48 w-48 items-center justify-center rounded-full bg-white/[0.08] ${
            status === "outgoing" ? "animate-pulse" : ""
          }`}
        >
          <div className="flex h-36 w-36 items-center justify-center rounded-full bg-white/[0.10]">
            <div
              className={`flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-br ${avatarBg} text-3xl font-bold text-[#232234] shadow-lg`}
            >
              <AvatarContent
                avatarUrl={peer.avatarUrl}
                name={peer.name}
                initials={peer.initials}
              />
            </div>
          </div>
        </div>

        {/* Name & Clock */}
        <h2 className="mt-6 text-2xl font-bold tracking-tight text-white">
          {peer.name}
        </h2>
        <p className="mt-1.5 text-sm font-medium text-white/75">
          {status === "outgoing"
            ? isRinging
              ? "Voice call · Ringing..."
              : "Voice call · Calling..."
            : `Voice call · ${formatDuration(elapsedSeconds)}`}
        </p>

        {/* Optional Keypad Popover */}
        {keypadOpen && (
          <div className="mt-4 rounded-2xl border border-white/15 bg-black/30 p-3 backdrop-blur-md">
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

        {/* 5-Button Centered Controls */}
        <div className="mt-7 flex items-center justify-center gap-3.5 sm:gap-4">
          {/* 1. Mute Microphone */}
          <button
            type="button"
            onClick={onToggleMic}
            aria-label={micMuted ? "Unmute microphone" : "Mute microphone"}
            title={micMuted ? "Unmute microphone" : "Mute microphone"}
            className={`flex h-12 w-12 items-center justify-center rounded-full transition ${
              micMuted
                ? "bg-white text-[#2E2542]"
                : "bg-white/15 text-white hover:bg-white/25"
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

          {/* 2. Speaker Mute Toggle */}
          <button
            type="button"
            onClick={() => {
              const next = !speakerMuted;
              setSpeakerMuted(next);
              if (remoteAudioRef.current) {
                remoteAudioRef.current.muted = next;
              }
            }}
            aria-label={speakerMuted ? "Unmute speaker" : "Mute speaker"}
            title={speakerMuted ? "Unmute speaker" : "Mute speaker"}
            className={`flex h-12 w-12 items-center justify-center rounded-full transition ${
              speakerMuted
                ? "bg-white text-[#2E2542]"
                : "bg-white/15 text-white hover:bg-white/25"
            }`}
          >
            {speakerMuted ? (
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
                <line x1="23" y1="9" x2="17" y2="15" />
                <line x1="17" y1="9" x2="23" y2="15" />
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
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
              </svg>
            )}
          </button>

          {/* 3. Keypad (3x3 dots icon) */}
          <button
            type="button"
            onClick={() => setKeypadOpen((prev) => !prev)}
            aria-label="Toggle keypad"
            title="Keypad"
            className={`flex h-12 w-12 items-center justify-center rounded-full transition ${
              keypadOpen
                ? "bg-white text-[#2E2542]"
                : "bg-white/15 text-white hover:bg-white/25"
            }`}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="h-4.5 w-4.5"
              fill="currentColor"
            >
              <circle cx="6" cy="6" r="1.4" />
              <circle cx="12" cy="6" r="1.4" />
              <circle cx="18" cy="6" r="1.4" />
              <circle cx="6" cy="12" r="1.4" />
              <circle cx="12" cy="12" r="1.4" />
              <circle cx="18" cy="12" r="1.4" />
              <circle cx="6" cy="18" r="1.4" />
              <circle cx="12" cy="18" r="1.4" />
              <circle cx="18" cy="18" r="1.4" />
            </svg>
          </button>

          {/* 4. Video Camera Button */}
          <button
            type="button"
            onClick={() => {
              if (onSwitchCallType) {
                onSwitchCallType("video");
              } else {
                showNotice("End call and start a Video call to enable camera");
              }
            }}
            aria-label="Video camera"
            title="Video"
            className="flex h-12 w-12 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25"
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
              <polygon points="23 7 16 12 23 17 23 7" />
              <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
            </svg>
          </button>

          {/* 5. End Call */}
          <button
            type="button"
            onClick={onEnd}
            aria-label="End call"
            title="End call"
            className="flex h-12 w-12 items-center justify-center rounded-full bg-[#A4432C] text-white shadow-lg transition hover:bg-[#8E3823]"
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
    </div>
  );
}
