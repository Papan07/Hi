"use client";

import { useEffect, useRef, useState } from "react";
import { PhoneCameraView } from "@/components/chat/phone-camera-view";

export type StatusAudience =
  | "My contacts"
  | "Close friends"
  | "Only share with...";

export interface PostedStatusItem {
  id: string;
  kind: "text" | "image" | "video";
  text?: string;
  caption?: string;
  mediaUrl?: string;
  bgStyle: string;
  fontClass?: string;
  audience: StatusAudience;
  createdAt: number;
  timeLabel: string;
}

export const TEXT_STATUS_BACKGROUNDS = [
  "#B96C50",
  "linear-gradient(150deg, #452F56 0%, #7C5387 55%, #C78C92 100%)",
  "linear-gradient(150deg, #36558F 0%, #5B7DB8 55%, #9DB7DF 100%)",
  "linear-gradient(150deg, #2B4C41 0%, #4E7B6D 55%, #A9C4B4 100%)",
  "linear-gradient(150deg, #7E3A54 0%, #A9576E 55%, #DF9B8C 100%)",
] as const;

const TEXT_STATUS_FONTS = [
  "font-extrabold tracking-tight",
  "font-serif font-bold italic",
  "font-mono font-bold tracking-wide",
  "font-semibold tracking-widest uppercase",
] as const;

const QUICK_STICKER_EMOJIS = ["✨", "❤️", "☀️", "🔥", "😊", "🎉"] as const;

const AUDIENCE_OPTIONS: StatusAudience[] = [
  "My contacts",
  "Close friends",
  "Only share with...",
];

const MOBILE_RECENT_CARDS = [
  {
    id: "card-1",
    bg: "linear-gradient(145deg, #CAD6EE 0%, #9EB6E0 100%)",
    duration: null,
  },
  {
    id: "card-2",
    bg: "linear-gradient(145deg, #E2BEAA 0%, #C68E75 100%)",
    duration: null,
  },
  {
    id: "card-3",
    bg: "linear-gradient(145deg, #DDE4CB 0%, #B0C3B4 100%)",
    duration: "0:12",
  },
  {
    id: "card-4",
    bg: "linear-gradient(145deg, #F5C3C6 0%, #EFA2AF 100%)",
    duration: null,
  },
  {
    id: "card-5",
    bg: "linear-gradient(145deg, #B5E4E0 0%, #95CDD6 100%)",
    duration: null,
  },
  {
    id: "card-6",
    bg: "linear-gradient(145deg, #C7B9F7 0%, #B09CF2 100%)",
    duration: null,
  },
  {
    id: "card-7",
    bg: "linear-gradient(145deg, #DEE5E7 0%, #ADC3DA 100%)",
    duration: null,
  },
  {
    id: "card-8",
    bg: "linear-gradient(145deg, #ECCB96 0%, #CE9A75 100%)",
    duration: "0:12",
  },
  {
    id: "card-9",
    bg: "linear-gradient(145deg, #CED9E4 0%, #ABC1C9 100%)",
    duration: null,
  },
  {
    id: "card-10",
    bg: "linear-gradient(145deg, #F0D2BA 0%, #D49E82 100%)",
    duration: null,
  },
  {
    id: "card-11",
    bg: "linear-gradient(145deg, #DCE6CE 0%, #AFC2DE 100%)",
    duration: null,
  },
  {
    id: "card-12",
    bg: "linear-gradient(145deg, #F5C9CB 0%, #EA9BA9 100%)",
    duration: null,
  },
] as const;

const DEFAULT_MEDIA_PREVIEW_BG =
  "linear-gradient(135deg, #B4BFD8 0%, #C6BFB9 48%, #D09A7F 100%)";

function createStatusId(): string {
  return `sts_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

function formatStatusTime(): string {
  return new Date().toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
}

async function uploadStatusMedia(file: File): Promise<{
  url: string;
  kind: "image" | "video";
}> {
  const isVideo = file.type.startsWith("video/");
  try {
    const formData = new FormData();
    formData.append("file", file);
    const res = await fetch("/api/chat/upload", {
      method: "POST",
      body: formData,
    });
    const data = (await res.json().catch(() => null)) as {
      url?: string;
      kind?: string;
    } | null;
    if (res.ok && data?.url) {
      return {
        url: data.url,
        kind: isVideo ? "video" : "image",
      };
    }
  } catch {
    // Fall back to local object URL if offline or upload bucket is unavailable.
  }
  return {
    url: URL.createObjectURL(file),
    kind: isVideo ? "video" : "image",
  };
}

/* ============================================================================
 * Desktop Add Status View (matches design/addsts.png)
 * ========================================================================== */

interface AddStatusDesktopProps {
  onCancel: () => void;
  onPublish: (item: PostedStatusItem) => Promise<void>;
}

export function AddStatusDesktop({
  onCancel,
  onPublish,
}: AddStatusDesktopProps) {
  const [mode, setMode] = useState<"media" | "text" | "camera">("media");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [caption, setCaption] = useState("");
  const [overlayText, setOverlayText] = useState("");
  const [showOverlayEditor, setShowOverlayEditor] = useState(false);
  const [stickerEmoji, setStickerEmoji] = useState<string | null>(null);
  const [showEmojiStrip, setShowEmojiStrip] = useState(false);
  const [cropCover, setCropCover] = useState(true);

  const [statusText, setStatusText] = useState("");
  const [textBgIndex, setTextBgIndex] = useState(0);
  const [textFontIndex, setTextFontIndex] = useState(0);

  const [audience, setAudience] = useState<StatusAudience>("My contacts");
  const [dragging, setDragging] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Inline camera state when user picks the "Camera" mode card
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    if (mode !== "camera" || previewUrl) {
      if (streamRef.current) {
        for (const t of streamRef.current.getTracks()) t.stop();
        streamRef.current = null;
      }
      return;
    }

    let cancelled = false;
    async function startCam() {
      setCameraReady(false);
      setCameraError(null);
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError("Camera is not available in this browser.");
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user" },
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
          setCameraError("Allow camera permission or choose a file instead.");
        }
      }
    }
    void startCam();

    return () => {
      cancelled = true;
      if (streamRef.current) {
        for (const t of streamRef.current.getTracks()) t.stop();
        streamRef.current = null;
      }
    };
  }, [mode, previewUrl]);

  function handlePickedFile(file: File | null | undefined) {
    if (!file) return;
    setErrorMsg(null);
    if (file.size > 16 * 1024 * 1024) {
      setErrorMsg("Please choose a file up to 16 MB.");
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  }

  function handleSnapCamera() {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `status-cam-${Date.now()}.jpg`, {
          type: "image/jpeg",
        });
        handlePickedFile(file);
      },
      "image/jpeg",
      0.92
    );
  }

  async function handlePost() {
    if (publishing) return;
    setErrorMsg(null);

    if (mode === "text") {
      const trimmed = statusText.trim();
      if (!trimmed) {
        setErrorMsg("Type a status message first.");
        return;
      }
      setPublishing(true);
      try {
        await onPublish({
          id: createStatusId(),
          kind: "text",
          text: trimmed,
          bgStyle:
            TEXT_STATUS_BACKGROUNDS[
              textBgIndex % TEXT_STATUS_BACKGROUNDS.length
            ],
          fontClass:
            TEXT_STATUS_FONTS[textFontIndex % TEXT_STATUS_FONTS.length],
          audience,
          createdAt: Date.now(),
          timeLabel: formatStatusTime(),
        });
      } finally {
        setPublishing(false);
      }
      return;
    }

    if (!selectedFile && !caption.trim() && !overlayText.trim()) {
      setErrorMsg("Choose a photo/video or add a caption to post.");
      return;
    }

    setPublishing(true);
    try {
      if (selectedFile) {
        const uploaded = await uploadStatusMedia(selectedFile);
        const combinedCaption = [overlayText.trim(), caption.trim()]
          .filter(Boolean)
          .join(" • ");
        await onPublish({
          id: createStatusId(),
          kind: uploaded.kind,
          mediaUrl: uploaded.url,
          caption: combinedCaption || undefined,
          text: combinedCaption || "Shared a status update",
          bgStyle: DEFAULT_MEDIA_PREVIEW_BG,
          audience,
          createdAt: Date.now(),
          timeLabel: formatStatusTime(),
        });
      } else {
        const combined = [stickerEmoji, overlayText.trim(), caption.trim()]
          .filter(Boolean)
          .join(" ");
        await onPublish({
          id: createStatusId(),
          kind: "text",
          text: combined,
          bgStyle: DEFAULT_MEDIA_PREVIEW_BG,
          audience,
          createdAt: Date.now(),
          timeLabel: formatStatusTime(),
        });
      }
    } finally {
      setPublishing(false);
    }
  }

  return (
    <section className="hidden h-full flex-1 flex-col justify-between overflow-y-auto rounded-[26px] bg-[var(--chat-panel-bg,#FFFFFF)] p-6 text-[var(--chat-text)] shadow-[0_14px_36px_rgba(35,34,52,0.08)] md:flex xl:p-7">
      <div>
        {/* Title & Subtitle */}
        <div>
          <h1 className="text-[22px] font-extrabold tracking-tight text-[var(--chat-text)]">
            Add status
          </h1>
          <p className="mt-0.5 text-xs text-[var(--chat-text-muted)]">
            Updates disappear after 24 hours.
          </p>
        </div>

        {/* 3 Mode Cards matching addsts.png */}
        <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-3">
          <button
            type="button"
            onClick={() => setMode("media")}
            className={`flex items-center gap-3 rounded-2xl bg-[#EAECC9] px-3.5 py-3 text-left text-[#232234] transition ${
              mode === "media"
                ? "ring-2 ring-[#36558F]/55 shadow-xs"
                : "opacity-90 hover:opacity-100"
            }`}
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/85 text-[#232234]">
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
                <rect x="3" y="3" width="18" height="18" rx="2" />
                <circle cx="8.5" cy="8.5" r="1.5" />
                <polyline points="21 15 16 10 5 21" />
              </svg>
            </span>
            <span className="min-w-0">
              <span className="block truncate text-xs font-bold">
                Photo or video
              </span>
              <span className="block truncate text-[11px] text-[#4C525C]">
                Upload from your computer
              </span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMode("text")}
            className={`flex items-center gap-3 rounded-2xl bg-[#F2D5C9] px-3.5 py-3 text-left text-[#232234] transition ${
              mode === "text"
                ? "ring-2 ring-[#36558F]/55 shadow-xs"
                : "opacity-90 hover:opacity-100"
            }`}
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/85 text-[#232234]">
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
                <path d="M12 20h9" />
                <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z" />
              </svg>
            </span>
            <span className="min-w-0">
              <span className="block truncate text-xs font-bold">Text</span>
              <span className="block truncate text-[11px] text-[#5B4F4B]">
                Write a colorful update
              </span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMode("camera")}
            className={`flex items-center gap-3 rounded-2xl bg-[#D8E2F3] px-3.5 py-3 text-left text-[#232234] transition ${
              mode === "camera"
                ? "ring-2 ring-[#36558F]/55 shadow-xs"
                : "opacity-90 hover:opacity-100"
            }`}
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/85 text-[#232234]">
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
                <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                <circle cx="12" cy="13" r="4" />
              </svg>
            </span>
            <span className="min-w-0">
              <span className="block truncate text-xs font-bold">Camera</span>
              <span className="block truncate text-[11px] text-[#4C5566]">
                Take a photo now
              </span>
            </span>
          </button>
        </div>

        {/* Main Content Grid */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,video/*"
          className="hidden"
          onChange={(e) => {
            handlePickedFile(e.target.files?.[0]);
            e.target.value = "";
          }}
        />

        {mode === "text" ? (
          <div className="mt-5">
            <div
              style={{
                background:
                  TEXT_STATUS_BACKGROUNDS[
                    textBgIndex % TEXT_STATUS_BACKGROUNDS.length
                  ],
              }}
              className="relative flex h-[310px] flex-col items-center justify-center overflow-hidden rounded-[24px] p-6 text-white shadow-sm xl:h-[340px]"
            >
              <div className="absolute top-3.5 right-3.5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowEmojiStrip((prev) => !prev)}
                  title="Add emoji"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-black/25 text-white transition hover:bg-black/40"
                >
                  ☺
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setTextFontIndex(
                      (prev) => (prev + 1) % TEXT_STATUS_FONTS.length
                    )
                  }
                  title="Change font"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-black/25 text-sm font-bold text-white transition hover:bg-black/40"
                >
                  A
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setTextBgIndex(
                      (prev) => (prev + 1) % TEXT_STATUS_BACKGROUNDS.length
                    )
                  }
                  title="Change background color"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-black/25 text-white transition hover:bg-black/40"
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
                    <circle cx="13.5" cy="6.5" r=".5" fill="currentColor" />
                    <circle cx="17.5" cy="10.5" r=".5" fill="currentColor" />
                    <circle cx="8.5" cy="7.5" r=".5" fill="currentColor" />
                    <circle cx="6.5" cy="12.5" r=".5" fill="currentColor" />
                    <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z" />
                  </svg>
                </button>
              </div>

              {showEmojiStrip && (
                <div className="mb-3 flex items-center gap-2 rounded-full bg-black/30 px-3 py-1.5 backdrop-blur-sm">
                  {QUICK_STICKER_EMOJIS.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => setStatusText((prev) => `${prev}${em}`)}
                      className="text-lg transition hover:scale-125"
                    >
                      {em}
                    </button>
                  ))}
                </div>
              )}

              <textarea
                value={statusText}
                onChange={(e) => setStatusText(e.target.value)}
                placeholder="Type a status"
                rows={3}
                maxLength={240}
                className={`w-full max-w-lg resize-none bg-transparent text-center text-2xl text-white outline-none placeholder:text-white/75 sm:text-3xl ${
                  TEXT_STATUS_FONTS[textFontIndex % TEXT_STATUS_FONTS.length]
                }`}
              />
            </div>
          </div>
        ) : (
          <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Left Box: Dropzone OR Live Camera */}
            {mode === "camera" ? (
              <div className="flex h-[320px] flex-col items-center justify-center overflow-hidden rounded-[24px] border-2 border-dashed border-[#B5BEC9] bg-[#F4F6F6] p-4 text-center xl:h-[340px]">
                {cameraError ? (
                  <div className="space-y-3 px-4">
                    <p className="text-xs font-medium text-[#5E6570]">
                      {cameraError}
                    </p>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="rounded-full bg-[#36558F] px-5 py-2 text-xs font-semibold text-white transition hover:bg-[#2B4677]"
                    >
                      Choose file
                    </button>
                  </div>
                ) : (
                  <div className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden rounded-2xl bg-black">
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      className="h-full w-full object-cover"
                    />
                    <div className="absolute bottom-3 flex items-center gap-2">
                      {previewUrl ? (
                        <button
                          type="button"
                          onClick={() => {
                            if (previewUrl) URL.revokeObjectURL(previewUrl);
                            setPreviewUrl(null);
                            setSelectedFile(null);
                          }}
                          className="rounded-full bg-white/90 px-4 py-1.5 text-xs font-semibold text-[#232234] shadow-sm"
                        >
                          Retake
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={!cameraReady}
                          onClick={handleSnapCamera}
                          className="rounded-full bg-[#36558F] px-5 py-2 text-xs font-semibold text-white shadow-md transition hover:bg-[#2B4677] disabled:opacity-50"
                        >
                          Take photo
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  handlePickedFile(e.dataTransfer.files?.[0]);
                }}
                className={`flex h-[320px] flex-col items-center justify-center rounded-[24px] border-2 border-dashed p-6 text-center transition xl:h-[340px] ${
                  dragging
                    ? "border-[#36558F] bg-[#EEF2FA]"
                    : "border-[#B5BEC9] bg-[#F4F6F6]"
                }`}
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="h-8 w-8 text-[#36558F]"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="17 8 12 3 7 8" />
                  <line x1="12" y1="3" x2="12" y2="15" />
                </svg>
                <p className="mt-3 text-sm font-bold text-[#232234]">
                  Drag a photo or video here
                </p>
                <p className="mt-1 text-xs text-[#6E7382]">
                  or choose a file from your computer
                </p>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-4 rounded-full bg-[#36558F] px-6 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#2B4677]"
                >
                  Choose file
                </button>
                <p className="mt-3 text-[11px] text-[#7D828C]">
                  JPG, PNG, MP4 up to 16 MB
                </p>
              </div>
            )}

            {/* Right Box: Preview Card + Caption Input */}
            <div className="flex flex-col">
              <div
                style={{ background: DEFAULT_MEDIA_PREVIEW_BG }}
                className="relative flex h-[235px] items-center justify-center overflow-hidden rounded-[22px] xl:h-[255px]"
              >
                {previewUrl && selectedFile ? (
                  selectedFile.type.startsWith("video/") ? (
                    <video
                      src={previewUrl}
                      controls
                      className={`h-full w-full ${
                        cropCover ? "object-cover" : "object-contain bg-black"
                      }`}
                    />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={previewUrl}
                      alt="Status preview"
                      className={`h-full w-full ${
                        cropCover ? "object-cover" : "object-contain bg-black/80"
                      }`}
                    />
                  )
                ) : (
                  <p className="text-xs font-bold text-[#232234]">
                    Preview of your photo
                  </p>
                )}

                {/* Top-right 3 editing pills matching addsts.png */}
                <div className="absolute top-3 right-3 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCropCover((prev) => !prev)}
                    title="Toggle crop / fit"
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-black/25 text-white backdrop-blur-xs transition hover:bg-black/40"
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
                      <path d="M6 2v14a2 2 0 0 0 2 2h14" />
                      <path d="M18 22V8a2 2 0 0 0-2-2H2" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowOverlayEditor((prev) => !prev)}
                    title="Add text overlay"
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-black/25 text-xs font-bold text-white backdrop-blur-xs transition hover:bg-black/40"
                  >
                    T
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowEmojiStrip((prev) => !prev)}
                    title="Add emoji"
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-black/25 text-sm text-white backdrop-blur-xs transition hover:bg-black/40"
                  >
                    ☺
                  </button>
                </div>

                {stickerEmoji && (
                  <span className="pointer-events-none absolute top-4 left-4 text-3xl drop-shadow">
                    {stickerEmoji}
                  </span>
                )}

                {overlayText.trim() && (
                  <div className="pointer-events-none absolute inset-x-4 bottom-3 text-center">
                    <span className="inline-block rounded-xl bg-black/45 px-3 py-1 text-sm font-bold text-white backdrop-blur-xs">
                      {overlayText}
                    </span>
                  </div>
                )}

                {showEmojiStrip && (
                  <div className="absolute bottom-3 left-3 flex items-center gap-1.5 rounded-full bg-black/50 px-2.5 py-1 backdrop-blur-sm">
                    {QUICK_STICKER_EMOJIS.map((em) => (
                      <button
                        key={em}
                        type="button"
                        onClick={() => {
                          setStickerEmoji(em);
                          setShowEmojiStrip(false);
                        }}
                        className="text-base transition hover:scale-125"
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                )}

                {showOverlayEditor && (
                  <div className="absolute inset-x-3 top-12 rounded-xl bg-black/60 p-2 backdrop-blur-sm">
                    <input
                      type="text"
                      value={overlayText}
                      onChange={(e) => setOverlayText(e.target.value)}
                      placeholder="Type photo text..."
                      className="w-full bg-transparent px-2 text-center text-xs font-semibold text-white outline-none placeholder:text-white/70"
                    />
                  </div>
                )}
              </div>

              <label className="mt-3 block text-xs font-bold text-[var(--chat-text)]">
                Caption
              </label>
              <input
                type="text"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Add a caption..."
                className="mt-1.5 w-full rounded-xl border border-[var(--chat-border)] bg-[var(--chat-panel-bg,#FFFFFF)] px-4 py-2.5 text-sm text-[var(--chat-text)] outline-none transition placeholder:text-[var(--chat-text-faint)] focus:border-[#36558F]"
              />
            </div>
          </div>
        )}

        {errorMsg && (
          <p className="mt-3 text-xs font-medium text-[#C8434E]">{errorMsg}</p>
        )}
      </div>

      {/* Footer Row matching addsts.png */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 pt-2">
        <div className="flex items-center gap-3">
          <span className="text-xs font-bold text-[var(--chat-text)]">
            Who can see this
          </span>
          <select
            value={audience}
            onChange={(e) => setAudience(e.target.value as StatusAudience)}
            className="rounded-xl border border-[var(--chat-border)] bg-[var(--chat-panel-bg,#FFFFFF)] px-3.5 py-2 text-xs font-semibold text-[var(--chat-text)] outline-none focus:border-[#36558F]"
          >
            {AUDIENCE_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-full bg-[#E5EAE8] px-5 py-2 text-xs font-semibold text-[#232234] transition hover:bg-[#D7DFDC]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={publishing}
            onClick={() => void handlePost()}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#36558F] px-5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#2B4677] disabled:opacity-60"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="h-3.5 w-3.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <line x1="22" y1="2" x2="11" y2="13" />
              <polygon points="22 2 15 22 11 13 2 9 22 2" />
            </svg>
            <span>{publishing ? "Posting..." : "Post status"}</span>
          </button>
        </div>
      </div>
    </section>
  );
}

/* ============================================================================
 * Mobile Add Status Flow (matches design/sts2.png, sts3.png, sts4.png)
 * ========================================================================== */

interface AddStatusMobileFlowProps {
  initialStep: "gallery" | "text" | "camera";
  onClose: () => void;
  onPublish: (item: PostedStatusItem) => Promise<void>;
}

export function AddStatusMobileFlow({
  initialStep,
  onClose,
  onPublish,
}: AddStatusMobileFlowProps) {
  const [step, setStep] = useState<
    "gallery" | "camera" | "mediaEditor" | "text"
  >(
    initialStep === "text"
      ? "text"
      : initialStep === "camera"
        ? "camera"
        : "gallery"
  );

  // Gallery / media state (sts2 + sts3)
  const [selectedCardId, setSelectedCardId] = useState<string>("card-1");
  const [pickedFile, setPickedFile] = useState<File | null>(null);
  const [pickedUrl, setPickedUrl] = useState<string | null>(null);
  const [caption, setCaption] = useState("");
  const [overlayText, setOverlayText] = useState("");
  const [showOverlayInput, setShowOverlayInput] = useState(false);
  const [stickerEmoji, setStickerEmoji] = useState<string | null>(null);
  const [showMediaEmojiStrip, setShowMediaEmojiStrip] = useState(false);
  const [cropCover, setCropCover] = useState(true);

  // Text status state (sts4)
  const [statusText, setStatusText] = useState("");
  const [textBgIndex, setTextBgIndex] = useState(0);
  const [textFontIndex, setTextFontIndex] = useState(0);
  const [showTextEmojiStrip, setShowTextEmojiStrip] = useState(false);

  const [audienceIndex, setAudienceIndex] = useState(0);
  const [publishing, setPublishing] = useState(false);

  const galleryInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (pickedUrl) URL.revokeObjectURL(pickedUrl);
    };
  }, [pickedUrl]);

  const audience = AUDIENCE_OPTIONS[audienceIndex % AUDIENCE_OPTIONS.length];
  const activeCard =
    MOBILE_RECENT_CARDS.find((c) => c.id === selectedCardId) ??
    MOBILE_RECENT_CARDS[0];

  function handleSelectDeviceFile(file: File | null | undefined, goNext = false) {
    if (!file) return;
    if (pickedUrl) URL.revokeObjectURL(pickedUrl);
    setPickedFile(file);
    setPickedUrl(URL.createObjectURL(file));
    setSelectedCardId("device");
    if (goNext) setStep("mediaEditor");
  }

  async function handlePublishMedia() {
    if (publishing) return;
    setPublishing(true);
    try {
      const combinedCaption = [stickerEmoji, overlayText.trim(), caption.trim()]
        .filter(Boolean)
        .join(" ");

      if (pickedFile) {
        const uploaded = await uploadStatusMedia(pickedFile);
        await onPublish({
          id: createStatusId(),
          kind: uploaded.kind,
          mediaUrl: uploaded.url,
          caption: combinedCaption || undefined,
          text: combinedCaption || "Shared a status update",
          bgStyle: DEFAULT_MEDIA_PREVIEW_BG,
          audience,
          createdAt: Date.now(),
          timeLabel: formatStatusTime(),
        });
      } else {
        await onPublish({
          id: createStatusId(),
          kind: "text",
          text: combinedCaption || "Shared a status update ✨",
          bgStyle: activeCard.bg,
          audience,
          createdAt: Date.now(),
          timeLabel: formatStatusTime(),
        });
      }
    } finally {
      setPublishing(false);
    }
  }

  async function handlePublishText() {
    const trimmed = statusText.trim();
    if (!trimmed || publishing) return;
    setPublishing(true);
    try {
      await onPublish({
        id: createStatusId(),
        kind: "text",
        text: trimmed,
        bgStyle:
          TEXT_STATUS_BACKGROUNDS[textBgIndex % TEXT_STATUS_BACKGROUNDS.length],
        fontClass:
          TEXT_STATUS_FONTS[textFontIndex % TEXT_STATUS_FONTS.length],
        audience,
        createdAt: Date.now(),
        timeLabel: formatStatusTime(),
      });
    } finally {
      setPublishing(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col md:hidden">
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*,video/*"
        className="hidden"
        onChange={(e) => {
          handleSelectDeviceFile(e.target.files?.[0], true);
          e.target.value = "";
        }}
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          handleSelectDeviceFile(e.target.files?.[0], true);
          e.target.value = "";
        }}
      />

      {/* Fullscreen Phone Camera Interface */}
      {step === "camera" && (
        <PhoneCameraView
          facingMode="environment"
          ariaLabel="Status camera"
          onClose={() =>
            initialStep === "camera" ? onClose() : setStep("gallery")
          }
          onCapture={(file) => handleSelectDeviceFile(file, true)}
          onFallbackUpload={() => cameraInputRef.current?.click()}
          fallbackLabel="Choose Photo"
        />
      )}

      {/* Screen: sts2.png (Recents Gallery Grid) */}
      {step === "gallery" && (
        <div className="flex h-full flex-col bg-[#FFFFFF] text-[#232234]">
          <header className="flex items-center justify-between px-4 py-3">
            <div className="flex items-center gap-3.5">
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Add status"
                className="flex h-9 w-9 items-center justify-center rounded-full text-xl text-[#232234] transition hover:bg-[#EFF2F1]"
              >
                ✕
              </button>
              <div>
                <h2 className="text-lg font-extrabold leading-tight tracking-tight">
                  Add status
                </h2>
                <p className="text-xs text-[#6E7382]">Recents</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => galleryInputRef.current?.click()}
              className="rounded-full bg-[#EFF2F1] px-3.5 py-1.5 text-xs font-semibold text-[#232234]"
            >
              Browse
            </button>
          </header>

          <div className="grid flex-1 grid-cols-3 auto-rows-[122px] gap-1 overflow-y-auto px-1 pb-2">
            {/* Camera tile */}
            <button
              type="button"
              onClick={() => setStep("camera")}
              className="flex flex-col items-center justify-center gap-1.5 bg-[#EAECC9] text-[#232234]"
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
                <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                <circle cx="12" cy="13" r="4" />
              </svg>
              <span className="text-xs font-bold">Camera</span>
            </button>

            {/* Text tile */}
            <button
              type="button"
              onClick={() => setStep("text")}
              className="flex flex-col items-center justify-center gap-1.5 bg-[#F2D5C9] text-[#232234]"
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
                <path d="M12 20h9" />
                <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z" />
              </svg>
              <span className="text-xs font-bold">Text</span>
            </button>

            {/* Uploaded photo tile if selected from device */}
            {pickedUrl && (
              <button
                type="button"
                onClick={() => setSelectedCardId("device")}
                className={`relative overflow-hidden bg-black ${
                  selectedCardId === "device" ? "ring-2 ring-inset ring-[#36558F]" : ""
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={pickedUrl}
                  alt="Selected status media"
                  className="h-full w-full object-cover"
                />
                {selectedCardId === "device" && (
                  <span className="absolute top-2 right-2 flex h-5 w-5 items-center justify-center rounded-full bg-[#36558F] text-[11px] font-bold text-white">
                    1
                  </span>
                )}
              </button>
            )}

            {/* Visual cards matching sts2.png */}
            {MOBILE_RECENT_CARDS.map((card) => {
              const isSelected = selectedCardId === card.id;
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => {
                    setSelectedCardId(card.id);
                    setPickedFile(null);
                  }}
                  style={{ background: card.bg }}
                  className={`relative overflow-hidden ${
                    isSelected ? "ring-2 ring-inset ring-[#36558F]" : ""
                  }`}
                >
                  {isSelected && (
                    <span className="absolute top-2 right-2 flex h-5 w-5 items-center justify-center rounded-full bg-[#36558F] text-[11px] font-bold text-white">
                      1
                    </span>
                  )}
                  {card.duration && (
                    <span className="absolute bottom-1.5 left-2 text-[11px] font-bold text-white drop-shadow">
                      ▷ {card.duration}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <footer className="flex items-center justify-between border-t border-[#E5EAE8] bg-white px-4 py-3">
            <span className="text-xs font-medium text-[#6E7382]">
              1 selected
            </span>
            <button
              type="button"
              onClick={() => setStep("mediaEditor")}
              className="inline-flex items-center gap-2 rounded-full bg-[#36558F] px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition active:scale-95"
            >
              <span>Next</span>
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
                <line x1="22" y1="2" x2="11" y2="13" />
                <polygon points="22 2 15 22 11 13 2 9 22 2" />
              </svg>
            </button>
          </footer>
        </div>
      )}

      {/* Screen: sts3.png (Mobile Media / Photo Editor) */}
      {step === "mediaEditor" && (
        <div
          style={{
            background: pickedUrl ? "#18181F" : DEFAULT_MEDIA_PREVIEW_BG,
          }}
          className="relative flex h-full flex-col justify-between overflow-hidden"
        >
          {pickedUrl && pickedFile && (
            pickedFile.type.startsWith("video/") ? (
              <video
                src={pickedUrl}
                autoPlay
                loop
                muted
                playsInline
                className={`absolute inset-0 h-full w-full ${
                  cropCover ? "object-cover" : "object-contain"
                }`}
              />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={pickedUrl}
                alt="Your status"
                className={`absolute inset-0 h-full w-full ${
                  cropCover ? "object-cover" : "object-contain"
                }`}
              />
            )
          )}

          {/* Top Bar */}
          <div className="relative z-10 flex items-center justify-between px-4 pt-4">
            <button
              type="button"
              onClick={() => setStep("gallery")}
              aria-label="Back to gallery"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-black/35 text-lg text-white backdrop-blur-sm"
            >
              ✕
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCropCover((prev) => !prev)}
                aria-label="Toggle crop"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-white/25 text-white backdrop-blur-sm"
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
                  <path d="M6 2v14a2 2 0 0 0 2 2h14" />
                  <path d="M18 22V8a2 2 0 0 0-2-2H2" />
                </svg>
              </button>
              <button
                type="button"
                onClick={() => setShowMediaEmojiStrip((prev) => !prev)}
                aria-label="Add emoji"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-white/25 text-base text-white backdrop-blur-sm"
              >
                ☺
              </button>
              <button
                type="button"
                onClick={() => setShowOverlayInput((prev) => !prev)}
                aria-label="Add text"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-white/25 text-sm font-bold text-white backdrop-blur-sm"
              >
                T
              </button>
              <button
                type="button"
                onClick={() => galleryInputRef.current?.click()}
                aria-label="Change media"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-white/25 text-white backdrop-blur-sm"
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
                  <path d="M3 17c3-3 6 3 9 0s6-3 9 0" />
                </svg>
              </button>
            </div>
          </div>

          {/* Center Preview Text */}
          <div className="relative z-10 flex flex-col items-center justify-center px-6 text-center">
            {stickerEmoji && <span className="mb-2 text-4xl">{stickerEmoji}</span>}
            {!pickedUrl && !overlayText.trim() && (
              <p className="text-sm font-extrabold text-[#232234]">Your photo</p>
            )}
            {overlayText.trim() && (
              <p className="rounded-2xl bg-black/45 px-4 py-2 text-lg font-bold text-white backdrop-blur-xs">
                {overlayText}
              </p>
            )}
            {showOverlayInput && (
              <input
                type="text"
                value={overlayText}
                onChange={(e) => setOverlayText(e.target.value)}
                placeholder="Type text on photo..."
                className="mt-3 w-full max-w-xs rounded-full bg-black/50 px-4 py-2 text-center text-sm text-white outline-none placeholder:text-white/75"
              />
            )}
            {showMediaEmojiStrip && (
              <div className="mt-3 flex items-center gap-2.5 rounded-full bg-black/50 px-3.5 py-1.5 backdrop-blur-sm">
                {QUICK_STICKER_EMOJIS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => {
                      setStickerEmoji(em);
                      setShowMediaEmojiStrip(false);
                    }}
                    className="text-xl"
                  >
                    {em}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Bottom Caption + Audience + Send */}
          <div className="relative z-10 space-y-3 bg-gradient-to-t from-black/50 via-black/20 to-transparent px-4 pt-6 pb-5">
            <input
              type="text"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Add a caption..."
              className="w-full rounded-full bg-white px-5 py-3 text-sm text-[#232234] shadow-md outline-none placeholder:text-[#7D828C]"
            />

            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() =>
                  setAudienceIndex((prev) => (prev + 1) % AUDIENCE_OPTIONS.length)
                }
                className="inline-flex items-center gap-2 rounded-full bg-black/35 px-4 py-2 text-xs font-semibold text-white backdrop-blur-sm"
              >
                <span>🔒</span>
                <span>Status ({audience})</span>
              </button>

              <button
                type="button"
                disabled={publishing}
                onClick={() => void handlePublishMedia()}
                aria-label="Post status"
                className="flex h-12 w-12 items-center justify-center rounded-full bg-[#36558F] text-white shadow-lg transition active:scale-95 disabled:opacity-55"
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
                  <line x1="22" y1="2" x2="11" y2="13" />
                  <polygon points="22 2 15 22 11 13 2 9 22 2" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Screen: sts4.png (Mobile Text Status Composer) */}
      {step === "text" && (
        <div
          style={{
            background:
              TEXT_STATUS_BACKGROUNDS[
                textBgIndex % TEXT_STATUS_BACKGROUNDS.length
              ],
          }}
          className="flex h-full flex-col justify-between px-4 pt-4 pb-5 text-white"
        >
          {/* Top Bar */}
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={onClose}
              aria-label="Close text status"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-black/20 text-lg text-white"
            >
              ✕
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowTextEmojiStrip((prev) => !prev)}
                aria-label="Add emoji"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-black/20 text-base text-white"
              >
                ☺
              </button>
              <button
                type="button"
                onClick={() =>
                  setTextFontIndex(
                    (prev) => (prev + 1) % TEXT_STATUS_FONTS.length
                  )
                }
                aria-label="Change font"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-black/20 text-sm font-bold text-white"
              >
                A
              </button>
              <button
                type="button"
                onClick={() =>
                  setTextBgIndex(
                    (prev) => (prev + 1) % TEXT_STATUS_BACKGROUNDS.length
                  )
                }
                aria-label="Change color"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-black/20 text-white"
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
                  <circle cx="13.5" cy="6.5" r=".5" fill="currentColor" />
                  <circle cx="17.5" cy="10.5" r=".5" fill="currentColor" />
                  <circle cx="8.5" cy="7.5" r=".5" fill="currentColor" />
                  <circle cx="6.5" cy="12.5" r=".5" fill="currentColor" />
                  <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z" />
                </svg>
              </button>
            </div>
          </div>

          {/* Center Textarea */}
          <div className="my-auto flex flex-col items-center px-3">
            {showTextEmojiStrip && (
              <div className="mb-4 flex items-center gap-2.5 rounded-full bg-black/25 px-3.5 py-1.5 backdrop-blur-sm">
                {QUICK_STICKER_EMOJIS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setStatusText((prev) => `${prev}${em}`)}
                    className="text-xl"
                  >
                    {em}
                  </button>
                ))}
              </div>
            )}
            <textarea
              autoFocus
              value={statusText}
              onChange={(e) => setStatusText(e.target.value)}
              placeholder="Type a status"
              rows={4}
              maxLength={240}
              className={`w-full resize-none bg-transparent text-center text-3xl text-white outline-none placeholder:text-white ${
                TEXT_STATUS_FONTS[textFontIndex % TEXT_STATUS_FONTS.length]
              }`}
            />
          </div>

          {/* Bottom Audience + White Send Button */}
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() =>
                setAudienceIndex((prev) => (prev + 1) % AUDIENCE_OPTIONS.length)
              }
              className="inline-flex items-center gap-2 rounded-full bg-black/25 px-4 py-2 text-xs font-semibold text-white"
            >
              <span>🔒</span>
              <span>{audience}</span>
            </button>

            <button
              type="button"
              disabled={!statusText.trim() || publishing}
              onClick={() => void handlePublishText()}
              aria-label="Send text status"
              className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-[#232234] shadow-lg transition active:scale-95 disabled:opacity-50"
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
                <line x1="22" y1="2" x2="11" y2="13" />
                <polygon points="22 2 15 22 11 13 2 9 22 2" />
              </svg>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
