import { redirect } from "next/navigation";
import { ResponsiveAuthLayout } from "@/components/responsive-auth-layout";
import { getCurrentUser } from "@/lib/auth/session";

interface AuthSessionGateProps {
  initialMode?: "signup" | "login" | "reset";
  searchParams?: Promise<{ mode?: string }>;
}

export async function AuthSessionGate({
  initialMode = "login",
  searchParams,
}: AuthSessionGateProps) {
  const [user, resolvedSearchParams] = await Promise.all([
    getCurrentUser(),
    searchParams ?? Promise.resolve(undefined),
  ]);

  if (user) {
    redirect("/chat");
  }

  const queryMode = resolvedSearchParams?.mode;
  const resolvedMode =
    queryMode === "login" || queryMode === "signup" || queryMode === "reset"
      ? queryMode
      : initialMode;

  return (
    <ResponsiveAuthLayout
      initialMode={resolvedMode}
      initialUser={null}
    />
  );
}
