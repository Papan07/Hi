"use client";

import { useRef, useState } from "react";
import { AuthIllustration } from "@/components/auth-illustration";
import { AuthPortal, type AuthUser } from "@/components/auth-portal";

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
    <main className="relative flex min-h-screen w-full flex-col bg-[#FCE6CF] lg:grid lg:grid-cols-2 lg:bg-white">
      {/* Left / Mobile Cover Image */}
      <div
        onTouchStart={handleCoverTouchStart}
        onTouchMove={handleCoverTouchMove}
        onTouchEnd={handleCoverTouchEnd}
        onPointerDown={handlePointerDownCover}
        onPointerMove={handlePointerMoveCover}
        onPointerUp={handlePointerUpCover}
        className={`relative ${
          sheetOpen ? "sticky top-0 z-10 lg:static lg:z-auto" : "flex-1 lg:flex-none"
        }`}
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
              className="group inline-flex items-center justify-center gap-2 rounded-full bg-[#78244C] px-6 py-2.5 text-white shadow-[0_10px_26px_rgba(90,28,70,0.28)] ring-1 ring-[#FCE6CF]/40 transition hover:bg-[#611B3C] active:scale-[0.97]"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-4 w-4 animate-bounce text-[#FCE6CF]"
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

      {/* Right / Mobile Sliding Bottom-Sheet Form */}
      <section
        className={`relative z-20 flex flex-col justify-between rounded-t-[32px] bg-white px-6 pt-4 pb-10 shadow-[0_-12px_36px_rgba(90,28,70,0.12)] transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] sm:px-10 lg:mt-0 lg:flex lg:min-h-screen lg:flex-1 lg:translate-y-0 lg:items-center lg:justify-center lg:rounded-none lg:px-12 lg:py-12 lg:opacity-100 lg:shadow-none xl:px-16 ${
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
          <span className="h-1.5 w-11 rounded-full bg-[#E2D9E5]" />
        </button>

        <AuthPortal initialMode={initialMode} initialUser={initialUser} />
      </section>
    </main>
  );
}
