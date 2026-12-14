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
        <div className="grid min-h-screen w-full bg-[#FCE6CF] lg:grid-cols-2 lg:bg-white">
          <div className="min-h-screen bg-[#FCE6CF]" />
          <div className="hidden bg-white lg:block" />
        </div>
      }
    >
      <AuthSessionGate initialMode={initialMode} searchParams={searchParams} />
    </Suspense>
  );
}
