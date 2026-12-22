"use client";

import { useEffect, useState } from "react";

const BOKEH_DOTS = [
  { x: "22%", y: "26%", size: 12, color: "#7FB59C", delay: "0s" },
  { x: "78%", y: "24%", size: 10, color: "#D6815D", delay: "0.4s" },
  { x: "18%", y: "66%", size: 14, color: "#A3BEE6", delay: "0.25s" },
  { x: "82%", y: "64%", size: 13, color: "#D4DBA6", delay: "0.6s" },
  { x: "42%", y: "18%", size: 8, color: "#58486B", delay: "0.15s" },
  { x: "62%", y: "78%", size: 9, color: "#7FA18F", delay: "0.5s" },
];

const LEFT_WAVE_BARS = [
  { height: 14, color: "#A3BEE6", delay: "0.46s" },
  { height: 24, color: "#7FB59C", delay: "0.42s" },
  { height: 34, color: "#D6815D", delay: "0.38s" },
  { height: 22, color: "#58486B", delay: "0.35s" },
  { height: 38, color: "#7FA18F", delay: "0.32s" },
  { height: 26, color: "#36558F", delay: "0.29s" },
];

const RIGHT_WAVE_BARS = [
  { height: 26, color: "#36558F", delay: "0.29s" },
  { height: 38, color: "#7FA18F", delay: "0.32s" },
  { height: 22, color: "#58486B", delay: "0.35s" },
  { height: 34, color: "#D6815D", delay: "0.38s" },
  { height: 24, color: "#7FB59C", delay: "0.42s" },
  { height: 14, color: "#A3BEE6", delay: "0.46s" },
];

const WORDMARK_CHARS = [
  { char: "H", color: "#2A1F3D", delay: "1.48s" },
  { char: "i", color: "#2A1F3D", delay: "1.59s", hasMintDot: true },
  { char: "e", color: "#2A1F3D", delay: "1.7s" },
  { char: "e", color: "#2A1F3D", delay: "1.81s" },
  { char: "!", color: "#D96832", delay: "1.92s" },
];

export function IntroSplash() {
  const [phase, setPhase] = useState<"playing" | "exiting" | "done">("playing");

  useEffect(() => {
    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const exitTimer = window.setTimeout(
      () => setPhase("exiting"),
      reducedMotion ? 350 : 2650,
    );
    const doneTimer = window.setTimeout(
      () => setPhase("done"),
      reducedMotion ? 550 : 3150,
    );

    return () => {
      window.clearTimeout(exitTimer);
      window.clearTimeout(doneTimer);
    };
  }, []);

  if (phase === "done") return null;

  return (
    <div
      role="status"
      aria-label="Loading Hiee!"
      onClick={() => setPhase("done")}
      className={`fixed inset-0 z-50 flex cursor-pointer flex-col items-center justify-center overflow-hidden bg-[#DEE6E3] px-6 transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        phase === "exiting"
          ? "pointer-events-none scale-[1.03] opacity-0"
          : "opacity-100"
      }`}
    >
      {/* Ambient pastel background wash matching Hiee! landing & auth */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div
          className="intro-bokeh-float absolute -left-24 top-1/4 h-72 w-72 rounded-full opacity-45 blur-3xl"
          style={{ background: "#A3BEE6" }}
        />
        <div
          className="intro-bokeh-float absolute -right-20 bottom-1/4 h-72 w-72 rounded-full opacity-40 blur-3xl"
          style={{ background: "#D4DBA6", animationDelay: "1.2s" }}
        />
        <div
          className="intro-bokeh-float absolute left-1/2 top-1/2 h-64 w-64 -translate-x-1/2 -translate-y-1/2 rounded-full opacity-30 blur-3xl"
          style={{ background: "#EDD4CC", animationDelay: "0.6s" }}
        />

        {BOKEH_DOTS.map((dot, idx) => (
          <span
            key={idx}
            className="intro-bokeh-float absolute rounded-full opacity-55"
            style={{
              left: dot.x,
              top: dot.y,
              width: dot.size,
              height: dot.size,
              backgroundColor: dot.color,
              animationDelay: dot.delay,
            }}
          />
        ))}
      </div>

      {/* Main kinetic choreography stage */}
      <div className="relative flex flex-col items-center justify-center">
        {/* Phase 1 & 2 overlay (seed dot -> ripples -> mic + waveform) */}
        <div className="relative flex h-32 w-full max-w-[340px] items-center justify-center">
          {/* Concentric ripples (frame 000) */}
          <span
            className="intro-ripple-out pointer-events-none absolute h-20 w-20 rounded-full border-2 border-[#7FA18F]/70"
            style={{ animationDelay: "0.06s" }}
          />
          <span
            className="intro-ripple-out pointer-events-none absolute h-20 w-20 rounded-full border-2 border-[#A3BEE6]/80"
            style={{ animationDelay: "0.2s" }}
          />

          {/* Center seed dot expanding out (frame 000 -> 001) */}
          <span
            className="intro-seed-dot pointer-events-none absolute h-7 w-7 rounded-full shadow-lg"
            style={{
              background: "linear-gradient(135deg, #36558F 0%, #58486B 100%)",
              boxShadow: "0 0 28px rgba(54, 85, 143, 0.45)",
            }}
          />

          {/* Symmetrical waveform + curved sound arcs + mic orb (frames 001-003) */}
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center gap-3">
            {/* Left sound arc */}
            <svg
              viewBox="0 0 24 64"
              className="intro-arc-pulse h-14 w-5 text-[#7FA18F]"
              fill="none"
            >
              <path
                d="M19 10 C7 22, 7 42, 19 54"
                stroke="currentColor"
                strokeWidth="3.2"
                strokeLinecap="round"
              />
              <path
                d="M12 18 C4 26, 4 38, 12 46"
                stroke="#A3BEE6"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            </svg>

            {/* Left waveform bars */}
            <div className="flex items-center gap-1.5">
              {LEFT_WAVE_BARS.map((bar, idx) => (
                <span
                  key={idx}
                  className="intro-wave-bar w-1.5 rounded-full"
                  style={{
                    height: bar.height,
                    backgroundColor: bar.color,
                    animationDelay: bar.delay,
                  }}
                />
              ))}
            </div>

            {/* Center microphone orb */}
            <div
              className="intro-mic-stage relative flex h-16 w-16 shrink-0 items-center justify-center rounded-full shadow-xl"
              style={{
                background: "linear-gradient(145deg, #58486B 0%, #36558F 100%)",
                boxShadow: "0 14px 32px rgba(42, 31, 61, 0.28)",
              }}
            >
              <span className="absolute inset-1 rounded-full border border-white/25" />
              <svg
                viewBox="0 0 24 24"
                className="h-7 w-7 text-white"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <rect x="9" y="3" width="6" height="10" rx="3" fill="#A3BEE6" />
                <path d="M5 11a7 7 0 0 0 14 0" />
                <path d="M12 18v3" />
                <path d="M9 21h6" />
              </svg>
            </div>

            {/* Right waveform bars */}
            <div className="flex items-center gap-1.5">
              {RIGHT_WAVE_BARS.map((bar, idx) => (
                <span
                  key={idx}
                  className="intro-wave-bar w-1.5 rounded-full"
                  style={{
                    height: bar.height,
                    backgroundColor: bar.color,
                    animationDelay: bar.delay,
                  }}
                />
              ))}
            </div>

            {/* Right sound arc */}
            <svg
              viewBox="0 0 24 64"
              className="intro-arc-pulse h-14 w-5 text-[#D6815D]"
              fill="none"
            >
              <path
                d="M5 10 C17 22, 17 42, 5 54"
                stroke="currentColor"
                strokeWidth="3.2"
                strokeLinecap="round"
              />
              <path
                d="M12 18 C20 26, 20 38, 12 46"
                stroke="#A3BEE6"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            </svg>
          </div>

          {/* Orbital swoosh transition ribbon (frame 004) */}
          <svg
            viewBox="0 0 160 160"
            className="intro-swoosh-orbit pointer-events-none absolute h-32 w-32"
            fill="none"
          >
            <path
              d="M24 92 C18 46, 62 16, 110 28 C134 34, 146 56, 138 82"
              stroke="#7FA18F"
              strokeWidth="6"
              strokeLinecap="round"
            />
            <path
              d="M132 76 C126 120, 78 144, 38 122"
              stroke="#D6815D"
              strokeWidth="4.5"
              strokeLinecap="round"
            />
          </svg>

          {/* Final brand lockup: Winking chat-bubble mascot + sequential "Hiee!" + underline swash (frames 005-007) */}
          <div className="relative flex items-center gap-3.5 sm:gap-4">
            {/* Tilted winking chat bubble mascot */}
            <div className="intro-mascot-morph relative flex h-20 w-20 shrink-0 items-center justify-center sm:h-24 sm:w-24">
              {/* Top-left accent sparks (mint & orange) */}
              <svg
                viewBox="0 0 36 36"
                className="intro-spark-pop absolute -left-2 -top-2 h-8 w-8"
                style={{ animationDelay: "1.46s" }}
                fill="none"
              >
                <path
                  d="M16 26 L8 14 M24 22 L20 9"
                  stroke="#7FB59C"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                />
              </svg>
              <svg
                viewBox="0 0 28 28"
                className="intro-spark-pop absolute -right-1.5 -top-1 h-5 w-5"
                style={{ animationDelay: "1.56s" }}
                fill="none"
              >
                <circle cx="14" cy="14" r="4" fill="#D6815D" />
              </svg>

              {/* Winking purple/navy chat bubble matching logo.png */}
              <svg
                viewBox="0 0 110 105"
                className="h-full w-full drop-shadow-[0_14px_24px_rgba(42,31,61,0.22)]"
                fill="none"
              >
                <defs>
                  <linearGradient
                    id="introBubbleGrad"
                    x1="12"
                    y1="10"
                    x2="96"
                    y2="94"
                    gradientUnits="userSpaceOnUse"
                  >
                    <stop offset="0%" stopColor="#58486B" />
                    <stop offset="100%" stopColor="#36558F" />
                  </linearGradient>
                </defs>
                {/* Bubble body + tail */}
                <path
                  d="M22 30 C16 18, 28 10, 44 12 L80 18 C95 21, 102 33, 98 50 L92 72 C88 86, 76 92, 60 89 L38 85 L22 96 L27 77 C18 70, 14 58, 17 45 Z"
                  fill="url(#introBubbleGrad)"
                />
                {/* Soft inner highlight */}
                <path
                  d="M32 23 L75 29"
                  stroke="#A3BEE6"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeOpacity="0.45"
                />
                {/* Left winking eye chevron */}
                <path
                  d="M40 44 L48 48 L40 52"
                  stroke="#FFFFFF"
                  strokeWidth="4.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {/* Right open eye */}
                <ellipse cx="67" cy="48" rx="4.2" ry="6" fill="#FFFFFF" />
                {/* Coral-orange smile */}
                <path
                  d="M45 62 C50 71, 63 72, 69 62 Z"
                  fill="#D6815D"
                />
                <path
                  d="M52 67 C56 69, 60 69, 63 66"
                  stroke="#FFE6DA"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
              </svg>
            </div>

            {/* Wordmark "Hiee!" with curved mint/navy swash */}
            <div className="relative flex flex-col">
              <div className="flex items-baseline text-5xl font-extrabold tracking-tight sm:text-6xl">
                {WORDMARK_CHARS.map((item, index) => (
                  <span
                    key={`${item.char}-${index}`}
                    className="intro-char-pop relative inline-block"
                    style={{
                      color: item.color,
                      animationDelay: item.delay,
                    }}
                  >
                    {item.hasMintDot ? (
                      <>
                        <span>ı</span>
                        <span
                          aria-hidden="true"
                          className="absolute left-1/2 top-[0.11em] h-[0.17em] w-[0.17em] -translate-x-1/2 rounded-full bg-[#7FB59C]"
                        />
                      </>
                    ) : (
                      item.char
                    )}
                  </span>
                ))}
              </div>

              {/* Curved swash underline matching logo.png & frame_007 */}
              <svg
                viewBox="0 0 180 24"
                className="-mt-1 h-4 w-36 sm:w-44"
                fill="none"
              >
                <path
                  d="M6 16 Q90 3 172 13"
                  stroke="#7FA18F"
                  strokeWidth="5"
                  strokeLinecap="round"
                  className="intro-swash-draw"
                />
              </svg>
            </div>
          </div>
        </div>

        {/* Subtitle fading in cleanly */}
        <p
          className="intro-char-pop mt-4 text-xs font-semibold uppercase tracking-[0.26em] text-[#58486B]/80 sm:text-sm"
          style={{ animationDelay: "2.15s" }}
        >
          Instant messages. Real connections.
        </p>
      </div>
    </div>
  );
}
