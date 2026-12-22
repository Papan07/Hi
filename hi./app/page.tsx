import { Suspense } from "react";
import { HomeLanding } from "@/components/home-landing";
import { getCurrentUser } from "@/lib/auth/session";

async function HomeSessionGate() {
  const user = await getCurrentUser();
  return <HomeLanding signedIn={Boolean(user)} />;
}

export default function Home() {
  return (
    <Suspense fallback={<HomeLanding signedIn={false} />}>
      <HomeSessionGate />
    </Suspense>
  );
}
