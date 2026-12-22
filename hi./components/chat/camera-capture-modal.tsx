"use client";

import { useEffect, useState } from "react";
import { PhoneCameraView } from "@/components/chat/phone-camera-view";

interface CameraCaptureModalProps {
  open: boolean;
  sending: boolean;
  onClose: () => void;
  onPickFromDevice: () => void;
  onSendPhoto: (
    file: File,
    caption: string,
    kind?: "image" | "video"
  ) => Promise<void>;
}

export function CameraCaptureModal({
  open,
  sending,
  onClose,
  onPickFromDevice,
  onSendPhoto,
}: CameraCaptureModalProps) {
  const [capturedFile, setCapturedFile] = useState<File | null>(null);
  const [capturedUrl, setCapturedUrl] = useState<string | null>(null);
  const [caption, setCaption] = useState("");

  useEffect(() => {
    return () => {
      if (capturedUrl) {
        URL.revokeObjectURL(capturedUrl);
      }
    };
  }, [capturedUrl]);

  function handleRetake() {
    if (capturedUrl) {
      URL.revokeObjectURL(capturedUrl);
    }
    setCapturedFile(null);
    setCapturedUrl(null);
  }

  function handleClose() {
    if (capturedUrl) {
      URL.revokeObjectURL(capturedUrl);
    }
    setCapturedFile(null);
    setCapturedUrl(null);
    setCaption("");
    onClose();
  }

  if (!open) return null;

  if (!capturedUrl) {
    return (
      <PhoneCameraView
        facingMode="environment"
        allowVideo
        ariaLabel="Take a photo or video"
        onClose={handleClose}
        onCapture={(file) => {
          setCapturedFile(file);
          setCapturedUrl(URL.createObjectURL(file));
        }}
        onFallbackUpload={() => {
          handleClose();
          onPickFromDevice();
        }}
        fallbackLabel="Choose from Gallery"
      />
    );
  }

  const isVideo = capturedFile?.type.startsWith("video/") ?? false;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
      <div className="auth-fade-up flex w-full max-w-md flex-col overflow-hidden rounded-3xl border border-[var(--chat-border)] bg-[var(--chat-modal-bg)] text-[var(--chat-text)] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--chat-border)] px-5 py-3.5">
          <div>
            <h2 className="text-base font-bold text-[var(--chat-text)]">
              {isVideo ? "Preview Video" : "Preview Photo"}
            </h2>
            <p className="text-xs text-[var(--chat-text-muted)]">
              Add a caption or retake before sending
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
          {isVideo ? (
            <video
              src={capturedUrl}
              controls
              playsInline
              className="h-full w-full object-contain"
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={capturedUrl}
              alt="Captured preview"
              className="h-full w-full object-contain"
            />
          )}
        </div>

        {capturedFile && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void onSendPhoto(
                capturedFile,
                caption,
                isVideo ? "video" : "image"
              ).then(() => {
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
                {sending ? "Sending..." : isVideo ? "Send Video" : "Send Photo"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
