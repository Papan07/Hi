"use client";

import { useEffect, useState } from "react";

const KINETIC_DOTS = [
  { color: "#5A1C46", delay: "0ms" },
  { color: "#9E325B", delay: "90ms" },
  { color: "#D4656E", delay: "180ms" },
  { color: "#E39B4B", delay: "270ms" },
] as const;

const INTRO_CHARS = [
  { char: "H", className: "text-[#4A1338]", delay: 780 },
  { char: "!", className: "text-[#9E325B]", delay: 960 },
  { char: ".", className: "text-[#D4656E]", delay: 1120 },
  { char: ".", className: "text-[#D4656E]", delay: 1260 },
  { char: ".", className: "text-[#D4656E]", delay: 1400 },
] as const;

export function IntroSplash() {
  const [phase, setPhase] = useState<"playing" | "exiting" | "done">("playing");

  useEffect(() => {
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    const exitDelay = reducedMotion ? 150 : 2150;
    const doneDelay = reducedMotion ? 350 : 2650;

    const exitTimer = setTimeout(() => setPhase("exiting"), exitDelay);
    const doneTimer = setTimeout(() => setPhase("done"), doneDelay);

    return () => {
      clearTimeout(exitTimer);
      clearTimeout(doneTimer);
    };
  }, []);

  if (phase === "done") {
    return null;
  }

  return (
    <div
      onClick={() => setPhase("done")}
      aria-hidden={phase === "exiting"}
      className={`fixed inset-0 z-50 flex cursor-pointer flex-col items-center justify-center overflow-hidden bg-[#FCE6CF] transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] select-none ${
        phase === "exiting"
          ? "pointer-events-none -translate-y-4 scale-[1.06] opacity-0"
          : "opacity-100"
      }`}
    >
      {/* Ambient background glow */}
      <div className="pointer-events-none absolute h-80 w-80 rounded-full bg-[#F6D1B8] opacity-80 blur-3xl" />

      <div className="relative z-10 flex flex-col items-center">
        {/* Stage 1 + 2: Kinetic bouncing dots morphing into the H!. chat-bubble emblem */}
        <div className="relative mb-5 flex h-24 w-36 items-center justify-center">
          {/* Expanding pulse ring when dots converge */}
          <div className="intro-ring-pulse pointer-events-none absolute h-20 w-20 rounded-full border-2 border-[#9E325B]/40" />

          {/* 4 Google-like bouncing kinetic dots */}
          <div className="absolute inset-0 flex items-center justify-center gap-3">
            {KINETIC_DOTS.map((dot, idx) => (
              <span
                key={idx}
                className="intro-orb-jump h-4 w-4 rounded-full shadow-xs"
                style={{
                  backgroundColor: dot.color,
                  animationDelay: dot.delay,
                }}
              />
            ))}
          </div>

          {/* Unfolding H!. chat bubble emblem */}
          <div className="intro-bubble-unfold relative flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#8B2B58] to-[#5A1C46] shadow-[0_14px_34px_rgba(90,28,70,0.28)] ring-4 ring-[#FFF5EA]">
            <svg
              aria-hidden="true"
              viewBox="0 0 36 36"
              className="h-11 w-11"
              fill="none"
            >
              <path
                d="M7 9.5C7 7.567 8.567 6 10.5 6H25.5C27.433 6 29 7.567 29 9.5V21.5C29 23.433 27.433 25 25.5 25H14.2L9.4 29.2C8.75 29.77 7.75 29.31 7.75 28.45V24.95C7.3 24.4 7 23.7 7 22.9V9.5Z"
                fill="#FCE6CF"
              />
              <path
                d="M12.5 11.5V19.5M18.5 11.5V19.5M12.5 15.5H18.5"
                stroke="#5A1C46"
                strokeWidth="2.3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M23 11.5V16"
                stroke="#B84457"
                strokeWidth="2.3"
                strokeLinecap="round"
              />
              <circle cx="23" cy="19" r="1.25" fill="#B84457" />
            </svg>

            {/* Celebratory spark burst around emblem */}
            <svg
              aria-hidden="true"
              viewBox="0 0 100 100"
              className="intro-spark-burst pointer-events-none absolute -inset-5 h-[calc(100%+40px)] w-[calc(100%+40px)]"
              fill="none"
            >
              <line
                x1="50"
                y1="4"
                x2="50"
                y2="14"
                stroke="#9E325B"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
              <line
                x1="50"
                y1="86"
                x2="50"
                y2="96"
                stroke="#E39B4B"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
              <line
                x1="4"
                y1="50"
                x2="14"
                y2="50"
                stroke="#D4656E"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
              <line
                x1="86"
                y1="50"
                x2="96"
                y2="50"
                stroke="#5A1C46"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
              <circle cx="17" cy="17" r="2.5" fill="#E39B4B" />
              <circle cx="83" cy="17" r="2.5" fill="#D4656E" />
              <circle cx="17" cy="83" r="2.5" fill="#9E325B" />
              <circle cx="83" cy="83" r="2.5" fill="#5A1C46" />
            </svg>
          </div>
        </div>

        {/* Sequential H!... reveal */}
        <div className="flex items-baseline text-5xl font-black tracking-tight sm:text-6xl">
          {INTRO_CHARS.map((item, index) => (
            <span
              key={index}
              className={`intro-char-pop ${item.className}`}
              style={{ animationDelay: `${item.delay}ms` }}
            >
              {item.char}
            </span>
          ))}
        </div>

        <p
          className="intro-char-pop mt-3 text-sm font-medium tracking-wide text-[#702A55]"
          style={{ animationDelay: "1520ms" }}
        >
          Instant messages. Real connections.
        </p>
      </div>
    </div>
  );
}
