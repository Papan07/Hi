import Link from "next/link";
import { BrandLogo } from "@/components/brand-logo";
import { HomeHeroIllustration } from "@/components/home-hero-illustration";
import { IntroSplash } from "@/components/intro-splash";
import { TypewriterText } from "@/components/typewriter-text";

const HERO_TYPING_PHRASES = [
  "Instant messages, voice notes and reactions.",
  "Share camera photos, videos and files in one tap.",
  "Live audio & video calls powered by WebRTC.",
];

interface HomeLandingProps {
  signedIn: boolean;
  showIntro?: boolean;
}

export function HomeLanding({ signedIn, showIntro = false }: HomeLandingProps) {
  return (
    <div className="relative flex min-h-[100dvh] w-full flex-col overflow-x-hidden bg-[#DEE6E3] text-[#2A1F3D]">
      {showIntro && <IntroSplash />}
      <div className="flex min-h-[100dvh] w-full flex-1 flex-col justify-between px-4 py-4 sm:px-10 sm:py-7 lg:px-14 lg:py-8 xl:px-20">
        {/* Top Navigation Bar */}
        <header className="auth-fade-up flex items-center justify-between gap-2 sm:gap-4">
          <Link href="/" aria-label="Hiee! Home" className="shrink-0">
            <BrandLogo size="lg" surface="plain" className="sm:[&_img]:h-16" />
          </Link>

          <nav className="flex items-center gap-2 sm:gap-3">
            {signedIn ? (
              <>
                <Link
                  href="/chat"
                  className="rounded-full bg-white px-3.5 py-2 text-xs font-semibold text-[#2A1F3D] shadow-[0_6px_18px_rgba(42,31,61,0.06)] transition hover:-translate-y-0.5 hover:bg-[#F5F8F7] sm:px-5 sm:py-2.5 sm:text-sm"
                >
                  Account
                </Link>
                <Link
                  href="/chat"
                  className="rounded-full bg-[#36558F] px-3.5 py-2 text-xs font-semibold text-white shadow-[0_8px_20px_rgba(54,85,143,0.22)] transition hover:-translate-y-0.5 hover:bg-[#2B4677] sm:px-5 sm:py-2.5 sm:text-sm"
                >
                  Open Chat
                </Link>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  className="rounded-full bg-white px-3.5 py-2 text-xs font-semibold text-[#2A1F3D] shadow-[0_6px_18px_rgba(42,31,61,0.06)] transition hover:-translate-y-0.5 hover:bg-[#F5F8F7] sm:px-5 sm:py-2.5 sm:text-sm"
                >
                  Log in
                </Link>
                <Link
                  href="/signup"
                  className="rounded-full bg-[#36558F] px-3.5 py-2 text-xs font-semibold text-white shadow-[0_8px_20px_rgba(54,85,143,0.22)] transition hover:-translate-y-0.5 hover:bg-[#2B4677] sm:px-5 sm:py-2.5 sm:text-sm"
                >
                  Sign up
                </Link>
              </>
            )}
          </nav>
        </header>

        {/* Fullscreen Hero Section */}
        <main className="my-auto grid w-full items-center gap-8 pt-6 pb-8 lg:grid-cols-[0.9fr_1.1fr] lg:gap-10 lg:py-6 xl:gap-14">
          <div className="flex min-h-[54dvh] flex-col items-center justify-center pt-6 text-center lg:block lg:min-h-0 lg:pt-0 lg:text-left">
            <h1
              className="auth-fade-up text-3xl leading-[1.08] font-extrabold tracking-tight text-[#2A1F3D] sm:text-5xl lg:text-[58px] xl:text-[64px]"
              style={{ animationDelay: "60ms" }}
            >
              Talk with your
              <br />
              people,{" "}
              <span className="text-[#D96832]">
                wherever
                <br />
                they are
              </span>
            </h1>

            <p
              className="auth-fade-up mx-auto mt-5 max-w-xl text-base leading-relaxed text-[#4B4656] sm:text-lg lg:mx-0"
              style={{ animationDelay: "160ms" }}
            >
              Private chats, voice notes and calls in one friendly place.
            </p>

            {/* Animated Typewriter Feature Line */}
            <div
              className="auth-fade-up mt-3 min-h-[28px] text-sm font-semibold text-[#36558F] sm:text-base"
              style={{ animationDelay: "240ms" }}
            >
              <TypewriterText phrases={HERO_TYPING_PHRASES} />
            </div>

            <div
              className="auth-fade-up mt-7 flex flex-wrap items-center justify-center gap-3 lg:justify-start"
              style={{ animationDelay: "320ms" }}
            >
              <Link
                href={signedIn ? "/chat" : "/signup"}
                className="inline-flex items-center justify-center rounded-full bg-[#36558F] px-8 py-3.5 text-sm font-semibold text-white shadow-[0_12px_26px_rgba(54,85,143,0.24)] transition hover:-translate-y-0.5 hover:bg-[#2B4677] active:scale-[0.98]"
              >
                {signedIn ? "Open Hiee! Chat" : "Create your account"}
              </Link>
            </div>
          </div>

          <div className="w-full">
            <HomeHeroIllustration />
          </div>
        </main>

        {/* Bottom Feature Cards */}
        <section
          aria-label="Hiee! features"
          className="grid w-full grid-cols-1 gap-3.5 pt-2 pb-1 md:grid-cols-3 lg:gap-6"
        >
          <div
            className="auth-fade-up rounded-[22px] bg-white p-6 shadow-[0_12px_28px_rgba(42,31,61,0.05)] transition duration-300 hover:-translate-y-1 hover:shadow-[0_16px_34px_rgba(42,31,61,0.08)]"
            style={{ animationDelay: "220ms" }}
          >
            <h2 className="text-lg font-extrabold tracking-tight text-[#2A1F3D]">
              Chat
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#4B4656]">
              Send messages, photos and files to friends in real time.
            </p>
          </div>

          <div
            className="auth-fade-up rounded-[22px] bg-[#E5E7C6] p-6 transition duration-300 hover:-translate-y-1 hover:shadow-[0_16px_34px_rgba(42,31,61,0.07)]"
            style={{ animationDelay: "320ms" }}
          >
            <h2 className="text-lg font-extrabold tracking-tight text-[#2A1F3D]">
              Voice &amp; Media
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#4B4656]">
              Record voice notes and capture camera photos instantly.
            </p>
          </div>

          <div
            className="auth-fade-up rounded-[22px] bg-[#EDD4CC] p-6 transition duration-300 hover:-translate-y-1 hover:shadow-[0_16px_34px_rgba(42,31,61,0.07)]"
            style={{ animationDelay: "420ms" }}
          >
            <h2 className="text-lg font-extrabold tracking-tight text-[#2A1F3D]">
              Calls
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#4B4656]">
              Switch to voice or video in one tap.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
