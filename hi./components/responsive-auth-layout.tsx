"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { AuthIllustration } from "@/components/auth-illustration";
import { AuthPortal, type AuthUser } from "@/components/auth-portal";
import { BrandLogo } from "@/components/brand-logo";

interface ResponsiveAuthLayoutProps {
  initialMode: "login" | "signup" | "reset";
  initialUser: AuthUser | null;
}

export function ResponsiveAuthLayout({
  initialMode,
  initialUser,
}: ResponsiveAuthLayoutProps) {
  const [sheetOpen, setSheetOpen] = useState(
    Boolean(initialUser) || initialMode !== "login"
  );
  const [dragOffset, setDragOffset] = useState(0);
  const touchStartY = useRef<number | null>(null);
  const handleStartY = useRef<number | null>(null);

  function handleCoverTouchStart(event: React.TouchEvent) {
    if (sheetOpen) return;
    touchStartY.current = event.touches[0]?.clientY ?? null;
  }

  function handleCoverTouchMove(event: React.TouchEvent) {
    if (sheetOpen || touchStartY.current === null) return;
    const currentY = event.touches[0]?.clientY ?? touchStartY.current;
    const deltaUp = touchStartY.current - currentY;
    if (deltaUp > 0) {
      setDragOffset(Math.min(deltaUp, 140));
    }
  }

  function handleCoverTouchEnd() {
    if (sheetOpen || touchStartY.current === null) return;
    if (dragOffset > 45) {
      setSheetOpen(true);
    }
    touchStartY.current = null;
    setDragOffset(0);
  }

  function handlePointerDownCover(event: React.PointerEvent) {
    if (sheetOpen || event.pointerType === "touch") return;
    touchStartY.current = event.clientY;
  }

  function handlePointerMoveCover(event: React.PointerEvent) {
    if (
      sheetOpen ||
      event.pointerType === "touch" ||
      touchStartY.current === null
    ) {
      return;
    }
    const deltaUp = touchStartY.current - event.clientY;
    if (deltaUp > 0) {
      setDragOffset(Math.min(deltaUp, 140));
    }
  }

  function handlePointerUpCover(event: React.PointerEvent) {
    if (
      sheetOpen ||
      event.pointerType === "touch" ||
      touchStartY.current === null
    ) {
      return;
    }
    if (dragOffset > 45) {
      setSheetOpen(true);
    }
    touchStartY.current = null;
    setDragOffset(0);
  }

  function handleSheetHandleTouchStart(event: React.TouchEvent) {
    handleStartY.current = event.touches[0]?.clientY ?? null;
  }

  function handleSheetHandleTouchEnd(event: React.TouchEvent) {
    if (handleStartY.current === null) return;
    const endY = event.changedTouches[0]?.clientY ?? handleStartY.current;
    if (endY - handleStartY.current > 55) {
      setSheetOpen(false);
    }
    handleStartY.current = null;
  }

  return (
    <main className="relative flex min-h-screen w-full flex-col bg-[#EEF0FB] lg:items-center lg:justify-center lg:px-8 lg:py-10">
      {/* Top-Left Corner Brand Logo */}
      <div className="absolute top-3 left-4 z-30 sm:top-5 sm:left-7 lg:top-6 lg:left-8">
        <Link href="/" aria-label="Hiee! Home">
          <BrandLogo size="xl" surface="plain" />
        </Link>
      </div>

      {/* Centered Wrapper keeping Illustration & Form Card close together */}
      <div className="relative flex w-full flex-1 flex-col lg:mx-auto lg:w-full lg:max-w-[1320px] lg:flex-none lg:flex-row lg:items-center lg:justify-center lg:gap-8 xl:gap-12">
        {/* Left / Mobile Cover Image */}
        <div
          onTouchStart={handleCoverTouchStart}
          onTouchMove={handleCoverTouchMove}
          onTouchEnd={handleCoverTouchEnd}
          onPointerDown={handlePointerDownCover}
          onPointerMove={handlePointerMoveCover}
          onPointerUp={handlePointerUpCover}
          className={`relative ${sheetOpen
            ? "sticky top-0 z-10 lg:static lg:z-auto"
            : "flex-1 lg:flex-none"
            } lg:w-[58%] lg:max-w-[760px]`}
        >
          <AuthIllustration compact={sheetOpen} />

          {/* Mobile-only compact Swipe Up Trigger when showing image-only cover */}
          {!sheetOpen && (
            <div className="pointer-events-auto fixed inset-x-0 bottom-6 z-30 flex flex-col items-center px-6 lg:hidden">
              <button
                type="button"
                onClick={() => setSheetOpen(true)}
                style={{
                  transform:
                    dragOffset > 0
                      ? `translateY(-${Math.round(dragOffset * 0.35)}px)`
                      : undefined,
                }}
                className="group inline-flex items-center justify-center gap-2 rounded-full bg-[#433E9E] px-6 py-2.5 text-white shadow-[0_10px_26px_rgba(43,38,125,0.24)] ring-1 ring-white/30 transition hover:bg-[#343082] active:scale-[0.97]"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="h-4 w-4 animate-bounce text-white"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M18 15l-6-6-6 6" />
                </svg>
                <span className="text-sm font-semibold tracking-tight">
                  Swipe up to Login
                </span>
              </button>
            </div>
          )}
        </div>

        {/* Right Floating Card (Desktop) / Sliding Bottom-Sheet Form (Mobile & Tablet) */}
        <section
          className={`relative z-20 flex flex-col rounded-t-[32px] bg-white px-5 pt-4 pb-10 shadow-[0_-14px_40px_rgba(43,38,125,0.14)] ring-1 ring-[#231F54]/8 transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] sm:px-10 md:mx-auto md:w-full md:max-w-lg md:rounded-b-[28px] md:mb-6 lg:mx-0 lg:mb-0 lg:flex lg:min-h-[590px] lg:w-[42%] lg:max-w-[450px] lg:translate-y-0 lg:justify-center lg:rounded-[28px] lg:px-10 lg:py-11 lg:opacity-100 lg:shadow-[0_24px_64px_rgba(43,38,125,0.14),0_8px_24px_rgba(67,62,158,0.10)] ${
            sheetOpen
              ? "-mt-7 flex-1 translate-y-0 opacity-100"
              : "pointer-events-none fixed inset-x-0 bottom-0 h-0 translate-y-full overflow-hidden py-0 opacity-0 lg:pointer-events-auto lg:static lg:h-auto lg:overflow-visible"
          }`}
        >
          {/* Mobile sheet drag handle (swipe down or tap to return to image cover) */}
          <button
            type="button"
            aria-label="Collapse login sheet"
            onClick={() => setSheetOpen(false)}
            onTouchStart={handleSheetHandleTouchStart}
            onTouchEnd={handleSheetHandleTouchEnd}
            className="mx-auto mb-5 flex w-20 shrink-0 cursor-pointer justify-center py-1 lg:hidden"
          >
            <span className="h-1.5 w-11 rounded-full bg-[#D6D8EC]" />
          </button>

          <AuthPortal initialMode={initialMode} initialUser={initialUser} />
        </section>
      </div>
    </main>
  );
}
