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

const CROP_STAGE_SIZE = 280;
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

  // Transform controls for WhatsApp-style circular editor
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragStartRef = useRef<{
    pointerX: number;
    pointerY: number;
    originX: number;
    originY: number;
  } | null>(null);

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const editorImgRef = useRef<HTMLImageElement>(null);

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

      // Compute scale so the image covers the square crop stage at zoom = 1
      const rotatedQuarter = ((rotation % 180) + 180) % 180 !== 0;
      const effectiveW = rotatedQuarter ? natH : natW;
      const effectiveH = rotatedQuarter ? natW : natH;
      const baseScale = Math.max(
        CROP_STAGE_SIZE / effectiveW,
        CROP_STAGE_SIZE / effectiveH
      );
      const exportFactor = EXPORT_SIZE / CROP_STAGE_SIZE;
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

  // Base cover scale for live CSS preview inside the 280x280 editor stage
  const rotatedQuarter = ((rotation % 180) + 180) % 180 !== 0;
  const effW = rotatedQuarter ? naturalSize.h : naturalSize.w;
  const effH = rotatedQuarter ? naturalSize.w : naturalSize.h;
  const previewBaseScale = Math.max(
    CROP_STAGE_SIZE / Math.max(1, effW),
    CROP_STAGE_SIZE / Math.max(1, effH)
  );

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
      ) : (
        <div
          onClick={handleClose}
          role="dialog"
          aria-modal="true"
          aria-label="Profile photo"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="auth-fade-up w-full max-w-sm overflow-hidden rounded-[26px] border border-[var(--chat-border)] bg-[var(--chat-modal-bg,#FFFFFF)] text-[var(--chat-text)] shadow-[0_24px_60px_rgba(0,0,0,0.35)]"
          >
        {/* STEP 1: WhatsApp-style Profile Photo Menu */}
        {step === "menu" && (
          <div className="p-5">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold tracking-tight">
                Profile photo
              </h3>
              <button
                type="button"
                onClick={handleClose}
                aria-label="Close"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--chat-surface)] text-xs text-[var(--chat-text-muted)] hover:bg-[var(--chat-surface-hover)]"
              >
                ✕
              </button>
            </div>

            <div className="mt-4 flex flex-col items-center">
              <div className="relative flex h-24 w-24 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-[#D6E0EF] via-[#E4E9E6] to-[#EAECC9] text-2xl font-bold text-[#232234] ring-4 ring-[var(--chat-border)]">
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
              <p className="mt-2.5 text-sm font-bold">{userName}</p>
            </div>

            {errorMsg && (
              <p className="mt-3 rounded-xl bg-rose-500/10 px-3 py-2 text-center text-xs font-medium text-rose-500">
                {errorMsg}
              </p>
            )}

            <div className="mt-4 space-y-1.5 text-sm">
              {currentAvatarUrl && (
                <button
                  type="button"
                  onClick={() => setStep("view")}
                  className="flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left font-medium transition hover:bg-[var(--chat-surface)]"
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    className="h-4.5 w-4.5 text-[var(--chat-accent)]"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                  <span>View photo</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setStep("camera")}
                className="flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left font-medium transition hover:bg-[var(--chat-surface)]"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="h-4.5 w-4.5 text-[var(--chat-accent)]"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                  <circle cx="12" cy="13" r="4" />
                </svg>
                <span>Take photo</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left font-medium transition hover:bg-[var(--chat-surface)]"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="h-4.5 w-4.5 text-[var(--chat-accent)]"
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
                <span>
                  {currentAvatarUrl ? "Change photo" : "Upload photo"}
                </span>
              </button>

              {currentAvatarUrl && (
                <button
                  type="button"
                  onClick={() => openEditorWithUrl(currentAvatarUrl, false)}
                  className="flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left font-medium transition hover:bg-[var(--chat-surface)]"
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    className="h-4.5 w-4.5 text-[var(--chat-accent)]"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M12 20h9" />
                    <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z" />
                  </svg>
                  <span>Edit photo (crop &amp; rotate)</span>
                </button>
              )}

              {currentAvatarUrl && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleRemovePhoto()}
                  className="flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left font-semibold text-rose-500 transition hover:bg-rose-500/10 disabled:opacity-50"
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
                    <polyline points="3 6 5 6 21 6" />
                    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                    <path d="M10 11v6" />
                    <path d="M14 11v6" />
                  </svg>
                  <span>{saving ? "Removing..." : "Remove photo"}</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* STEP 2: Full Photo Viewer */}
        {step === "view" && currentAvatarUrl && (
          <div className="flex flex-col bg-[#14141A] text-white">
            <div className="flex items-center justify-between px-4 py-3">
              <button
                type="button"
                onClick={() => setStep("menu")}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-sm hover:bg-white/20"
              >
                &larr;
              </button>
              <span className="text-sm font-bold">{userName}</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => openEditorWithUrl(currentAvatarUrl, false)}
                  title="Edit photo"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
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
                    <path d="M12 20h9" />
                    <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z" />
                  </svg>
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleRemovePhoto()}
                  title="Remove photo"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-rose-500/20 text-rose-300 hover:bg-rose-500/35"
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

            <div className="flex aspect-square w-full items-center justify-center bg-black p-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={currentAvatarUrl}
                alt={userName}
                className="max-h-full max-w-full rounded-2xl object-contain"
              />
            </div>
          </div>
        )}

        {/* STEP 4: WhatsApp-style Circular Crop / Zoom / Rotate Editor */}
        {step === "edit" && sourceUrl && (
          <div className="flex flex-col p-5">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setStep("menu")}
                className="rounded-full bg-[var(--chat-surface)] px-3 py-1.5 text-xs font-semibold hover:bg-[var(--chat-surface-hover)]"
              >
                &larr; Back
              </button>
              <h3 className="text-sm font-extrabold">Edit profile photo</h3>
              <button
                type="button"
                onClick={resetEditorTransforms}
                className="text-xs font-semibold text-[var(--chat-accent)] hover:underline"
              >
                Reset
              </button>
            </div>

            <p className="mt-2 text-center text-[11px] text-[var(--chat-text-muted)]">
              Drag to reposition • Pinch/slide to zoom • Rotate
            </p>

            {/* Square Stage with Circular Crop Mask */}
            <div className="mt-3 flex justify-center">
              <div
                style={{ width: CROP_STAGE_SIZE, height: CROP_STAGE_SIZE }}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  dragStartRef.current = {
                    pointerX: e.clientX,
                    pointerY: e.clientY,
                    originX: offset.x,
                    originY: offset.y,
                  };
                }}
                onPointerMove={(e) => {
                  const start = dragStartRef.current;
                  if (!start) return;
                  setOffset({
                    x: start.originX + (e.clientX - start.pointerX),
                    y: start.originY + (e.clientY - start.pointerY),
                  });
                }}
                onPointerUp={() => {
                  dragStartRef.current = null;
                }}
                onPointerCancel={() => {
                  dragStartRef.current = null;
                }}
                className="relative cursor-grab touch-none overflow-hidden rounded-2xl bg-[#18181F] active:cursor-grabbing select-none"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  ref={editorImgRef}
                  src={sourceUrl}
                  alt="Edit profile photo"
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

                {/* Circular dark mask overlay */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-full ring-[999px] ring-black/55"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-full border-2 border-white/85"
                />
              </div>
            </div>

            {/* Zoom + Rotate Controls */}
            <div className="mt-4 flex items-center gap-3">
              <button
                type="button"
                onClick={() =>
                  setZoom((z) => Math.max(1, Number((z - 0.2).toFixed(2))))
                }
                aria-label="Zoom out"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--chat-surface)] text-sm font-bold hover:bg-[var(--chat-surface-hover)]"
              >
                −
              </button>
              <input
                type="range"
                min={1}
                max={3}
                step={0.05}
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
                aria-label="Zoom"
                className="flex-1 accent-[var(--chat-accent)]"
              />
              <button
                type="button"
                onClick={() =>
                  setZoom((z) => Math.min(3, Number((z + 0.2).toFixed(2))))
                }
                aria-label="Zoom in"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--chat-surface)] text-sm font-bold hover:bg-[var(--chat-surface-hover)]"
              >
                +
              </button>
              <button
                type="button"
                onClick={() => setRotation((r) => (r + 90) % 360)}
                title="Rotate 90°"
                aria-label="Rotate photo 90 degrees"
                className="flex h-8 shrink-0 items-center gap-1 rounded-full bg-[var(--chat-surface)] px-3 text-xs font-semibold hover:bg-[var(--chat-surface-hover)]"
              >
                ↻ Rotate
              </button>
            </div>

            {errorMsg && (
              <p className="mt-2.5 text-center text-xs font-medium text-rose-500">
                {errorMsg}
              </p>
            )}

            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="rounded-full bg-[var(--chat-surface)] px-4 py-2 text-xs font-semibold hover:bg-[var(--chat-surface-hover)]"
              >
                Choose another
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveEditedPhoto()}
                className="rounded-full bg-[var(--chat-pill-bg,#36558F)] px-5 py-2 text-xs font-bold text-[var(--chat-pill-text,#FFFFFF)] transition hover:opacity-90 disabled:opacity-60"
              >
                {saving ? "Saving..." : "Save photo"}
              </button>
            </div>
          </div>
        )}
          </div>
        </div>
      )}
    </>
  );
}
