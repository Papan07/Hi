"use client";

import { useEffect, useRef, useState } from "react";

interface PhoneCameraViewProps {
  facingMode?: "user" | "environment";
  ariaLabel?: string;
  onClose: () => void;
  onCapture: (file: File) => void;
  onFallbackUpload?: () => void;
  fallbackLabel?: string;
}

/**
 * Fullscreen phone-style camera viewfinder with clean black top/bottom bars
 * and a centered white-ring shutter capture button.
 */
export function PhoneCameraView({
  facingMode = "user",
  ariaLabel = "Camera",
  onClose,
  onCapture,
  onFallbackUpload,
  fallbackLabel = "Upload from device",
}: PhoneCameraViewProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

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
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode },
          audio: false,
        });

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
      if (streamRef.current) {
        for (const t of streamRef.current.getTracks()) t.stop();
        streamRef.current = null;
      }
    };
  }, [facingMode]);

  function handleShutter() {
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
      {/* Top Black Bar (no text, clean close icon) */}
      <div className="flex h-14 shrink-0 items-center bg-black px-4">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close camera"
          className="flex h-9 w-9 items-center justify-center rounded-full text-lg text-white/90 transition hover:bg-white/10"
        >
          ✕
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

      {/* Bottom Black Bar (only centered phone-style shutter ring) */}
      <div className="flex h-[168px] shrink-0 items-center justify-center bg-black pb-3">
        {!cameraError && (
          <button
            type="button"
            disabled={!cameraReady}
            onClick={handleShutter}
            aria-label="Capture photo"
            className="flex h-[76px] w-[76px] items-center justify-center rounded-full border-[4px] border-white bg-transparent transition active:scale-90 disabled:opacity-40"
          />
        )}
      </div>
    </div>
  );
}
