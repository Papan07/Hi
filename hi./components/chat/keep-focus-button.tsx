"use client";

import { useRef, type ButtonHTMLAttributes, type ReactNode } from "react";

interface KeepFocusButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onClick"> {
  onTap: () => void;
  children: ReactNode;
}

/**
 * Button that fires on touch release without blurring the active composer input
 * so mobile soft keyboards stay open when tapping emojis, edit, react, or send.
 */
export function KeepFocusButton({
  onTap,
  disabled,
  type = "button",
  children,
  ...rest
}: KeepFocusButtonProps) {
  const tapOriginRef = useRef<{ x: number; y: number } | null>(null);

  return (
    <button
      {...rest}
      type={type}
      disabled={disabled}
      tabIndex={-1}
      onPointerDown={(e) => {
        if (e.pointerType !== "touch") e.preventDefault();
      }}
      onMouseDown={(e) => e.preventDefault()}
      onTouchStart={(e) => {
        e.stopPropagation();
        const t = e.touches[0];
        tapOriginRef.current = t ? { x: t.clientX, y: t.clientY } : null;
      }}
      onTouchMove={(e) => {
        const origin = tapOriginRef.current;
        const t = e.touches[0];
        if (!origin || !t) return;
        if (
          Math.abs(t.clientX - origin.x) > 8 ||
          Math.abs(t.clientY - origin.y) > 8
        ) {
          tapOriginRef.current = null;
        }
      }}
      onTouchEnd={(e) => {
        e.stopPropagation();
        const wasTap = tapOriginRef.current !== null;
        tapOriginRef.current = null;
        if (!wasTap) return;
        e.preventDefault();
        if (!disabled) {
          onTap();
        }
      }}
      onTouchCancel={() => {
        tapOriginRef.current = null;
      }}
      onClick={(e) => {
        e.stopPropagation();
        if (!disabled) {
          onTap();
        }
      }}
    >
      {children}
    </button>
  );
}
