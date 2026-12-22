import { Suspense } from "react";
import { AuthSessionGate } from "@/components/auth-session-gate";

interface AuthPageShellProps {
  initialMode: "login" | "signup" | "reset";
  searchParams?: Promise<{ mode?: string }>;
}

export function AuthPageShell({
  initialMode,
  searchParams,
}: AuthPageShellProps) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen w-full items-center justify-center bg-[#EEF0FB] px-8 py-10">
          <div className="flex w-full max-w-[1320px] items-center justify-center gap-10">
            <div className="hidden h-[480px] w-[58%] max-w-[760px] lg:block" />
            <div className="h-[590px] w-full max-w-[450px] rounded-[28px] bg-white/80 shadow-[0_24px_64px_rgba(42,31,61,0.18)]" />
          </div>
        </div>
      }
    >
      <AuthSessionGate initialMode={initialMode} searchParams={searchParams} />
    </Suspense>
  );
}
