import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Initial SSR online hint; live online/offline presence is synced
 * in the browser via Supabase Realtime Presence (`hi:presence`).
 */
export function isUserOnline(_userId: string): boolean {
  void _userId;
  return false;
}

/**
 * Sends a real-time broadcast event to a user's personal Supabase Realtime
 * channel (`user:<userId>`) over REST (`httpSend`) so it works reliably inside
 * Vercel Serverless Functions without keeping WebSocket connections open.
 */
export async function emitToUser(
  userId: string,
  event: string,
  payload: unknown
): Promise<void> {
  try {
    const supabase = createAdminClient();
    const channel = supabase.channel(`user:${userId}`);
    try {
      await channel.httpSend(event, payload);
    } finally {
      await supabase.removeChannel(channel);
    }
  } catch (err) {
    console.warn(`[realtime] Failed to broadcast ${event} to ${userId}:`, err);
  }
}
