"use client";

import { useEffect, useRef } from "react";
import type {
  CallPeerInfo,
  CallStatus,
  CallType,
} from "@/components/chat/use-webrtc-call";

interface WebRtcCallOverlayProps {
  status: CallStatus;
  callType: CallType;
  peer: CallPeerInfo | null;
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
}: WebRtcCallOverlayProps) {
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const remoteAudioRef = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    if (localVideoRef.current && localStream) {
      localVideoRef.current.srcObject = localStream;
    }
  }, [localStream, status]);

  useEffect(() => {
    if (remoteVideoRef.current && remoteStream) {
      remoteVideoRef.current.srcObject = remoteStream;
    }
    if (remoteAudioRef.current && remoteStream) {
      remoteAudioRef.current.srcObject = remoteStream;
    }
  }, [remoteStream, status]);

  if (status === "idle" || !peer) {
    return null;
  }

  if (status === "incoming") {
    return (
      <div className="fixed inset-x-4 top-5 z-50 mx-auto max-w-sm rounded-3xl border border-[#F0D7C0] bg-white p-5 shadow-[0_22px_50px_rgba(90,28,70,0.28)] sm:inset-x-auto sm:right-6">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 shrink-0 animate-pulse items-center justify-center rounded-full bg-gradient-to-br from-[#8B2B58] to-[#5A1C46] text-sm font-bold text-white ring-4 ring-[#FCE6CF]">
            {peer.initials}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#78244C]">
              Incoming {callType === "video" ? "Video" : "Audio"} Call
            </p>
            <p className="truncate text-base font-bold text-[#2E2B36]">
              {peer.name}
            </p>
            <p className="truncate text-xs text-[#827C8B]">{peer.handle}</p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onDecline}
            className="rounded-full bg-[#FDECEE] px-4 py-2.5 text-xs font-bold text-[#B83248] transition hover:bg-[#FAD6DA]"
          >
            Decline
          </button>
          <button
            type="button"
            onClick={onAccept}
            className="rounded-full bg-[#78244C] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#611B3C]"
          >
            Accept
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F0C18]/85 p-4 backdrop-blur-md">
      <div className="relative flex h-[82dvh] max-h-[640px] w-full max-w-2xl flex-col justify-between overflow-hidden rounded-3xl border border-[#78244C]/30 bg-gradient-to-b from-[#3A122C] to-[#1F0B18] p-6 text-white shadow-2xl">
        {/* Hidden audio sink for audio calls */}
        <audio ref={remoteAudioRef} autoPlay />

        {/* Video background if video call */}
        {callType === "video" && (
          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
            className="absolute inset-0 h-full w-full object-cover opacity-90"
          />
        )}

        {/* Top Call Header */}
        <div className="relative z-10 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#FCE6CF]">
              {callType === "video" ? "WebRTC Video Call" : "WebRTC Audio Call"}
            </p>
            <h2 className="mt-0.5 text-xl font-bold">{peer.name}</h2>
            <p className="text-xs text-[#FCE6CF]/80">
              {status === "outgoing"
                ? "Ringing..."
                : formatDuration(elapsedSeconds)}
            </p>
          </div>

          <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-[#FCE6CF] backdrop-blur-xs">
            {status === "connected" ? "Connected" : "Connecting..."}
          </span>
        </div>

        {/* Center Avatar for Audio Calls or Waiting State */}
        {(callType === "audio" || status === "outgoing") && (
          <div className="relative z-10 my-auto flex flex-col items-center">
            <div className="flex h-28 w-28 items-center justify-center rounded-full bg-gradient-to-br from-[#D66870] to-[#78244C] text-3xl font-bold text-white shadow-xl ring-8 ring-[#FCE6CF]/20">
              {peer.initials}
            </div>
            <p className="mt-4 text-sm text-[#FCE6CF]/90">
              {status === "outgoing"
                ? `Calling ${peer.handle}...`
                : "Encrypted peer-to-peer audio"}
            </p>
          </div>
        )}

        {/* Local Self-View PiP for Video Calls */}
        {callType === "video" && localStream && (
          <div className="relative z-10 ml-auto mt-auto mb-4 h-36 w-28 overflow-hidden rounded-2xl border-2 border-[#FCE6CF]/60 bg-black shadow-lg sm:h-44 sm:w-32">
            <video
              ref={localVideoRef}
              autoPlay
              playsInline
              muted
              className={`h-full w-full -scale-x-100 object-cover ${
                cameraOff ? "opacity-0" : "opacity-100"
              }`}
            />
            {cameraOff && (
              <div className="absolute inset-0 flex items-center justify-center text-xs text-[#FCE6CF]">
                Camera Off
              </div>
            )}
          </div>
        )}

        {/* Bottom Controls */}
        <div className="relative z-10 flex items-center justify-center gap-4">
          <button
            type="button"
            onClick={onToggleMic}
            aria-label={micMuted ? "Unmute microphone" : "Mute microphone"}
            className={`flex h-12 w-12 items-center justify-center rounded-full transition ${
              micMuted
                ? "bg-[#FCE6CF] text-[#5A1C46]"
                : "bg-white/15 text-white hover:bg-white/25"
            }`}
            title={micMuted ? "Unmute microphone" : "Mute microphone"}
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

          {callType === "video" && (
            <button
              type="button"
              onClick={onToggleCamera}
              aria-label={cameraOff ? "Turn camera on" : "Turn camera off"}
              className={`flex h-12 w-12 items-center justify-center rounded-full transition ${
                cameraOff
                  ? "bg-[#FCE6CF] text-[#5A1C46]"
                  : "bg-white/15 text-white hover:bg-white/25"
              }`}
              title={cameraOff ? "Turn camera on" : "Turn camera off"}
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
          )}

          <button
            type="button"
            onClick={onEnd}
            className="flex h-12 items-center justify-center gap-2 rounded-full bg-[#D93848] px-6 text-sm font-bold text-white shadow-lg transition hover:bg-[#B82837]"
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
              <path d="M10.68 13.31a16 16 0 0 0 3.41 2.6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.42 19.42 0 0 1-3.33-2.67" />
              <path d="M4.22 4.22A19.79 19.79 0 0 0 1.93 7.6a2 2 0 0 0 1.72 2.81l3-.45" />
              <line x1="1" y1="1" x2="23" y2="23" />
            </svg>
            End Call
          </button>
        </div>
      </div>
    </div>
  );
}
