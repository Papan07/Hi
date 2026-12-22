import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { resolveAvatarUrl } from "@/lib/chat/avatar-server";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ user: null });
  }
  const avatarUrl = await resolveAvatarUrl(user.id);
  return NextResponse.json({ user: { ...user, avatarUrl } });
}
