import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import { handleAuthRouteError } from "@/lib/auth/http";
import { AuthFlowError } from "@/lib/auth/otp";
import { getCurrentUser } from "@/lib/auth/session";
import { createSignedMediaReadUrl } from "@/lib/chat/storage";

const LOCAL_UPLOAD_DIR = path.join(process.cwd(), "uploads", "chat");

const EXT_TO_MIME: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  avif: "image/avif",
  mp4: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
  ogg: "audio/ogg",
  m4a: "audio/mp4",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  aac: "audio/aac",
  pdf: "application/pdf",
  txt: "text/plain; charset=utf-8",
  zip: "application/zip",
};

export async function GET(
  request: Request,
  { params }: { params: Promise<{ filename: string }> }
) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      throw new AuthFlowError("Authentication required.", 401);
    }

    const { filename } = await params;
    if (!/^[a-zA-Z0-9_-]+\.[a-zA-Z0-9]{1,8}$/.test(filename)) {
      return NextResponse.json({ error: "Invalid file name." }, { status: 400 });
    }

    // Prefer Supabase Storage CDN signed URL (works on Vercel + full Range playback).
    const signedUrl = await createSignedMediaReadUrl(filename).catch(() => null);
    if (signedUrl) {
      return NextResponse.redirect(signedUrl, {
        status: 307,
        headers: {
          "Cache-Control": "private, max-age=300",
        },
      });
    }

    // Fallback for any pre-migration files on local disk.
    const fullPath = path.join(LOCAL_UPLOAD_DIR, filename);
    const fileStats = await stat(fullPath).catch(() => null);
    if (!fileStats || !fileStats.isFile()) {
      return NextResponse.json({ error: "Media not found." }, { status: 404 });
    }

    const ext = path.extname(filename).replace(/^\./, "").toLowerCase();
    const contentType = EXT_TO_MIME[ext] || "application/octet-stream";
    const totalSize = fileStats.size;
    const rangeHeader = request.headers.get("range");

    if (rangeHeader) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
      if (match) {
        const start = match[1] ? Number.parseInt(match[1], 10) : 0;
        const end = match[2]
          ? Math.min(Number.parseInt(match[2], 10), totalSize - 1)
          : totalSize - 1;

        if (start >= 0 && end >= start && start < totalSize) {
          const chunkSize = end - start + 1;
          const nodeStream = createReadStream(fullPath, { start, end });
          const webStream = Readable.toWeb(nodeStream) as ReadableStream;
          return new NextResponse(webStream, {
            status: 206,
            headers: {
              "Content-Type": contentType,
              "Content-Range": `bytes ${start}-${end}/${totalSize}`,
              "Accept-Ranges": "bytes",
              "Content-Length": String(chunkSize),
              "Cache-Control": "private, max-age=31536000, immutable",
            },
          });
        }
      }
    }

    const nodeStream = createReadStream(fullPath);
    const webStream = Readable.toWeb(nodeStream) as ReadableStream;
    return new NextResponse(webStream, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Accept-Ranges": "bytes",
        "Content-Length": String(totalSize),
        "Cache-Control": "private, max-age=31536000, immutable",
      },
    });
  } catch (err) {
    return handleAuthRouteError(err);
  }
}
