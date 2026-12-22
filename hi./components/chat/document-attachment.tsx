"use client";

import { useEffect, useState } from "react";
import {
  describeFileType,
  formatFileSize,
  getFileExtension,
  isBrowserPreviewableDocument,
  isTextPreviewableDocument,
  resolveMimeForExtension,
  sanitizeDownloadFilename,
} from "@/lib/chat/media-types";

const DOWNLOADED_STORAGE_KEY = "hi_downloaded_docs_v1";

interface CachedDocBlob {
  blobUrl: string;
  size: number;
  mimeType: string;
  blob: Blob;
}

const sessionDocCache = new Map<string, CachedDocBlob>();

function getPersistedDownloadedUrls(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = window.localStorage.getItem(DOWNLOADED_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? new Set(parsed.filter((item): item is string => typeof item === "string"))
      : new Set();
  } catch {
    return new Set();
  }
}

function markUrlPersistedDownloaded(url: string): void {
  if (typeof window === "undefined") return;
  try {
    const set = getPersistedDownloadedUrls();
    set.add(url);
    const list = Array.from(set).slice(-200);
    window.localStorage.setItem(DOWNLOADED_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage quota errors.
  }
}

function triggerBlobDownload(blobUrl: string, fileName: string): void {
  const link = document.createElement("a");
  link.href = blobUrl;
  link.download = fileName;
  link.rel = "noopener noreferrer";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function triggerDirectServerDownload(url: string, fileName: string): void {
  const sep = url.includes("?") ? "&" : "?";
  const downloadUrl = `${url}${sep}download=1&name=${encodeURIComponent(fileName)}`;
  const link = document.createElement("a");
  link.href = downloadUrl;
  link.download = fileName;
  link.rel = "noopener noreferrer";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

async function fetchDocumentBlob(
  url: string,
  ext: string,
  onProgress?: (percent: number | null) => void
): Promise<CachedDocBlob> {
  const existing = sessionDocCache.get(url);
  if (existing) {
    return existing;
  }

  const response = await fetch(url, { credentials: "same-origin" });
  if (!response.ok) {
    throw new Error(`Download failed (${response.status})`);
  }

  const contentLengthHeader = response.headers.get("content-length");
  const totalBytes = contentLengthHeader
    ? Number.parseInt(contentLengthHeader, 10)
    : 0;
  const targetMime = resolveMimeForExtension(
    ext,
    response.headers.get("content-type")
  );

  let blob: Blob;
  if (response.body && typeof response.body.getReader === "function") {
    const reader = response.body.getReader();
    const chunks: Uint8Array<ArrayBuffer>[] = [];
    let received = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        const copy = new Uint8Array(value.byteLength);
        copy.set(value);
        chunks.push(copy);
        received += value.byteLength;
        if (onProgress) {
          onProgress(
            totalBytes > 0
              ? Math.min(100, Math.round((received / totalBytes) * 100))
              : null
          );
        }
      }
    }
    blob = new Blob(chunks, { type: targetMime });
  } else {
    const buffer = await response.arrayBuffer();
    blob = new Blob([buffer], { type: targetMime });
  }

  const blobUrl = URL.createObjectURL(blob);
  const cached: CachedDocBlob = {
    blobUrl,
    size: blob.size,
    mimeType: targetMime,
    blob,
  };
  sessionDocCache.set(url, cached);
  return cached;
}

export interface DocumentOpenPayload {
  url: string;
  label: string;
  ext: string;
  size: number | null;
  mimeType: string;
}

interface DocumentTypeIconProps {
  ext: string;
  className?: string;
}

export function DocumentTypeIcon({
  ext,
  className = "h-11 w-9",
}: DocumentTypeIconProps) {
  const badge = (ext || "FILE").toUpperCase().slice(0, 5);
  const fontSize =
    badge.length <= 3 ? "9.5" : badge.length === 4 ? "7.6" : "6.5";

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 36 44"
      className={`shrink-0 select-none ${className}`}
      fill="none"
    >
      {/* Main folded-corner document body */}
      <path
        d="M5 2C3.34315 2 2 3.34315 2 5V39C2 40.6569 3.34315 42 5 42H31C32.6569 42 34 40.6569 34 39V13L23 2H5Z"
        fill="#737D84"
      />
      {/* Folded top-right dog-ear */}
      <path d="M23 2V10C23 11.6569 24.3431 13 26 13H34L23 2Z" fill="#ACB5BC" />
      {/* Extension badge text */}
      <text
        x="18"
        y="30"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize={fontSize}
        fontWeight="800"
        fontFamily="system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
        letterSpacing="0.3"
      >
        {badge}
      </text>
    </svg>
  );
}

interface DocumentAttachmentCardProps {
  url: string;
  label?: string | null;
  size?: number | null;
  isMe: boolean;
  onOpenDocument: (doc: DocumentOpenPayload) => void;
}

export function DocumentAttachmentCard({
  url,
  label,
  size,
  isMe,
  onOpenDocument,
}: DocumentAttachmentCardProps) {
  const ext = getFileExtension(label, url);
  const displayName = sanitizeDownloadFilename(label, ext || undefined);
  const mimeType = resolveMimeForExtension(ext);

  const [downloaded, setDownloaded] = useState<boolean>(() => {
    if (sessionDocCache.has(url)) return true;
    return getPersistedDownloadedUrls().has(url);
  });
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [fetchedSize, setFetchedSize] = useState<number | null>(
    () => sessionDocCache.get(url)?.size ?? null
  );
  const knownSize =
    typeof size === "number" && size > 0 ? size : fetchedSize;

  async function handleCardClick(e: React.MouseEvent) {
    e.stopPropagation();
    if (downloading) return;

    if (downloaded) {
      onOpenDocument({
        url,
        label: displayName,
        ext,
        size: knownSize,
        mimeType,
      });
      return;
    }

    await startDownload();
  }

  async function startDownload() {
    if (downloading) return;
    setDownloading(true);
    setProgress(null);

    try {
      const cached = await fetchDocumentBlob(url, ext, (pct) => {
        setProgress(pct);
      });
      if (cached.size > 0) {
        setFetchedSize(cached.size);
      }
      triggerBlobDownload(cached.blobUrl, displayName);
      markUrlPersistedDownloaded(url);
      setDownloaded(true);
    } catch {
      // Fallback to direct server download with Content-Disposition attachment
      triggerDirectServerDownload(url, displayName);
      markUrlPersistedDownloaded(url);
      setDownloaded(true);
    } finally {
      setDownloading(false);
      setProgress(null);
    }
  }

  const formattedSize = formatFileSize(knownSize);
  const subtitle = downloading
    ? progress !== null
      ? `Downloading… ${progress}%`
      : "Downloading…"
    : formattedSize || describeFileType(ext);

  return (
    <button
      type="button"
      onClick={(e) => void handleCardClick(e)}
      aria-label={
        downloaded
          ? `Open ${displayName}`
          : `Download ${displayName}`
      }
      className={`group flex w-full min-w-[235px] max-w-[310px] items-center gap-3 rounded-[14px] px-3 py-2.5 text-left transition active:scale-[0.99] sm:min-w-[260px] ${
        isMe
          ? "bg-black/20 hover:bg-black/25"
          : "bg-black/[0.06] hover:bg-black/[0.10]"
      }`}
    >
      <DocumentTypeIcon ext={ext} className="h-11 w-9" />

      <div className="min-w-0 flex-1">
        <p className="truncate text-[14px] font-semibold leading-snug">
          {displayName}
        </p>
        <p
          style={{
            color: isMe
              ? "var(--chat-bubble-me-muted)"
              : "var(--chat-bubble-them-muted)",
          }}
          className="mt-0.5 truncate text-xs leading-tight"
        >
          {subtitle}
        </p>
      </div>

      {/* Right circular download / progress / open control */}
      <span
        className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 transition ${
          downloading
            ? isMe
              ? "border-white/35 text-white"
              : "border-[var(--chat-accent)]/30 text-[var(--chat-accent)]"
            : downloaded
              ? isMe
                ? "border-white/45 bg-white/10 text-white group-hover:border-white/80 group-hover:bg-white/20"
                : "border-[var(--chat-accent)]/40 bg-[var(--chat-accent)]/10 text-[var(--chat-accent)] group-hover:border-[var(--chat-accent)]"
              : isMe
                ? "border-white/85 text-white group-hover:bg-white/15"
                : "border-[var(--chat-accent)] text-[var(--chat-accent)] group-hover:bg-[var(--chat-accent)]/10"
        }`}
      >
        {downloading ? (
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="h-4.5 w-4.5 animate-spin"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
          >
            <circle cx="12" cy="12" r="9" className="opacity-25" />
            <path d="M12 3a9 9 0 0 1 9 9" />
          </svg>
        ) : downloaded ? (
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
            <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
            <polyline points="15 3 21 3 21 9" />
            <line x1="10" y1="14" x2="21" y2="3" />
          </svg>
        ) : (
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="h-4.5 w-4.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <line x1="12" y1="5" x2="12" y2="16" />
            <polyline points="7 12 12 17 17 12" />
          </svg>
        )}
      </span>
    </button>
  );
}

interface DocumentViewerModalProps {
  doc: DocumentOpenPayload | null;
  onClose: () => void;
}

export function DocumentViewerModal({ doc, onClose }: DocumentViewerModalProps) {
  if (!doc) return null;
  return <DocumentViewerDialog key={doc.url} doc={doc} onClose={onClose} />;
}

function DocumentViewerDialog({
  doc,
  onClose,
}: {
  doc: DocumentOpenPayload;
  onClose: () => void;
}) {
  const previewable = isBrowserPreviewableDocument(doc.ext);
  const isText = isTextPreviewableDocument(doc.ext);
  const isPdf = doc.ext.toLowerCase() === "pdf";

  const initialCached = sessionDocCache.get(doc.url) ?? null;
  const [loading, setLoading] = useState(() => previewable && !initialCached);
  const [error, setError] = useState<string | null>(null);
  const [blobUrl, setBlobUrl] = useState<string | null>(
    () => initialCached?.blobUrl ?? null
  );
  const [textContent, setTextContent] = useState<string | null>(null);
  const [actualSize, setActualSize] = useState<number | null>(
    () => initialCached?.size || doc.size || null
  );

  useEffect(() => {
    if (!previewable) return;
    let cancelled = false;

    const existing = sessionDocCache.get(doc.url);
    if (existing) {
      if (isText) {
        void existing.blob.text().then((txt) => {
          if (!cancelled) setTextContent(txt);
        });
      }
      return () => {
        cancelled = true;
      };
    }

    void fetchDocumentBlob(doc.url, doc.ext)
      .then(async (cached) => {
        if (cancelled) return;
        setBlobUrl(cached.blobUrl);
        setActualSize(cached.size || doc.size || null);
        if (isText) {
          const txt = await cached.blob.text();
          if (!cancelled) setTextContent(txt);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Could not open document preview."
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [doc.ext, doc.size, doc.url, isText, previewable]);

  const formattedSize = formatFileSize(actualSize);
  const inlineFallbackUrl = `${doc.url}${doc.url.includes("?") ? "&" : "?"}inline=1&name=${encodeURIComponent(doc.label)}`;

  async function handleSaveCopy() {
    if (blobUrl) {
      triggerBlobDownload(blobUrl, doc.label);
      return;
    }
    setLoading(true);
    try {
      const cached = await fetchDocumentBlob(doc.url, doc.ext);
      setBlobUrl(cached.blobUrl);
      setActualSize(cached.size || doc.size || null);
      triggerBlobDownload(cached.blobUrl, doc.label);
      markUrlPersistedDownloaded(doc.url);
    } catch {
      triggerDirectServerDownload(doc.url, doc.label);
    } finally {
      setLoading(false);
    }
  }

  function handleOpenInNewTab() {
    const targetUrl = blobUrl || inlineFallbackUrl;
    window.open(targetUrl, "_blank", "noopener,noreferrer");
  }

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-md sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`auth-fade-up flex w-full flex-col overflow-hidden rounded-3xl border border-[var(--chat-border)] bg-[var(--chat-modal-bg)] text-[var(--chat-text)] shadow-2xl ${
          previewable ? "h-[86dvh] max-w-4xl" : "max-w-md"
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[var(--chat-border)] px-4 py-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <DocumentTypeIcon ext={doc.ext} className="h-9 w-7" />
            <div className="min-w-0">
              <h2 className="truncate text-sm font-bold text-[var(--chat-text)] sm:text-base">
                {doc.label}
              </h2>
              <p className="truncate text-xs text-[var(--chat-text-muted)]">
                {describeFileType(doc.ext)}
                {formattedSize ? ` · ${formattedSize}` : ""}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {previewable && (
              <button
                type="button"
                onClick={handleOpenInNewTab}
                className="hidden rounded-full border border-[var(--chat-border)] bg-[var(--chat-surface)] px-3.5 py-1.5 text-xs font-semibold text-[var(--chat-text)] transition hover:bg-[var(--chat-surface-hover)] sm:inline-flex"
              >
                Open in New Tab
              </button>
            )}
            <button
              type="button"
              disabled={loading}
              onClick={() => void handleSaveCopy()}
              className="rounded-full bg-[var(--chat-accent)] px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-[var(--chat-accent-hover)] disabled:opacity-50"
            >
              Download
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close document viewer"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--chat-surface)] text-[var(--chat-text-muted)] hover:bg-[var(--chat-surface-hover)] hover:text-[var(--chat-text)]"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Body */}
        {previewable ? (
          <div className="relative flex min-h-0 flex-1 flex-col bg-black/20">
            {loading ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-3 text-sm text-[var(--chat-text-muted)]">
                <span className="h-7 w-7 animate-spin rounded-full border-2 border-[var(--chat-accent)] border-t-transparent" />
                <span>Opening document…</span>
              </div>
            ) : error ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
                <p className="text-sm font-semibold text-[var(--chat-text)]">
                  Preview unavailable in embedded view
                </p>
                <p className="max-w-sm text-xs text-[var(--chat-text-muted)]">
                  {error}
                </p>
                <div className="mt-1 flex gap-2">
                  <button
                    type="button"
                    onClick={handleOpenInNewTab}
                    className="rounded-full bg-[var(--chat-accent)] px-4 py-2 text-xs font-bold text-white hover:bg-[var(--chat-accent-hover)]"
                  >
                    Open in New Tab
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSaveCopy()}
                    className="rounded-full border border-[var(--chat-border)] bg-[var(--chat-surface)] px-4 py-2 text-xs font-semibold hover:bg-[var(--chat-surface-hover)]"
                  >
                    Download File
                  </button>
                </div>
              </div>
            ) : isPdf && (blobUrl || inlineFallbackUrl) ? (
              <iframe
                src={blobUrl || inlineFallbackUrl}
                title={doc.label}
                className="h-full w-full flex-1 border-0 bg-white"
              />
            ) : isText && textContent !== null ? (
              <div className="h-full flex-1 overflow-auto bg-[var(--chat-panel-bg)] p-4 sm:p-6">
                <pre className="whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-[var(--chat-text)] sm:text-[13px]">
                  {textContent}
                </pre>
              </div>
            ) : null}
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3 px-6 py-7 text-center">
            <DocumentTypeIcon ext={doc.ext} className="h-16 w-14" />
            <div className="space-y-1">
              <p className="max-w-xs break-all text-sm font-bold text-[var(--chat-text)]">
                {doc.label}
              </p>
              <p className="text-xs text-[var(--chat-text-muted)]">
                {describeFileType(doc.ext)}
                {formattedSize ? ` · ${formattedSize}` : ""}
              </p>
            </div>
            <p className="max-w-xs text-xs leading-relaxed text-[var(--chat-text-muted)]">
              This file type opens with your device&apos;s installed app after
              downloading.
            </p>
            <div className="mt-2 flex w-full flex-col gap-2 sm:flex-row sm:justify-center">
              <button
                type="button"
                disabled={loading}
                onClick={() => void handleSaveCopy()}
                className="rounded-full bg-[var(--chat-accent)] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-[var(--chat-accent-hover)] disabled:opacity-50"
              >
                {loading ? "Preparing..." : "Download File"}
              </button>
              <button
                type="button"
                onClick={handleOpenInNewTab}
                className="rounded-full border border-[var(--chat-border)] bg-[var(--chat-surface)] px-5 py-2.5 text-xs font-semibold text-[var(--chat-text)] transition hover:bg-[var(--chat-surface-hover)]"
              >
                Open in Browser
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
