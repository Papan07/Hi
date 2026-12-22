import { stat } from "node:fs/promises";
import path from "node:path";
import { prisma } from "@/lib/prisma";
import { emitToUser } from "@/lib/chat/realtime";
import { CHAT_MEDIA_BUCKET } from "@/lib/chat/storage";
import { createAdminClient } from "@/lib/supabase/admin";

const LOCAL_UPLOAD_DIR = path.join(process.cwd(), "uploads", "chat");
const AVATAR_FILENAME_REGEX = /^avatar-([a-zA-Z0-9_-]{4,64})\.jpg$/;
const AVATAR_CACHE_TTL_MS = 60_000;

const globalForAvatarCache = globalThis as unknown as {
  __hieeAvatarVersions?: Map<string, string>;
  __hieeAvatarCachedAt?: number;
};

async function getCachedSupabaseAvatarVersions(): Promise<Map<string, string>> {
  const now = Date.now();
  if (
    globalForAvatarCache.__hieeAvatarVersions &&
    globalForAvatarCache.__hieeAvatarCachedAt &&
    now - globalForAvatarCache.__hieeAvatarCachedAt < AVATAR_CACHE_TTL_MS
  ) {
    return new Map(globalForAvatarCache.__hieeAvatarVersions);
  }

  const freshVersions = new Map<string, string>();
  let fetched = false;

  try {
    const admin = createAdminClient();
    const listPromise = (async () => {
      let offset = 0;
      const pageSize = 1000;

      while (true) {
        const { data, error } = await admin.storage
          .from(CHAT_MEDIA_BUCKET)
          .list("chat", {
            limit: pageSize,
            offset,
            search: "avatar-",
          });

        if (error || !data || data.length === 0) {
          if (!error) fetched = true;
          break;
        }

        fetched = true;
        for (const item of data) {
          const match = AVATAR_FILENAME_REGEX.exec(item.name);
          if (!match) continue;
          const uid = match[1];
          if (!freshVersions.has(uid)) {
            const ts = Date.parse(item.updated_at || item.created_at || "");
            freshVersions.set(
              uid,
              Number.isFinite(ts) && ts > 0 ? String(ts) : "1"
            );
          }
        }

        if (data.length < pageSize) {
          break;
        }
        offset += pageSize;
      }
    })();

    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([
      listPromise,
      new Promise<void>((resolve) => {
        timeoutId = setTimeout(resolve, 2000);
      }),
    ]).finally(() => {
      if (timeoutId) clearTimeout(timeoutId);
    });
  } catch {
    // Fall back to local disk checks below if Supabase Storage is unavailable.
  }

  if (fetched) {
    globalForAvatarCache.__hieeAvatarVersions = freshVersions;
    globalForAvatarCache.__hieeAvatarCachedAt = Date.now();
    return new Map(freshVersions);
  }

  return globalForAvatarCache.__hieeAvatarVersions
    ? new Map(globalForAvatarCache.__hieeAvatarVersions)
    : freshVersions;
}

export function getAvatarFilename(userId: string): string {
  return `avatar-${userId}.jpg`;
}

export function buildAvatarUrl(userId: string, version?: string | number): string {
  const v = version !== undefined ? String(version) : String(Date.now());
  return `/api/auth/avatar?raw=1&userId=${encodeURIComponent(userId)}&v=${encodeURIComponent(v)}`;
}

/**
 * Resolves profile photo URLs for a batch of user IDs from Supabase Storage
 * (falling back to local disk uploads). Uses file modification timestamps so
 * URLs remain stable until the user updates their photo.
 */
export async function resolveAvatarUrls(
  userIds: string[]
): Promise<Map<string, string | null>> {
  const uniqueIds = Array.from(
    new Set(userIds.filter((id) => /^[a-zA-Z0-9_-]{4,64}$/.test(id)))
  );
  const result = new Map<string, string | null>();
  if (uniqueIds.length === 0) {
    return result;
  }

  const versionByUserId = await getCachedSupabaseAvatarVersions();

  const missingIds = uniqueIds.filter((id) => !versionByUserId.has(id));
  if (missingIds.length > 0) {
    const localChecks = await Promise.all(
      missingIds.map(async (id) => {
        const localStat = await stat(
          path.join(LOCAL_UPLOAD_DIR, getAvatarFilename(id))
        ).catch(() => null);
        return { id, localStat };
      })
    );

    for (const { id, localStat } of localChecks) {
      if (localStat?.isFile()) {
        const mtime = Math.floor(localStat.mtimeMs);
        versionByUserId.set(id, mtime > 0 ? String(mtime) : "1");
      }
    }
  }

  for (const id of uniqueIds) {
    const version = versionByUserId.get(id);
    result.set(id, version ? buildAvatarUrl(id, version) : null);
  }

  return result;
}

export async function resolveAvatarUrl(userId: string): Promise<string | null> {
  const map = await resolveAvatarUrls([userId]);
  return map.get(userId) ?? null;
}

/**
 * Broadcasts a user's updated profile photo URL to all conversation peers
 * (and the user's other active sessions) so avatars update in real time.
 */
export async function broadcastAvatarUpdate(
  userId: string,
  avatarUrl: string | null
): Promise<void> {
  if (globalForAvatarCache.__hieeAvatarVersions) {
    if (avatarUrl) {
      globalForAvatarCache.__hieeAvatarVersions.set(userId, String(Date.now()));
    } else {
      globalForAvatarCache.__hieeAvatarVersions.delete(userId);
    }
  }
  try {
    const conversations = await prisma.conversation.findMany({
      where: {
        OR: [{ userAId: userId }, { userBId: userId }],
      },
      select: { userAId: true, userBId: true },
    });

    const targetIds = new Set<string>([userId]);
    for (const conv of conversations) {
      if (conv.userAId !== userId) targetIds.add(conv.userAId);
      if (conv.userBId !== userId) targetIds.add(conv.userBId);
    }

    await Promise.all(
      Array.from(targetIds).map((targetId) =>
        emitToUser(targetId, "user:avatar-updated", {
          userId,
          avatarUrl,
        })
      )
    );
  } catch {
    // Non-fatal: peers still receive updated URLs on next thread/directory fetch.
  }
}
