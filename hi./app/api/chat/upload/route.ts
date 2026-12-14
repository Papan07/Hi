import crypto from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { handleAuthRouteError } from "@/lib/auth/http";
import { AuthFlowError } from "@/lib/auth/otp";
import { getCurrentUser } from "@/lib/auth/session";

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MB
const UPLOAD_DIR = path.join(process.cwd(), "uploads", "chat");

export type ChatAttachmentKind = "image" | "video" | "audio" | "file";

const MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
  "audio/webm": "webm",
  "audio/ogg": "ogg",
  "audio/mp4": "m4a",
  "audio/mpeg": "mp3",
  "audio/wav": "wav",
  "audio/aac": "aac",
  "application/pdf": "pdf",
  "text/plain": "txt",
  "application/zip": "zip",
};

function inferAttachmentKind(mime: string, ext: string): ChatAttachmentKind {
  if (mime.startsWith("image/") || /^(jpg|jpeg|png|webp|gif|avif)$/i.test(ext)) {
    return "image";
  }
  if (mime.startsWith("video/") || /^(mp4|webm|mov|m4v)$/i.test(ext)) {
    // Disambiguate audio/webm from video/webm using mime first.
    if (mime.startsWith("audio/")) return "audio";
    return "video";
  }
  if (mime.startsWith("audio/") || /^(ogg|mp3|wav|m4a|aac)$/i.test(ext)) {
    return "audio";
  }
  return "file";
}

function resolveExtension(fileName: string, mimeType: string): string {
  const normalizedMime = mimeType.split(";")[0].trim().toLowerCase();
  if (MIME_TO_EXT[normalizedMime]) {
    return MIME_TO_EXT[normalizedMime];
  }
  const extFromName = path.extname(fileName).replace(/^\./, "").toLowerCase();
  if (/^[a-z0-9]{1,8}$/.test(extFromName)) {
    return extFromName;
  }
  return "bin";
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
      throw new AuthFlowError("Please select a file to upload.", 400);
    }

    if (fileEntry.size === 0) {
      throw new AuthFlowError("Uploaded file is empty.", 400);
    }

    if (fileEntry.size > MAX_UPLOAD_BYTES) {
      throw new AuthFlowError("File is too large (maximum 25 MB).", 400);
    }

    const durationRaw = formData.get("duration");
    const parsedDuration =
      typeof durationRaw === "string" && /^\d+$/.test(durationRaw.trim())
        ? Math.min(3600, Math.max(0, Number.parseInt(durationRaw.trim(), 10)))
        : null;

    const kindOverrideRaw = formData.get("kind");
    const ext = resolveExtension(fileEntry.name || "", fileEntry.type || "");
    const inferredKind = inferAttachmentKind(
      (fileEntry.type || "").toLowerCase(),
      ext
    );
    const kind: ChatAttachmentKind =
      kindOverrideRaw === "audio" ||
      kindOverrideRaw === "image" ||
      kindOverrideRaw === "video" ||
      kindOverrideRaw === "file"
        ? kindOverrideRaw
        : inferredKind;

    const safeFilename = `${crypto.randomUUID()}.${ext}`;
    await mkdir(UPLOAD_DIR, { recursive: true });

    const buffer = Buffer.from(await fileEntry.arrayBuffer());
    await writeFile(path.join(UPLOAD_DIR, safeFilename), buffer);

    const fallbackName =
      kind === "audio"
        ? "voice-note.webm"
        : kind === "image"
          ? `photo.${ext}`
          : kind === "video"
            ? `video.${ext}`
            : `attachment.${ext}`;

    const label = (fileEntry.name || fallbackName).trim().slice(0, 120);

    return NextResponse.json(
      {
        url: `/api/chat/media/${safeFilename}`,
        type: kind,
        label,
        duration: parsedDuration,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleAuthRouteError(err);
  }
}
