import { Suspense } from "react";
import { redirect } from "next/navigation";
import { HomeLanding } from "@/components/home-landing";
import { getCurrentUser } from "@/lib/auth/session";

async function HomeSessionGate() {
  const user = await getCurrentUser();
  if (user) {
    redirect("/chat");
  }
  return <HomeLanding signedIn={false} />;
}

export default function Home() {
  return (
    <Suspense fallback={<HomeLanding signedIn={false} />}>
      <HomeSessionGate />
    </Suspense>
  );
}
