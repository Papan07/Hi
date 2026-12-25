import { existsSync } from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { CURRENT_APP_VERSION, LATEST_APK_VERSION } from "@/lib/app-version";

export async function GET() {
  const latestApkVersion =
    process.env.NEXT_PUBLIC_LATEST_APK_VERSION?.trim() ||
    process.env.NEXT_PUBLIC_LATEST_APP_VERSION?.trim() ||
    LATEST_APK_VERSION;
  const latestVersion =
    process.env.NEXT_PUBLIC_LATEST_APP_VERSION?.trim() || latestApkVersion;
  const latestBuildId =
    process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ||
    process.env.VERCEL_DEPLOYMENT_ID ||
    CURRENT_APP_VERSION;
  const hasBundledApk = existsSync(
    path.join(process.cwd(), "public", "downloads", "hiee-latest.apk")
  );
  const updateUrl =
    process.env.NEXT_PUBLIC_APP_UPDATE_URL?.trim() ||
    (hasBundledApk ? "/downloads/hiee-latest.apk" : null);

  return NextResponse.json(
    {
      latestVersion,
      latestApkVersion,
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
