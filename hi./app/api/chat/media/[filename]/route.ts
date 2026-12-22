import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import { handleAuthRouteError } from "@/lib/auth/http";
import { AuthFlowError } from "@/lib/auth/otp";
import { getCurrentUser } from "@/lib/auth/session";
import {
  isSafeInlineExtension,
  resolveMimeForExtension,
  sanitizeDownloadFilename,
} from "@/lib/chat/media-types";
import { createSignedMediaReadUrl } from "@/lib/chat/storage";

const LOCAL_UPLOAD_DIR = path.join(process.cwd(), "uploads", "chat");

function buildContentDisposition(
  dispositionType: "attachment" | "inline",
  fileName: string
): string {
  const asciiFallback = fileName.replace(/[^\x20-\x7E]/g, "_").replace(/"/g, "'");
  const encoded = encodeURIComponent(fileName);
  return `${dispositionType}; filename="${asciiFallback}"; filename*=UTF-8''${encoded}`;
}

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

    const url = new URL(request.url);
    const wantsDownload = url.searchParams.get("download") === "1";
    const wantsInline = url.searchParams.get("inline") === "1";
    const ext = path.extname(filename).replace(/^\./, "").toLowerCase();
    const safeName = sanitizeDownloadFilename(
      url.searchParams.get("name"),
      ext || undefined
    );

    // Prefer Supabase Storage CDN signed URL (works on Vercel + full Range playback).
    const signedUrl = await createSignedMediaReadUrl(
      filename,
      wantsDownload ? { download: safeName } : undefined
    ).catch(() => null);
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

    const contentType = resolveMimeForExtension(ext);
    const totalSize = fileStats.size;
    const rangeHeader = request.headers.get("range");
    const allowInline = wantsInline && isSafeInlineExtension(ext);
    const dispositionHeader = wantsDownload
      ? buildContentDisposition("attachment", safeName)
      : wantsInline
        ? buildContentDisposition(allowInline ? "inline" : "attachment", safeName)
        : !isSafeInlineExtension(ext)
          ? buildContentDisposition("attachment", safeName)
          : undefined;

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
              "X-Content-Type-Options": "nosniff",
              "Cache-Control": "private, max-age=31536000, immutable",
            },
          });
        }
      }
    }

    const nodeStream = createReadStream(fullPath);
    const webStream = Readable.toWeb(nodeStream) as ReadableStream;
    const headers: Record<string, string> = {
      "Content-Type": contentType,
      "Accept-Ranges": "bytes",
      "Content-Length": String(totalSize),
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=31536000, immutable",
    };
    if (dispositionHeader) {
      headers["Content-Disposition"] = dispositionHeader;
    }

    return new NextResponse(webStream, {
      status: 200,
      headers,
    });
  } catch (err) {
    return handleAuthRouteError(err);
  }
}
