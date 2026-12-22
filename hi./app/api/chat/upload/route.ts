import crypto from "node:crypto";
import path from "node:path";
import { NextResponse } from "next/server";
import { handleAuthRouteError } from "@/lib/auth/http";
import { AuthFlowError } from "@/lib/auth/otp";
import { getCurrentUser } from "@/lib/auth/session";
import {
  createSignedMediaUpload,
  uploadBufferToMediaBucket,
} from "@/lib/chat/storage";
import { resolveMimeForExtension } from "@/lib/chat/media-types";

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MB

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
    if (mime.startsWith("audio/")) return "audio";
    return "video";
  }
  if (mime.startsWith("audio/") || /^(ogg|mp3|wav|m4a|aac)$/i.test(ext)) {
    return "audio";
  }
  return "file";
}

function resolveExtension(fileName: string, mimeType: string): string {
  // Always honor an explicit valid file extension first so containers like
  // .apk, .docx, .xlsx, .csv, or .md aren't overwritten by generic MIME types.
  const extFromName = path.extname(fileName).replace(/^\./, "").toLowerCase();
  if (/^[a-z0-9]{1,8}$/.test(extFromName)) {
    return extFromName;
  }
  const normalizedMime = mimeType.split(";")[0].trim().toLowerCase();
  if (MIME_TO_EXT[normalizedMime]) {
    return MIME_TO_EXT[normalizedMime];
  }
  return "bin";
}

function normalizeKind(
  kindOverride: unknown,
  mimeType: string,
  ext: string
): ChatAttachmentKind {
  if (
    kindOverride === "audio" ||
    kindOverride === "image" ||
    kindOverride === "video" ||
    kindOverride === "file"
  ) {
    return kindOverride;
  }
  return inferAttachmentKind(mimeType.toLowerCase(), ext);
}

function defaultLabelForKind(kind: ChatAttachmentKind, ext: string): string {
  if (kind === "audio") return `voice-note.${ext}`;
  if (kind === "image") return `photo.${ext}`;
  if (kind === "video") return `video.${ext}`;
  return `attachment.${ext}`;
}

export async function POST(request: Request) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      throw new AuthFlowError("Authentication required.", 401);
    }

    const contentType = request.headers.get("content-type") || "";

    // Signed upload URL flow (bypasses Vercel 4.5 MB serverless body limit)
    if (contentType.includes("application/json")) {
      const body = (await request.json().catch(() => null)) as {
        fileName?: unknown;
        mimeType?: unknown;
        fileSize?: unknown;
        kind?: unknown;
        duration?: unknown;
      } | null;

      const rawName = typeof body?.fileName === "string" ? body.fileName : "";
      const rawMime = typeof body?.mimeType === "string" ? body.mimeType : "";
      const fileSize =
        typeof body?.fileSize === "number" && Number.isFinite(body.fileSize)
          ? body.fileSize
          : 0;

      if (fileSize <= 0) {
        throw new AuthFlowError("Uploaded file is empty.", 400);
      }
      if (fileSize > MAX_UPLOAD_BYTES) {
        throw new AuthFlowError("File is too large (maximum 25 MB).", 400);
      }

      const parsedDuration =
        typeof body?.duration === "number" && Number.isFinite(body.duration)
          ? Math.min(3600, Math.max(0, Math.round(body.duration)))
          : null;

      const ext = resolveExtension(rawName, rawMime);
      const kind = normalizeKind(body?.kind, rawMime, ext);
      const resolvedMime = resolveMimeForExtension(ext, rawMime);
      const safeFilename = `${crypto.randomUUID()}.${ext}`;
      const signed = await createSignedMediaUpload(safeFilename);
      const label = (rawName || defaultLabelForKind(kind, ext))
        .trim()
        .slice(0, 120);

      return NextResponse.json(
        {
          signedUrl: signed.signedUrl,
          token: signed.token,
          path: signed.path,
          url: `/api/chat/media/${safeFilename}`,
          type: kind,
          label,
          duration: parsedDuration,
          size: fileSize,
          mimeType: resolvedMime,
        },
        { status: 201 }
      );
    }

    // Multipart fallback for small files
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

    const ext = resolveExtension(fileEntry.name || "", fileEntry.type || "");
    const kind = normalizeKind(formData.get("kind"), fileEntry.type || "", ext);
    const safeFilename = `${crypto.randomUUID()}.${ext}`;
    const buffer = Buffer.from(await fileEntry.arrayBuffer());
    const mime = resolveMimeForExtension(ext, fileEntry.type || "");

    await uploadBufferToMediaBucket(safeFilename, buffer, mime);

    const label = (fileEntry.name || defaultLabelForKind(kind, ext))
      .trim()
      .slice(0, 120);

    return NextResponse.json(
      {
        url: `/api/chat/media/${safeFilename}`,
        type: kind,
        label,
        duration: parsedDuration,
        size: fileEntry.size,
        mimeType: mime,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleAuthRouteError(err);
  }
}
