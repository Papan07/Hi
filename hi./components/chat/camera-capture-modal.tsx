"use client";

import { useCallback, useEffect, useRef, useState } from "react";

interface CameraCaptureModalProps {
  open: boolean;
  sending: boolean;
  onClose: () => void;
  onPickFromDevice: () => void;
  onSendPhoto: (file: File, caption: string) => Promise<void>;
}

export function CameraCaptureModal({
  open,
  sending,
  onClose,
  onPickFromDevice,
  onSendPhoto,
}: CameraCaptureModalProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [capturedFile, setCapturedFile] = useState<File | null>(null);
  const [capturedUrl, setCapturedUrl] = useState<string | null>(null);
  const [caption, setCaption] = useState("");

  const stopCameraTracks = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!open || capturedUrl) {
      stopCameraTracks();
      return;
    }

    let cancelled = false;

    async function startCamera() {
      await Promise.resolve();
      if (cancelled) return;
      setCameraError(null);
      setCameraReady(false);

      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        setCameraError("Camera access is not supported in this browser.");
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode },
          audio: false,
        });

        if (cancelled) {
          for (const track of stream.getTracks()) track.stop();
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setCameraReady(true);
      } catch (err) {
        if (!cancelled) {
          setCameraError(
            err instanceof Error
              ? err.message
              : "Could not access your camera. Please grant camera permission or choose a file instead."
          );
        }
      }
    }

    void startCamera();

    return () => {
      cancelled = true;
      stopCameraTracks();
    };
  }, [open, facingMode, capturedUrl, stopCameraTracks]);

  useEffect(() => {
    return () => {
      if (capturedUrl) {
        URL.revokeObjectURL(capturedUrl);
      }
    };
  }, [capturedUrl]);

  function handleCapture() {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
      return;
    }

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
        const filename = `camera-${Date.now()}.jpg`;
        const file = new File([blob], filename, { type: "image/jpeg" });
        const preview = URL.createObjectURL(file);
        setCapturedFile(file);
        setCapturedUrl(preview);
        setCameraReady(false);
        stopCameraTracks();
      },
      "image/jpeg",
      0.9
    );
  }

  function handleRetake() {
    if (capturedUrl) {
      URL.revokeObjectURL(capturedUrl);
    }
    setCameraReady(false);
    setCapturedFile(null);
    setCapturedUrl(null);
  }

  function handleClose() {
    stopCameraTracks();
    setCameraReady(false);
    if (capturedUrl) {
      URL.revokeObjectURL(capturedUrl);
    }
    setCapturedFile(null);
    setCapturedUrl(null);
    setCaption("");
    setCameraError(null);
    onClose();
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
      <div className="auth-fade-up flex w-full max-w-md flex-col overflow-hidden rounded-3xl border border-[var(--chat-border)] bg-[var(--chat-modal-bg)] text-[var(--chat-text)] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--chat-border)] px-5 py-3.5">
          <div>
            <h2 className="text-base font-bold text-[var(--chat-text)]">
              {capturedUrl ? "Preview Photo" : "Take a Photo"}
            </h2>
            <p className="text-xs text-[var(--chat-text-muted)]">
              {capturedUrl
                ? "Add a caption or retake before sending"
                : "Click the shutter to capture a photo"}
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close camera"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--chat-surface)] text-[var(--chat-text-muted)] hover:bg-[var(--chat-surface-hover)] hover:text-[var(--chat-text)]"
          >
            ✕
          </button>
        </div>

        <div className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden bg-black">
          {capturedUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={capturedUrl}
              alt="Captured preview"
              className="h-full w-full object-contain"
            />
          ) : cameraError ? (
            <div className="flex flex-col items-center px-6 text-center text-white">
              <p className="text-xs text-red-300">{cameraError}</p>
              <button
                type="button"
                onClick={() => {
                  handleClose();
                  onPickFromDevice();
                }}
                className="mt-4 rounded-full bg-white px-4 py-2 text-xs font-bold text-[#1A1618]"
              >
                Choose Photo from Device
              </button>
            </div>
          ) : (
            <>
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className={`h-full w-full object-cover ${
                  facingMode === "user" ? "-scale-x-100" : ""
                }`}
              />
              {!cameraReady && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/60 text-xs text-white/80">
                  Starting camera...
                </div>
              )}
            </>
          )}
        </div>

        {capturedUrl && capturedFile ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void onSendPhoto(capturedFile, caption).then(() => {
                handleClose();
              });
            }}
            className="space-y-3 p-4"
          >
            <input
              type="text"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Add a caption (optional)..."
              className="w-full rounded-xl border border-[var(--chat-border)] bg-[var(--chat-input-bg)] px-3.5 py-2 text-sm text-[var(--chat-text)] outline-none placeholder:text-[var(--chat-text-faint)] focus:border-[var(--chat-accent-soft)]"
            />
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={sending}
                onClick={handleRetake}
                className="rounded-full border border-[var(--chat-border)] bg-[var(--chat-surface)] px-4 py-2 text-xs font-semibold text-[var(--chat-text)] hover:bg-[var(--chat-surface-hover)] disabled:opacity-50"
              >
                Retake
              </button>
              <button
                type="submit"
                disabled={sending}
                className="rounded-full bg-[var(--chat-accent)] px-5 py-2 text-xs font-bold text-white transition hover:bg-[var(--chat-accent-hover)] disabled:opacity-50"
              >
                {sending ? "Sending..." : "Send Photo"}
              </button>
            </div>
          </form>
        ) : (
          <div className="flex items-center justify-between px-5 py-4">
            <button
              type="button"
              onClick={() =>
                setFacingMode((prev) =>
                  prev === "user" ? "environment" : "user"
                )
              }
              className="rounded-full border border-[var(--chat-border)] bg-[var(--chat-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--chat-text)] hover:bg-[var(--chat-surface-hover)]"
            >
              Flip Camera
            </button>

            <button
              type="button"
              disabled={!cameraReady}
              onClick={handleCapture}
              aria-label="Capture photo"
              className="flex h-14 w-14 items-center justify-center rounded-full border-4 border-[var(--chat-accent-soft)] bg-white shadow-lg transition hover:scale-105 active:scale-95 disabled:opacity-40"
            >
              <span className="h-10 w-10 rounded-full bg-[var(--chat-accent)]" />
            </button>

            <button
              type="button"
              onClick={() => {
                handleClose();
                onPickFromDevice();
              }}
              className="rounded-full border border-[var(--chat-border)] bg-[var(--chat-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--chat-text)] hover:bg-[var(--chat-surface-hover)]"
            >
              Gallery
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
