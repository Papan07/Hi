import { unlink } from "node:fs/promises";
import path from "node:path";
import { createAdminClient } from "@/lib/supabase/admin";

export const CHAT_MEDIA_BUCKET = "chat-media";
const LOCAL_UPLOAD_DIR = path.join(process.cwd(), "uploads", "chat");

let bucketInitialized = false;

export async function ensureChatMediaBucket(): Promise<void> {
  if (bucketInitialized) return;
  const admin = createAdminClient();
  const { data } = await admin.storage.getBucket(CHAT_MEDIA_BUCKET);

  if (!data) {
    const { error } = await admin.storage.createBucket(CHAT_MEDIA_BUCKET, {
      public: false,
      fileSizeLimit: 25 * 1024 * 1024,
    });
    if (
      error &&
      !error.message.toLowerCase().includes("already exists") &&
      !error.message.toLowerCase().includes("duplicate")
    ) {
      throw new Error(`Could not initialize Supabase Storage bucket: ${error.message}`);
    }
  }

  bucketInitialized = true;
}

export async function createSignedMediaUpload(safeFilename: string) {
  await ensureChatMediaBucket();
  const admin = createAdminClient();
  const objectPath = `chat/${safeFilename}`;
  const { data, error } = await admin.storage
    .from(CHAT_MEDIA_BUCKET)
    .createSignedUploadUrl(objectPath, { upsert: true });

  if (error || !data) {
    throw new Error(
      error?.message || "Could not create signed Supabase upload URL."
    );
  }

  return data;
}

export async function uploadBufferToMediaBucket(
  safeFilename: string,
  buffer: Buffer,
  contentType: string
) {
  await ensureChatMediaBucket();
  const admin = createAdminClient();
  const objectPath = `chat/${safeFilename}`;
  const { error } = await admin.storage
    .from(CHAT_MEDIA_BUCKET)
    .upload(objectPath, buffer, {
      contentType,
      upsert: true,
    });

  if (error) {
    throw new Error(`Failed to upload media: ${error.message}`);
  }
}

export async function createSignedMediaReadUrl(
  filename: string,
  options?: { download?: string | boolean }
): Promise<string | null> {
  const admin = createAdminClient();
  const { data, error } = await admin.storage
    .from(CHAT_MEDIA_BUCKET)
    .createSignedUrl(
      `chat/${filename}`,
      3600,
      options?.download ? { download: options.download } : undefined
    );

  if (error || !data?.signedUrl) {
    return null;
  }
  return data.signedUrl;
}

export async function removeMediaObject(
  attachmentUrl: string | null
): Promise<void> {
  if (!attachmentUrl || !attachmentUrl.startsWith("/api/chat/media/")) {
    return;
  }
  const filename = attachmentUrl.slice("/api/chat/media/".length);
  if (!/^[a-zA-Z0-9_-]+\.[a-zA-Z0-9]{1,8}$/.test(filename)) {
    return;
  }

  try {
    const admin = createAdminClient();
    await admin.storage.from(CHAT_MEDIA_BUCKET).remove([`chat/${filename}`]);
  } catch {
    // Ignore cleanup errors if object doesn't exist in bucket.
  }

  // Clean up any pre-migration local disk file if present.
  await unlink(path.join(LOCAL_UPLOAD_DIR, filename)).catch(() => {});
}
