"use client";

import { useEffect, useState } from "react";

interface MediaPreviewModalProps {
  file: File | null;
  sending: boolean;
  onClose: () => void;
  onSend: (file: File, caption: string) => Promise<void>;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function MediaPreviewModal({
  file,
  sending,
  onClose,
  onSend,
}: MediaPreviewModalProps) {
  const [caption, setCaption] = useState("");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!file) {
      return;
    }
    const url = URL.createObjectURL(file);
    const timer = setTimeout(() => {
      setPreviewUrl(url);
      setCaption("");
    }, 0);
    return () => {
      clearTimeout(timer);
      URL.revokeObjectURL(url);
    };
  }, [file]);

  if (!file) return null;

  const isImage = file.type.startsWith("image/");
  const isVideo = file.type.startsWith("video/");
  const isAudio = file.type.startsWith("audio/");

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
      <div className="auth-fade-up flex w-full max-w-md flex-col overflow-hidden rounded-3xl border border-[var(--chat-border)] bg-[var(--chat-modal-bg)] text-[var(--chat-text)] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--chat-border)] px-5 py-3.5">
          <div className="min-w-0 pr-3">
            <h2 className="truncate text-base font-bold text-[var(--chat-text)]">
              Send Media
            </h2>
            <p className="truncate text-xs text-[var(--chat-text-muted)]">
              {file.name} · {formatBytes(file.size)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close media preview"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--chat-surface)] text-[var(--chat-text-muted)] hover:bg-[var(--chat-surface-hover)] hover:text-[var(--chat-text)]"
          >
            ✕
          </button>
        </div>

        <div className="flex max-h-72 min-h-44 items-center justify-center overflow-hidden bg-black/35 p-3">
          {isImage && previewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={previewUrl}
              alt={file.name}
              className="max-h-64 rounded-2xl object-contain"
            />
          ) : isVideo && previewUrl ? (
            <video
              src={previewUrl}
              controls
              playsInline
              className="max-h-64 w-full rounded-2xl"
            />
          ) : isAudio && previewUrl ? (
            <div className="w-full px-3">
              <audio src={previewUrl} controls className="w-full" />
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2 rounded-2xl border border-[var(--chat-border)] bg-[var(--chat-surface)] px-6 py-6 text-center">
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-9 w-9 text-[var(--chat-accent-soft)]"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
              </svg>
              <p className="max-w-xs truncate text-sm font-semibold text-[var(--chat-text)]">
                {file.name}
              </p>
              <p className="text-xs text-[var(--chat-text-muted)]">
                {formatBytes(file.size)}
              </p>
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void onSend(file, caption);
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
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={sending}
              onClick={onClose}
              className="rounded-full px-4 py-2 text-xs font-semibold text-[var(--chat-text-muted)] hover:bg-[var(--chat-surface-hover)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={sending}
              className="rounded-full bg-[var(--chat-accent)] px-5 py-2 text-xs font-bold text-white transition hover:bg-[var(--chat-accent-hover)] disabled:opacity-50"
            >
              {sending ? "Uploading..." : "Send Media"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
