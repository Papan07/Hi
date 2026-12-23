"use client";

import { useEffect, useRef, useState } from "react";
import { PhoneCameraView } from "@/components/chat/phone-camera-view";

interface ProfilePhotoModalProps {
  open: boolean;
  userName: string;
  initials: string;
  currentAvatarUrl: string | null;
  onClose: () => void;
  onAvatarChanged: (nextUrl: string | null) => void;
}

type ModalStep = "menu" | "view" | "camera" | "edit";

const EXPORT_SIZE = 512;

export function ProfilePhotoModal({
  open,
  userName,
  initials,
  currentAvatarUrl,
  onClose,
  onAvatarChanged,
}: ProfilePhotoModalProps) {
  const [step, setStep] = useState<ModalStep>("menu");
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [sourceIsObjectUrl, setSourceIsObjectUrl] = useState(false);
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number }>({
    w: 1,
    h: 1,
  });
  const [stageSize, setStageSize] = useState(310);

  // Transform controls for cropper
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(
    new Map()
  );
  const dragOriginRef = useRef<{
    pointerX: number;
    pointerY: number;
    originX: number;
    originY: number;
  } | null>(null);
  const pinchOriginRef = useRef<{
    dist: number;
    zoom: number;
  } | null>(null);

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const editorImgRef = useRef<HTMLImageElement>(null);
  const cropBoxRef = useRef<HTMLDivElement>(null);

  function releaseSourceObjectUrl() {
    if (sourceIsObjectUrl && sourceUrl) {
      URL.revokeObjectURL(sourceUrl);
    }
  }

  function resetEditorTransforms() {
    setZoom(1);
    setRotation(0);
    setOffset({ x: 0, y: 0 });
  }

  function handleClose() {
    releaseSourceObjectUrl();
    setSourceUrl(null);
    setSourceIsObjectUrl(false);
    setStep("menu");
    setErrorMsg(null);
    onClose();
  }

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        handleClose();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, sourceIsObjectUrl, sourceUrl]);

  useEffect(() => {
    if (!open || step !== "edit") return;
    const measure = () => {
      const box = cropBoxRef.current;
      if (box && box.clientWidth > 0) {
        setStageSize(box.clientWidth);
      }
    };
    const raf = requestAnimationFrame(measure);
    window.addEventListener("resize", measure);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", measure);
    };
  }, [open, step]);

  if (!open) return null;

  function openEditorWithUrl(url: string, isObject: boolean) {
    releaseSourceObjectUrl();
    setSourceUrl(url);
    setSourceIsObjectUrl(isObject);
    setErrorMsg(null);
    resetEditorTransforms();
    setStep("edit");
  }

  function handleFileSelected(file: File | null | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setErrorMsg("Please choose an image file (JPG, PNG, or WEBP).");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setErrorMsg("Please choose an image smaller than 8 MB.");
      return;
    }
    const objUrl = URL.createObjectURL(file);
    openEditorWithUrl(objUrl, true);
  }

  async function handleSaveEditedPhoto() {
    const img = editorImgRef.current;
    if (!img || saving) return;

    setSaving(true);
    setErrorMsg(null);

    try {
      const canvas = document.createElement("canvas");
      canvas.width = EXPORT_SIZE;
      canvas.height = EXPORT_SIZE;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas unavailable.");

      const natW = img.naturalWidth || naturalSize.w || 1;
      const natH = img.naturalHeight || naturalSize.h || 1;
      const currentBoxSize = cropBoxRef.current?.clientWidth || stageSize || 300;

      const rotatedQuarter = ((rotation % 180) + 180) % 180 !== 0;
      const effectiveW = rotatedQuarter ? natH : natW;
      const effectiveH = rotatedQuarter ? natW : natH;
      const baseScale = Math.max(
        currentBoxSize / effectiveW,
        currentBoxSize / effectiveH
      );
      const exportFactor = EXPORT_SIZE / currentBoxSize;
      const totalScale = baseScale * zoom * exportFactor;

      ctx.fillStyle = "#18181F";
      ctx.fillRect(0, 0, EXPORT_SIZE, EXPORT_SIZE);

      ctx.save();
      ctx.translate(
        EXPORT_SIZE / 2 + offset.x * exportFactor,
        EXPORT_SIZE / 2 + offset.y * exportFactor
      );
      ctx.rotate((rotation * Math.PI) / 180);
      ctx.scale(totalScale, totalScale);
      ctx.drawImage(img, -natW / 2, -natH / 2, natW, natH);
      ctx.restore();

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", 0.92)
      );
      if (!blob) throw new Error("Could not encode photo.");

      const formData = new FormData();
      formData.append(
        "file",
        new File([blob], "profile-photo.jpg", { type: "image/jpeg" })
      );

      const response = await fetch("/api/auth/avatar", {
        method: "POST",
        body: formData,
      });
      const data = (await response.json().catch(() => null)) as {
        avatarUrl?: string;
        error?: string;
      } | null;

      if (!response.ok || !data?.avatarUrl) {
        throw new Error(data?.error || "Could not upload profile photo.");
      }

      onAvatarChanged(data.avatarUrl);
      handleClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to save profile photo."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleRemovePhoto() {
    if (saving) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const response = await fetch("/api/auth/avatar", { method: "DELETE" });
      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(data?.error || "Could not remove profile photo.");
      }
      onAvatarChanged(null);
      handleClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to remove profile photo."
      );
    } finally {
      setSaving(false);
    }
  }

  const rotatedQuarter = ((rotation % 180) + 180) % 180 !== 0;
  const effW = rotatedQuarter ? naturalSize.h : naturalSize.w;
  const effH = rotatedQuarter ? naturalSize.w : naturalSize.h;
  const previewBaseScale = Math.max(
    stageSize / Math.max(1, effW),
    stageSize / Math.max(1, effH)
  );

  function getPointerDistance(
    a: { x: number; y: number },
    b: { x: number; y: number }
  ) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          handleFileSelected(e.target.files?.[0]);
          e.target.value = "";
        }}
      />

      {/* Fullscreen Phone-Style Camera Interface */}
      {step === "camera" ? (
        <PhoneCameraView
          facingMode="user"
          ariaLabel="Take profile photo"
          onClose={() => setStep("menu")}
          onCapture={(file) => handleFileSelected(file)}
          onFallbackUpload={() => fileInputRef.current?.click()}
          fallbackLabel="Upload from device"
        />
      ) : step === "edit" && sourceUrl ? (
        /* Fullscreen WhatsApp-style Crop Screen matching reference & website theme */
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Crop profile photo"
          onWheel={(e) => {
            if (Math.abs(e.deltaY) < 1) return;
            const delta = e.deltaY < 0 ? 0.1 : -0.1;
            setZoom((z) =>
              Math.min(3.5, Math.max(1, Number((z + delta).toFixed(2))))
            );
          }}
          className="fixed inset-0 z-[65] flex flex-col bg-[var(--chat-bg)] text-[var(--chat-text)] select-none"
        >
          {/* Dimmed Fullscreen Interactive Crop Canvas */}
          <div
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              activePointersRef.current.set(e.pointerId, {
                x: e.clientX,
                y: e.clientY,
              });
              if (activePointersRef.current.size === 1) {
                dragOriginRef.current = {
                  pointerX: e.clientX,
                  pointerY: e.clientY,
                  originX: offset.x,
                  originY: offset.y,
                };
                pinchOriginRef.current = null;
              } else if (activePointersRef.current.size === 2) {
                const pts = Array.from(activePointersRef.current.values());
                pinchOriginRef.current = {
                  dist: getPointerDistance(pts[0], pts[1]),
                  zoom,
                };
                dragOriginRef.current = null;
              }
            }}
            onPointerMove={(e) => {
              if (!activePointersRef.current.has(e.pointerId)) return;
              activePointersRef.current.set(e.pointerId, {
                x: e.clientX,
                y: e.clientY,
              });

              if (
                activePointersRef.current.size === 2 &&
                pinchOriginRef.current
              ) {
                const pts = Array.from(activePointersRef.current.values());
                const nextDist = getPointerDistance(pts[0], pts[1]);
                if (pinchOriginRef.current.dist > 10) {
                  const ratio = nextDist / pinchOriginRef.current.dist;
                  setZoom(
                    Math.min(
                      3.5,
                      Math.max(
                        1,
                        Number((pinchOriginRef.current.zoom * ratio).toFixed(2))
                      )
                    )
                  );
                }
                return;
              }

              const start = dragOriginRef.current;
              if (!start || activePointersRef.current.size !== 1) return;
              setOffset({
                x: start.originX + (e.clientX - start.pointerX),
                y: start.originY + (e.clientY - start.pointerY),
              });
            }}
            onPointerUp={(e) => {
              activePointersRef.current.delete(e.pointerId);
              if (activePointersRef.current.size === 0) {
                dragOriginRef.current = null;
                pinchOriginRef.current = null;
              } else if (activePointersRef.current.size === 1) {
                const [pt] = Array.from(activePointersRef.current.values());
                dragOriginRef.current = {
                  pointerX: pt.x,
                  pointerY: pt.y,
                  originX: offset.x,
                  originY: offset.y,
                };
                pinchOriginRef.current = null;
              }
            }}
            onPointerCancel={(e) => {
              activePointersRef.current.delete(e.pointerId);
              dragOriginRef.current = null;
              pinchOriginRef.current = null;
            }}
            className="relative flex flex-1 cursor-grab touch-none items-center justify-center overflow-hidden bg-black/90 active:cursor-grabbing"
          >
            {/* Square Crop Frame with Grid + Corner Brackets + Outer Scrim */}
            <div
              ref={cropBoxRef}
              className="relative aspect-square w-[min(88vw,350px)] overflow-visible"
            >
              {/* Unclipped transformed image centered to the crop box */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                ref={editorImgRef}
                src={sourceUrl}
                alt="Crop profile photo"
                draggable={false}
                onLoad={(e) => {
                  const el = e.currentTarget;
                  setNaturalSize({
                    w: el.naturalWidth || 1,
                    h: el.naturalHeight || 1,
                  });
                }}
                style={{
                  transform: `translate(-50%, -50%) translate(${offset.x}px, ${offset.y}px) rotate(${rotation}deg) scale(${previewBaseScale * zoom})`,
                }}
                className="pointer-events-none absolute top-1/2 left-1/2 max-w-none"
              />

              {/* Outer Dimming Mask around the crop square */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 shadow-[0_0_0_9999px_rgba(12,14,20,0.62)]"
              />

              {/* Subtle 3x3 Rule-of-Thirds Grid & Circular Avatar Guide */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 border border-white/65"
              >
                <div className="absolute inset-y-0 left-1/3 w-px bg-white/30" />
                <div className="absolute inset-y-0 left-2/3 w-px bg-white/30" />
                <div className="absolute inset-x-0 top-1/3 h-px bg-white/30" />
                <div className="absolute inset-x-0 top-2/3 h-px bg-white/30" />
                <div className="absolute inset-0 rounded-full border border-dashed border-white/35" />
              </div>

              {/* Bold White L-Shaped Corner Grips matching screenshot */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -top-0.5 -left-0.5 h-5 w-5 border-t-[3px] border-l-[3px] border-white"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -top-0.5 -right-0.5 h-5 w-5 border-t-[3px] border-r-[3px] border-white"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-0.5 -left-0.5 h-5 w-5 border-b-[3px] border-l-[3px] border-white"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -right-0.5 -bottom-0.5 h-5 w-5 border-r-[3px] border-b-[3px] border-white"
              />
            </div>

            {/* Subtle Top Hint & Reset / Choose Photo Pill */}
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className="absolute top-5 right-4 left-4 flex items-center justify-between gap-2"
            >
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="rounded-full border border-white/20 bg-black/45 px-3.5 py-1.5 text-xs font-semibold text-white backdrop-blur-md transition hover:bg-black/65"
              >
                Gallery
              </button>

              {(zoom !== 1 || rotation !== 0 || offset.x !== 0 || offset.y !== 0) && (
                <button
                  type="button"
                  onClick={resetEditorTransforms}
                  className="rounded-full border border-white/20 bg-black/45 px-3.5 py-1.5 text-xs font-semibold text-white backdrop-blur-md transition hover:bg-black/65"
                >
                  Reset
                </button>
              )}
            </div>

            {/* Subtle Zoom Slider Pill right above Bottom Action Bar */}
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className="absolute right-6 bottom-4 left-6 mx-auto flex max-w-xs items-center gap-2.5 rounded-full border border-white/15 bg-black/50 px-3.5 py-1.5 text-white backdrop-blur-md"
            >
              <button
                type="button"
                onClick={() =>
                  setZoom((z) => Math.max(1, Number((z - 0.2).toFixed(2))))
                }
                aria-label="Zoom out"
                className="flex h-6 w-6 items-center justify-center rounded-full text-sm font-bold text-white/85 hover:bg-white/15"
              >
                −
              </button>
              <input
                type="range"
                min={1}
                max={3.5}
                step={0.05}
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
                aria-label="Zoom"
                className="h-1 flex-1 accent-[var(--chat-accent)]"
              />
              <button
                type="button"
                onClick={() =>
                  setZoom((z) => Math.min(3.5, Number((z + 0.2).toFixed(2))))
                }
                aria-label="Zoom in"
                className="flex h-6 w-6 items-center justify-center rounded-full text-sm font-bold text-white/85 hover:bg-white/15"
              >
                +
              </button>
            </div>
          </div>

          {errorMsg && (
            <p className="bg-rose-500/15 px-4 py-2 text-center text-xs font-medium text-rose-400">
              {errorMsg}
            </p>
          )}

          {/* Bottom Bar matching Screenshot: Cancel · Rotate Icon · Done */}
          <div className="flex shrink-0 items-center justify-between border-t border-[var(--chat-border)] bg-[var(--chat-panel-bg,var(--chat-bg))] px-6 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <button
              type="button"
              disabled={saving}
              onClick={() => setStep("menu")}
              className="min-w-[64px] py-1 text-left text-sm font-bold text-[var(--chat-accent)] transition hover:opacity-80 disabled:opacity-50"
            >
              Cancel
            </button>

            <button
              type="button"
              disabled={saving}
              onClick={() => setRotation((r) => (r + 90) % 360)}
              aria-label="Rotate photo 90 degrees"
              title="Rotate 90°"
              className="flex h-10 w-10 items-center justify-center rounded-full text-[var(--chat-text)] transition hover:bg-[var(--chat-surface)] disabled:opacity-50"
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
                <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                <path d="M3 3v5h5" />
                <rect x="9" y="9" width="7" height="7" rx="1.2" />
              </svg>
            </button>

            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveEditedPhoto()}
              className="min-w-[64px] py-1 text-right text-sm font-bold text-[var(--chat-accent)] transition hover:opacity-80 disabled:opacity-50"
            >
              {saving ? "Saving..." : "Done"}
            </button>
          </div>
        </div>
      ) : (
        /* Bottom Sheet Menu / Full Viewer Overlay matching Screenshot 1 & website theme */
        <div
          onClick={handleClose}
          role="dialog"
          aria-modal="true"
          aria-label="Profile photo"
          className={`fixed inset-0 z-[60] flex justify-center bg-black/55 backdrop-blur-[2px] ${
            step === "menu"
              ? "items-end p-0 md:items-center md:p-4"
              : "items-center p-0 md:p-4"
          }`}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`auth-fade-up w-full overflow-hidden border-[var(--chat-border)] bg-[var(--chat-modal-bg,#FFFFFF)] text-[var(--chat-text)] shadow-[0_-12px_40px_rgba(0,0,0,0.28)] md:border md:shadow-[0_24px_60px_rgba(0,0,0,0.35)] ${
              step === "menu"
                ? "max-w-full rounded-t-[28px] border-t pb-[max(1rem,env(safe-area-inset-bottom))] md:max-w-sm md:rounded-[26px] md:pb-2"
                : "h-full max-w-full md:h-auto md:max-w-md md:rounded-[26px]"
            }`}
          >
            {/* STEP 1: Bottom Sheet Profile Picture Menu matching Screenshot 1 */}
            {step === "menu" && (
              <div>
                {/* Bottom-sheet grabber pill on mobile */}
                <div className="flex justify-center pt-3 pb-1 md:hidden">
                  <span className="h-1 w-10 rounded-full bg-[var(--chat-border)]" />
                </div>

                {/* Top Header Row: X · Profile picture · Trash */}
                <div className="flex items-center justify-between px-4 pt-2 pb-3 md:pt-4">
                  <button
                    type="button"
                    onClick={handleClose}
                    aria-label="Close"
                    className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--chat-text)] transition hover:bg-[var(--chat-surface)]"
                  >
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      className="h-5 w-5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.1"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <line x1="18" y1="6" x2="6" y2="18" />
                      <line x1="6" y1="6" x2="18" y2="18" />
                    </svg>
                  </button>

                  <h3 className="text-base font-extrabold tracking-tight text-[var(--chat-text)]">
                    Profile picture
                  </h3>

                  {currentAvatarUrl ? (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleRemovePhoto()}
                      aria-label="Remove profile picture"
                      title="Remove photo"
                      className="flex h-9 w-9 items-center justify-center rounded-full text-rose-500 transition hover:bg-rose-500/12 disabled:opacity-50"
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
                        <polyline points="3 6 5 6 21 6" />
                        <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                        <path d="M10 11v6" />
                        <path d="M14 11v6" />
                        <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
                      </svg>
                    </button>
                  ) : (
                    <div aria-hidden="true" className="h-9 w-9" />
                  )}
                </div>

                {/* Compact Current Avatar Preview Chip */}
                <div className="mx-5 mb-2 flex items-center gap-3 rounded-2xl bg-[var(--chat-surface)] px-3.5 py-2.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-[#D6E0EF] via-[#E4E9E6] to-[#EAECC9] text-xs font-bold text-[#232234] ring-2 ring-[var(--chat-border)]">
                    {currentAvatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={currentAvatarUrl}
                        alt={userName}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      initials
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-[var(--chat-text)]">
                      {userName}
                    </p>
                    <p className="text-[11px] text-[var(--chat-text-muted)]">
                      {currentAvatarUrl
                        ? "Update, crop, or remove your photo"
                        : "Add a profile photo"}
                    </p>
                  </div>
                </div>

                {errorMsg && (
                  <p className="mx-5 my-2 rounded-xl bg-rose-500/10 px-3 py-2 text-center text-xs font-medium text-rose-500">
                    {errorMsg}
                  </p>
                )}

                {/* Action Rows matching Screenshot 1 */}
                <div className="px-2 pt-1 pb-2 text-sm">
                  <button
                    type="button"
                    onClick={() => setStep("camera")}
                    className="flex w-full items-center gap-4 rounded-2xl px-4 py-3 text-left font-semibold text-[var(--chat-text)] transition hover:bg-[var(--chat-surface)]"
                  >
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      className="h-5 w-5 shrink-0 text-[var(--chat-accent)]"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.9"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                      <circle cx="12" cy="13" r="4" />
                    </svg>
                    <span>Camera</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex w-full items-center gap-4 rounded-2xl px-4 py-3 text-left font-semibold text-[var(--chat-text)] transition hover:bg-[var(--chat-surface)]"
                  >
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      className="h-5 w-5 shrink-0 text-[var(--chat-accent)]"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.9"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <rect x="3" y="3" width="18" height="18" rx="2.5" />
                      <circle cx="8.5" cy="8.5" r="1.5" />
                      <polyline points="21 15 16 10 5 21" />
                    </svg>
                    <span>Gallery</span>
                  </button>

                  {currentAvatarUrl && (
                    <button
                      type="button"
                      onClick={() => openEditorWithUrl(currentAvatarUrl, false)}
                      className="flex w-full items-center gap-4 rounded-2xl px-4 py-3 text-left font-semibold text-[var(--chat-text)] transition hover:bg-[var(--chat-surface)]"
                    >
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 24 24"
                        className="h-5 w-5 shrink-0 text-[var(--chat-accent)]"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.9"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M6 2v14a2 2 0 0 0 2 2h14" />
                        <path d="M18 22V8a2 2 0 0 0-2-2H2" />
                      </svg>
                      <span>Crop &amp; rotate photo</span>
                    </button>
                  )}

                  {currentAvatarUrl && (
                    <button
                      type="button"
                      onClick={() => setStep("view")}
                      className="flex w-full items-center gap-4 rounded-2xl px-4 py-3 text-left font-semibold text-[var(--chat-text)] transition hover:bg-[var(--chat-surface)]"
                    >
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 24 24"
                        className="h-5 w-5 shrink-0 text-[var(--chat-accent)]"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.9"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                        <circle cx="12" cy="12" r="3" />
                      </svg>
                      <span>View photo</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* STEP 2: Full Photo Viewer */}
            {step === "view" && currentAvatarUrl && (
              <div className="flex h-full flex-col bg-[var(--chat-bg)] text-[var(--chat-text)]">
                <div className="flex items-center justify-between border-b border-[var(--chat-border)] bg-[var(--chat-panel-bg,var(--chat-bg))] px-4 py-3.5">
                  <button
                    type="button"
                    onClick={() => setStep("menu")}
                    aria-label="Back"
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--chat-surface)] text-sm hover:bg-[var(--chat-surface-hover)]"
                  >
                    &larr;
                  </button>
                  <span className="text-sm font-extrabold">{userName}</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditorWithUrl(currentAvatarUrl, false)}
                      title="Crop & rotate photo"
                      className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--chat-surface)] text-[var(--chat-accent)] hover:bg-[var(--chat-surface-hover)]"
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
                      disabled={saving}
                      onClick={() => void handleRemovePhoto()}
                      title="Remove photo"
                      className="flex h-9 w-9 items-center justify-center rounded-full bg-rose-500/12 text-rose-500 hover:bg-rose-500/20"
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
                        <polyline points="3 6 5 6 21 6" />
                        <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                      </svg>
                    </button>
                  </div>
                </div>

                <div className="flex flex-1 items-center justify-center bg-black/90 p-5 md:aspect-square">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={currentAvatarUrl}
                    alt={userName}
                    className="max-h-full max-w-full rounded-2xl object-contain"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
