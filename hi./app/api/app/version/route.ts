import { NextResponse } from "next/server";
import { CURRENT_APP_VERSION } from "@/lib/app-version";

export async function GET() {
  const latestVersion =
    process.env.NEXT_PUBLIC_LATEST_APP_VERSION?.trim() || CURRENT_APP_VERSION;
  const latestBuildId =
    process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ||
    process.env.VERCEL_DEPLOYMENT_ID ||
    latestVersion;
  const updateUrl =
    process.env.NEXT_PUBLIC_APP_UPDATE_URL?.trim() || null;

  return NextResponse.json(
    {
      latestVersion,
      latestBuildId,
      updateUrl,
      checkedAt: new Date().toISOString(),
    },
    {
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    }
  );
}
