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

  const queryMode = resolvedSearchParams?.mode;
  const resolvedMode =
    queryMode === "login" || queryMode === "signup" || queryMode === "reset"
      ? queryMode
      : initialMode;

  return (
    <ResponsiveAuthLayout
      initialMode={resolvedMode}
      initialUser={
        user
          ? {
              id: user.id,
              username: user.username,
              name: user.name,
              email: user.email,
              phoneNumber: user.phoneNumber,
            }
          : null
      }
    />
  );
}
