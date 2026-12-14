import { AuthPageShell } from "@/components/auth-page-shell";

export default function AuthPage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string }>;
}) {
  return <AuthPageShell initialMode="signup" searchParams={searchParams} />;
}
