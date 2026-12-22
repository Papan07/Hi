"use client";

import { useEffect, useRef, useState } from "react";

interface PhoneCameraViewProps {
  facingMode?: "user" | "environment";
  allowVideo?: boolean;
  ariaLabel?: string;
  onClose: () => void;
  onCapture: (file: File) => void;
  onFallbackUpload?: () => void;
  fallbackLabel?: string;
}

function formatClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

/**
 * Fullscreen phone-style camera viewfinder supporting front/rear flip,
 * photo snap, video recording, and gallery browse fallback.
 */
export function PhoneCameraView({
  facingMode: initialFacingMode = "environment",
  allowVideo = true,
  ariaLabel = "Camera",
  onClose,
  onCapture,
  onFallbackUpload,
  fallbackLabel = "Browse gallery",
}: PhoneCameraViewProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);

  const [facingMode, setFacingMode] = useState<"user" | "environment">(
    initialFacingMode
  );
  const [captureMode, setCaptureMode] = useState<"photo" | "video">("photo");
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function openStream(wantsAudio: boolean): Promise<MediaStream> {
      try {
        return await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facingMode } },
          audio: wantsAudio,
        });
      } catch {
        return await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: wantsAudio,
        });
      }
    }

    async function startCamera() {
      setCameraReady(false);
      setCameraError(null);

      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices?.getUserMedia
      ) {
        setCameraError("Camera is not available in this browser.");
        return;
      }

      try {
        let stream: MediaStream;
        try {
          stream = await openStream(captureMode === "video");
        } catch {
          // Retry without audio if microphone permission is denied while video works
          stream = await openStream(false);
        }

        if (cancelled) {
          for (const t of stream.getTracks()) t.stop();
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
          setCameraReady(true);
        }
      } catch {
        if (!cancelled) {
          setCameraError("Camera permission denied or unavailable.");
        }
      }
    }

    void startCamera();

    return () => {
      cancelled = true;
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        try {
          recorderRef.current.onstop = null;
          recorderRef.current.stop();
        } catch {
          // Ignore recorder stop errors.
        }
      }
      recorderRef.current = null;
      if (streamRef.current) {
        for (const t of streamRef.current.getTracks()) t.stop();
        streamRef.current = null;
      }
    };
  }, [facingMode, captureMode]);

  function handleShutter() {
    if (captureMode === "video") {
      if (recording) {
        if (recorderRef.current && recorderRef.current.state !== "inactive") {
          recorderRef.current.stop();
        }
        return;
      }

      const stream = streamRef.current;
      if (!stream || typeof MediaRecorder === "undefined") return;

      const candidates = [
        "video/webm;codecs=vp8,opus",
        "video/webm",
        "video/mp4",
      ];
      const mimeType = candidates.find((c) => MediaRecorder.isTypeSupported(c));
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };
      recorder.onstop = () => {
        if (timerRef.current !== null) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
        setRecording(false);
        setRecordSeconds(0);
        const type = recorder.mimeType || "video/webm";
        const ext = type.includes("mp4") ? "mp4" : "webm";
        const blob = new Blob(chunksRef.current, { type });
        chunksRef.current = [];
        if (blob.size > 0) {
          const file = new File([blob], `video-${Date.now()}.${ext}`, { type });
          onCapture(file);
        }
      };

      recorderRef.current = recorder;
      recorder.start(250);
      setRecording(true);
      setRecordSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordSeconds((prev) => prev + 1);
      }, 1000);
      return;
    }

    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    if (facingMode === "user") {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `camera-${Date.now()}.jpg`, {
          type: "image/jpeg",
        });
        onCapture(file);
      },
      "image/jpeg",
      0.92
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
      className="fixed inset-0 z-[60] flex flex-col bg-black text-white select-none"
    >
      {/* Top Black Bar */}
      <div className="flex h-14 shrink-0 items-center justify-between bg-black px-4">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close camera"
          className="flex h-9 w-9 items-center justify-center rounded-full text-lg text-white/90 transition hover:bg-white/10"
        >
          ✕
        </button>

        {recording ? (
          <div className="flex items-center gap-2 rounded-full bg-red-600/90 px-3 py-1 text-xs font-bold text-white">
            <span className="h-2 w-2 animate-pulse rounded-full bg-white" />
            <span>{formatClock(recordSeconds)}</span>
          </div>
        ) : (
          <span className="text-xs font-semibold text-white/75">
            {captureMode === "video" ? "Video" : "Photo"}
          </span>
        )}

        <button
          type="button"
          disabled={recording}
          onClick={() =>
            setFacingMode((prev) => (prev === "user" ? "environment" : "user"))
          }
          aria-label="Switch camera"
          title="Flip camera"
          className="flex h-9 w-9 items-center justify-center rounded-full text-white/90 transition hover:bg-white/10 disabled:opacity-40"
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
            <path d="M11 19H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h5" />
            <path d="M13 5h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-5" />
            <circle cx="12" cy="12" r="3" />
            <path d="m18 22-3-3 3-3" />
            <path d="m6 2 3 3-3 3" />
          </svg>
        </button>
      </div>

      {/* Middle Framed Camera Viewfinder */}
      <div className="relative flex flex-1 items-center justify-center overflow-hidden bg-black">
        {cameraError ? (
          <div className="flex flex-col items-center gap-4 px-6 text-center">
            <p className="text-sm text-white/80">{cameraError}</p>
            {onFallbackUpload && (
              <button
                type="button"
                onClick={onFallbackUpload}
                className="rounded-full bg-white px-5 py-2.5 text-xs font-bold text-black"
              >
                {fallbackLabel}
              </button>
            )}
          </div>
        ) : (
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className={`h-full w-full object-cover ${
              facingMode === "user" ? "-scale-x-100" : ""
            }`}
          />
        )}
      </div>

      {/* Bottom Bar: Mode Switch + Shutter + Gallery */}
      <div className="flex shrink-0 flex-col items-center gap-3 bg-black px-6 pt-3 pb-7">
        {allowVideo && !cameraError && (
          <div className="flex items-center gap-2 rounded-full bg-white/10 p-1 text-xs font-semibold">
            <button
              type="button"
              disabled={recording}
              onClick={() => setCaptureMode("photo")}
              className={`rounded-full px-4 py-1 transition ${
                captureMode === "photo"
                  ? "bg-white text-black"
                  : "text-white/75 hover:text-white"
              }`}
            >
              Photo
            </button>
            <button
              type="button"
              disabled={recording}
              onClick={() => setCaptureMode("video")}
              className={`rounded-full px-4 py-1 transition ${
                captureMode === "video"
                  ? "bg-white text-black"
                  : "text-white/75 hover:text-white"
              }`}
            >
              Video
            </button>
          </div>
        )}

        <div className="flex w-full max-w-xs items-center justify-between">
          {onFallbackUpload ? (
            <button
              type="button"
              disabled={recording}
              onClick={onFallbackUpload}
              aria-label={fallbackLabel}
              title={fallbackLabel}
              className="flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25 disabled:opacity-40"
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
                <rect x="3" y="3" width="18" height="18" rx="2" />
                <circle cx="8.5" cy="8.5" r="1.5" />
                <polyline points="21 15 16 10 5 21" />
              </svg>
            </button>
          ) : (
            <span className="h-11 w-11" />
          )}

          {!cameraError ? (
            <button
              type="button"
              disabled={!cameraReady}
              onClick={handleShutter}
              aria-label={
                captureMode === "video"
                  ? recording
                    ? "Stop recording"
                    : "Record video"
                  : "Capture photo"
              }
              className="flex h-[76px] w-[76px] items-center justify-center rounded-full border-[4px] border-white bg-transparent transition active:scale-90 disabled:opacity-40"
            >
              {captureMode === "video" && (
                <span
                  className={`transition-all ${
                    recording
                      ? "h-6 w-6 rounded-md bg-red-500"
                      : "h-12 w-12 rounded-full bg-red-500"
                  }`}
                />
              )}
            </button>
          ) : (
            <span className="h-[76px] w-[76px]" />
          )}

          <button
            type="button"
            disabled={recording}
            onClick={() =>
              setFacingMode((prev) =>
                prev === "user" ? "environment" : "user"
              )
            }
            aria-label="Flip camera"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25 disabled:opacity-40"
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
              <polyline points="23 4 23 10 17 10" />
              <polyline points="1 20 1 14 7 14" />
              <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}
