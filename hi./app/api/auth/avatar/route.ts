import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { handleAuthRouteError } from "@/lib/auth/http";
import { AuthFlowError } from "@/lib/auth/otp";
import { getCurrentUser } from "@/lib/auth/session";
import {
  broadcastAvatarUpdate,
  buildAvatarUrl,
  getAvatarFilename,
  resolveAvatarUrl,
} from "@/lib/chat/avatar-server";
import {
  CHAT_MEDIA_BUCKET,
  removeMediaObject,
  uploadBufferToMediaBucket,
} from "@/lib/chat/storage";
import { createAdminClient } from "@/lib/supabase/admin";

const MAX_AVATAR_BYTES = 8 * 1024 * 1024;
const LOCAL_UPLOAD_DIR = path.join(process.cwd(), "uploads", "chat");

async function readAvatarBytes(filename: string): Promise<Buffer | null> {
  try {
    const admin = createAdminClient();
    const { data, error } = await admin.storage
      .from(CHAT_MEDIA_BUCKET)
      .download(`chat/${filename}`);
    if (!error && data) {
      return Buffer.from(await data.arrayBuffer());
    }
  } catch {
    // Fall back to local disk below if Supabase Storage is unavailable.
  }

  try {
    const localPath = path.join(LOCAL_UPLOAD_DIR, filename);
    return await readFile(localPath);
  } catch {
    return null;
  }
}

export async function GET(request: Request) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      throw new AuthFlowError("Authentication required.", 401);
    }

    const url = new URL(request.url);
    const requestedId = url.searchParams.get("userId")?.trim() || currentUser.id;
    if (!/^[a-zA-Z0-9_-]{4,64}$/.test(requestedId)) {
      throw new AuthFlowError("Invalid user id.", 400);
    }

    const filename = getAvatarFilename(requestedId);
    const isRaw = url.searchParams.get("raw") === "1";

    if (isRaw) {
      const bytes = await readAvatarBytes(filename);
      if (!bytes) {
        return NextResponse.json(
          { error: "Profile photo not found." },
          { status: 404 }
        );
      }
      const hasVersion = Boolean(url.searchParams.get("v"));
      return new NextResponse(new Uint8Array(bytes), {
        status: 200,
        headers: {
          "Content-Type": "image/jpeg",
          "Cache-Control": hasVersion ? "private, max-age=300" : "private, no-store",
        },
      });
    }

    const avatarUrl = await resolveAvatarUrl(requestedId);
    return NextResponse.json({
      avatarUrl,
    });
  } catch (err) {
    return handleAuthRouteError(err);
  }
}

export async function POST(request: Request) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      throw new AuthFlowError("Authentication required.", 401);
    }

    const formData = await request.formData();
    const fileEntry = formData.get("file");
    if (!(fileEntry instanceof File)) {
      throw new AuthFlowError("Please select a photo to upload.", 400);
    }
    if (fileEntry.size === 0) {
      throw new AuthFlowError("Selected photo is empty.", 400);
    }
    if (fileEntry.size > MAX_AVATAR_BYTES) {
      throw new AuthFlowError("Profile photo must be 8 MB or less.", 400);
    }
    if (!fileEntry.type.startsWith("image/")) {
      throw new AuthFlowError("Only image files are supported.", 400);
    }

    const filename = getAvatarFilename(currentUser.id);
    const buffer = Buffer.from(await fileEntry.arrayBuffer());
    const mime = fileEntry.type.split(";")[0].trim() || "image/jpeg";

    try {
      await uploadBufferToMediaBucket(filename, buffer, mime);
    } catch {
      await mkdir(LOCAL_UPLOAD_DIR, { recursive: true });
      await writeFile(path.join(LOCAL_UPLOAD_DIR, filename), buffer);
    }

    const avatarUrl = buildAvatarUrl(currentUser.id);
    await broadcastAvatarUpdate(currentUser.id, avatarUrl);

    return NextResponse.json({
      ok: true,
      avatarUrl,
    });
  } catch (err) {
    return handleAuthRouteError(err);
  }
}

export async function DELETE() {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      throw new AuthFlowError("Authentication required.", 401);
    }

    const filename = getAvatarFilename(currentUser.id);
    await removeMediaObject(`/api/chat/media/${filename}`);
    await broadcastAvatarUpdate(currentUser.id, null);

    return NextResponse.json({ ok: true, avatarUrl: null });
  } catch (err) {
    return handleAuthRouteError(err);
  }
}
