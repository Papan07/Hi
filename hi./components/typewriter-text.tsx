"use client";

import { useEffect, useState } from "react";

interface TypewriterTextProps {
  phrases: string[];
  className?: string;
  cursorClassName?: string;
}

export function TypewriterText({
  phrases,
  className = "",
  cursorClassName = "",
}: TypewriterTextProps) {
  const [phraseIndex, setPhraseIndex] = useState(0);
  const [charCount, setCharCount] = useState(phrases[0]?.length ?? 0);
  const [isDeleting, setIsDeleting] = useState(false);

  const currentPhrase = phrases[phraseIndex] ?? "";

  useEffect(() => {
    if (phrases.length === 0) return;
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    if (reducedMotion) return;

    let delay = isDeleting ? 26 : 52;

    if (!isDeleting && charCount === currentPhrase.length) {
      delay = 2200;
    } else if (isDeleting && charCount === 0) {
      delay = 360;
    }

    const timer = setTimeout(() => {
      if (!isDeleting && charCount < currentPhrase.length) {
        setCharCount((prev) => prev + 1);
      } else if (!isDeleting && charCount === currentPhrase.length) {
        setIsDeleting(true);
      } else if (isDeleting && charCount > 0) {
        setCharCount((prev) => prev - 1);
      } else {
        setIsDeleting(false);
        setPhraseIndex((prev) => (prev + 1) % phrases.length);
      }
    }, delay);

    return () => clearTimeout(timer);
  }, [charCount, currentPhrase.length, isDeleting, phrases.length]);

  const displayed = currentPhrase.slice(0, charCount);

  return (
    <span className={className}>
      <span>{displayed}</span>
      <span
        aria-hidden="true"
        className={`typewriter-cursor ml-0.5 inline-block h-[1.05em] w-[2.5px] translate-y-[0.12em] rounded-full bg-current ${cursorClassName}`}
      />
    </span>
  );
}
