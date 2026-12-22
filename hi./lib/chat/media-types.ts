export const EXT_TO_MIME: Record<string, string> = {
  // Images
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  avif: "image/avif",
  svg: "image/svg+xml",
  // Videos
  mp4: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
  m4v: "video/x-m4v",
  // Audio
  ogg: "audio/ogg",
  m4a: "audio/mp4",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  aac: "audio/aac",
  // Documents & Packages
  pdf: "application/pdf",
  apk: "application/vnd.android.package-archive",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  odt: "application/vnd.oasis.opendocument.text",
  ods: "application/vnd.oasis.opendocument.spreadsheet",
  odp: "application/vnd.oasis.opendocument.presentation",
  rtf: "application/rtf",
  txt: "text/plain; charset=utf-8",
  csv: "text/csv; charset=utf-8",
  md: "text/markdown; charset=utf-8",
  log: "text/plain; charset=utf-8",
  json: "application/json",
  xml: "application/xml",
  zip: "application/zip",
  rar: "application/vnd.rar",
  "7z": "application/x-7z-compressed",
  tar: "application/x-tar",
  gz: "application/gzip",
};

const TEXT_PREVIEWABLE_EXTS = new Set(["txt", "csv", "md", "log", "json", "xml"]);

const SAFE_INLINE_EXTS = new Set([
  "jpg",
  "jpeg",
  "png",
  "webp",
  "gif",
  "avif",
  "mp4",
  "webm",
  "mov",
  "m4v",
  "ogg",
  "m4a",
  "mp3",
  "wav",
  "aac",
  "pdf",
  "txt",
  "csv",
  "md",
  "log",
  "json",
]);

export function getFileExtension(
  fileName?: string | null,
  fallbackUrl?: string | null
): string {
  const candidates = [fileName, fallbackUrl];
  for (const raw of candidates) {
    if (!raw) continue;
    const clean = raw.split("?")[0].split("#")[0].trim();
    const lastDot = clean.lastIndexOf(".");
    if (lastDot > 0 && lastDot < clean.length - 1) {
      const ext = clean.slice(lastDot + 1).toLowerCase();
      if (/^[a-z0-9]{1,8}$/.test(ext)) {
        return ext;
      }
    }
  }
  return "";
}

export function resolveMimeForExtension(
  ext: string,
  fallbackMime?: string | null
): string {
  const normalizedExt = ext.toLowerCase();
  if (normalizedExt && EXT_TO_MIME[normalizedExt]) {
    return EXT_TO_MIME[normalizedExt];
  }
  const cleanFallback = fallbackMime?.split(";")[0].trim().toLowerCase();
  if (cleanFallback && cleanFallback !== "application/octet-stream") {
    return cleanFallback;
  }
  return "application/octet-stream";
}

export function sanitizeDownloadFilename(
  rawName?: string | null,
  fallbackExt?: string
): string {
  const cleaned = (rawName ?? "")
    .replace(/[\r\n\t\0]/g, " ")
    .replace(/[/\\:*?"<>|]/g, "_")
    .trim()
    .slice(0, 120);

  if (!cleaned) {
    return fallbackExt ? `document.${fallbackExt}` : "document";
  }

  if (fallbackExt) {
    const existingExt = getFileExtension(cleaned);
    if (!existingExt) {
      return `${cleaned}.${fallbackExt}`;
    }
  }

  return cleaned;
}

export function formatFileSize(bytes?: number | null): string | null {
  if (typeof bytes !== "number" || !Number.isFinite(bytes) || bytes <= 0) {
    return null;
  }
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function isTextPreviewableDocument(ext: string): boolean {
  return TEXT_PREVIEWABLE_EXTS.has(ext.toLowerCase());
}

export function isBrowserPreviewableDocument(ext: string): boolean {
  const lower = ext.toLowerCase();
  return lower === "pdf" || TEXT_PREVIEWABLE_EXTS.has(lower);
}

export function isSafeInlineExtension(ext: string): boolean {
  return SAFE_INLINE_EXTS.has(ext.toLowerCase());
}

export function describeFileType(ext: string): string {
  const upper = ext.toUpperCase();
  switch (ext.toLowerCase()) {
    case "pdf":
      return "PDF Document";
    case "apk":
      return "Android Package (APK)";
    case "doc":
    case "docx":
      return "Word Document";
    case "xls":
    case "xlsx":
      return "Excel Spreadsheet";
    case "ppt":
    case "pptx":
      return "PowerPoint Presentation";
    case "txt":
      return "Plain Text File";
    case "csv":
      return "CSV Spreadsheet";
    case "md":
      return "Markdown Document";
    case "json":
      return "JSON File";
    case "zip":
    case "rar":
    case "7z":
    case "tar":
    case "gz":
      return `${upper} Archive`;
    default:
      return upper ? `${upper} File` : "Document";
  }
}
