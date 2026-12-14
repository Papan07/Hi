"use client";

import { useEffect, useRef, useState } from "react";

const WAVEFORM_BARS = [
  38, 65, 50, 88, 72, 42, 95, 68, 52, 82, 90, 48, 76, 60, 86, 44, 70, 54,
] as const;

export function formatAudioClock(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

interface VoiceMessagePlayerProps {
  src: string;
  durationSeconds?: number | null;
  isMe: boolean;
}

export function VoiceMessagePlayer({
  src,
  durationSeconds,
  isMe,
}: VoiceMessagePlayerProps) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [totalDuration, setTotalDuration] = useState(durationSeconds ?? 0);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onLoadedMetadata = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setTotalDuration(audio.duration);
      }
    };
    const onTimeUpdate = () => {
      setCurrentTime(audio.currentTime);
    };
    const onEnded = () => {
      setPlaying(false);
      setCurrentTime(0);
    };
    const onPause = () => setPlaying(false);
    const onPlay = () => setPlaying(true);

    audio.addEventListener("loadedmetadata", onLoadedMetadata);
    audio.addEventListener("timeupdate", onTimeUpdate);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("play", onPlay);

    return () => {
      audio.removeEventListener("loadedmetadata", onLoadedMetadata);
      audio.removeEventListener("timeupdate", onTimeUpdate);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("play", onPlay);
    };
  }, [src]);

  function togglePlay(event: React.MouseEvent) {
    event.stopPropagation();
    const audio = audioRef.current;
    if (!audio) return;

    if (playing) {
      audio.pause();
    } else {
      void audio.play().catch(() => {});
    }
  }

  function handleSeek(event: React.MouseEvent<HTMLDivElement>, barIdx: number) {
    event.stopPropagation();
    const audio = audioRef.current;
    const effectiveTotal = totalDuration || durationSeconds || 0;
    if (!audio || effectiveTotal <= 0) return;
    const targetTime = ((barIdx + 1) / WAVEFORM_BARS.length) * effectiveTotal;
    audio.currentTime = targetTime;
    setCurrentTime(targetTime);
  }

  const effectiveTotal = totalDuration || durationSeconds || 0;
  const progressRatio =
    effectiveTotal > 0 ? Math.min(1, currentTime / effectiveTotal) : 0;

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="my-1 flex min-w-[205px] items-center gap-2.5 sm:min-w-[235px]"
    >
      <audio ref={audioRef} src={src} preload="metadata" />

      <button
        type="button"
        onClick={togglePlay}
        aria-label={playing ? "Pause voice message" : "Play voice message"}
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition active:scale-95 ${
          isMe
            ? "bg-white/20 text-white hover:bg-white/30"
            : "bg-[var(--chat-accent)] text-white hover:bg-[var(--chat-accent-hover)]"
        }`}
      >
        {playing ? (
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="h-4 w-4"
            fill="currentColor"
          >
            <rect x="6" y="5" width="4" height="14" rx="1" />
            <rect x="14" y="5" width="4" height="14" rx="1" />
          </svg>
        ) : (
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="h-4 w-4 translate-x-0.5"
            fill="currentColor"
          >
            <polygon points="6 4 20 12 6 20 6 4" />
          </svg>
        )}
      </button>

      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex h-6 items-center gap-[3px]">
          {WAVEFORM_BARS.map((heightPct, idx) => {
            const barProgress = (idx + 1) / WAVEFORM_BARS.length;
            const active = barProgress <= progressRatio;
            return (
              <div
                key={idx}
                onClick={(e) => handleSeek(e, idx)}
                style={{ height: `${Math.round((heightPct / 100) * 22)}px` }}
                className={`w-1 flex-1 cursor-pointer rounded-full transition-colors ${
                  active
                    ? isMe
                      ? "bg-[#FCE6CF]"
                      : "bg-[var(--chat-accent-soft)]"
                    : isMe
                      ? "bg-white/35"
                      : "bg-[var(--chat-text-faint)] opacity-45"
                }`}
              />
            );
          })}
        </div>

        <div className="flex items-center justify-between text-[10px] opacity-80">
          <span>
            {playing || currentTime > 0
              ? formatAudioClock(currentTime)
              : formatAudioClock(effectiveTotal)}
          </span>
          <span>Voice</span>
        </div>
      </div>
    </div>
  );
}
