import { TypewriterText } from "@/components/typewriter-text";

const CHAT_TAGLINES = [
  "Where every chat sparks a connection.",
  "Instant messages. Real conversations.",
  "Say Hiee! and stay close to your circle.",
];

interface AuthIllustrationProps {
  compact?: boolean;
  signupCompact?: boolean;
  mode?: "login" | "signup" | "reset";
}

export function AuthIllustration({
  compact = false,
  signupCompact = false,
}: AuthIllustrationProps) {
  return (
    <div
      className={`sticky top-0 z-10 flex w-full flex-col items-center justify-center overflow-hidden bg-[#EEF0FB] px-5 select-none lg:static lg:z-auto lg:min-h-0 lg:px-0 lg:py-4 ${
        signupCompact
          ? "h-full pt-10 pb-2 lg:h-auto lg:pt-4 lg:pb-4"
          : compact
            ? "pt-14 pb-7 sm:pt-20 sm:pb-9"
            : "h-full pt-16 pb-20 sm:pt-20 sm:pb-24 lg:h-auto lg:pb-4"
      }`}
    >
      {/* Center group: illustration + animated tagline */}
      <div className="relative z-10 my-auto flex w-full flex-col items-center">
        <div
          className={`relative flex w-full items-center justify-center ${
            signupCompact
              ? "max-w-[135px] sm:max-w-[190px] lg:max-w-[520px] xl:max-w-[560px]"
              : compact
                ? "max-w-[170px] sm:max-w-[230px] lg:max-w-[520px] xl:max-w-[560px]"
                : "max-w-[300px] sm:max-w-[380px] lg:max-w-[520px] xl:max-w-[560px]"
          }`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/auth-illustration.png"
            alt="Woman with glasses working on a desktop computer surrounded by chat and creative icons"
            className="h-auto w-full object-contain drop-shadow-[0_14px_30px_rgba(43,38,125,0.10)]"
          />
        </div>

        {/* Animated tagline matching the page palette */}
        <div
          className={`auth-fade-up relative z-10 text-center lg:mt-4 ${
            compact ? "mt-1.5 hidden sm:block lg:block" : "mt-3"
          }`}
        >
          <h2 className="min-h-[24px] text-sm font-bold tracking-tight text-[#231F54] sm:text-base lg:min-h-[32px] lg:text-xl">
            <TypewriterText
              phrases={CHAT_TAGLINES}
              cursorClassName="bg-[#433E9E]"
            />
          </h2>
          <p
            className="auth-fade-up mt-1 hidden text-xs font-medium text-[#55587A] sm:text-sm lg:block"
            style={{ animationDelay: "120ms" }}
          >
            Join rooms, share moments, and chat in real time for free
          </p>
        </div>
      </div>

      <div className="hidden lg:block lg:h-2" />
    </div>
  );
}
