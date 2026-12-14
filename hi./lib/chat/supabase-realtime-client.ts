import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Broadcasts a real-time event from the browser to a peer's Supabase
 * Realtime channel (`user:<userId>`) over REST (`httpSend`) without requiring
 * an extra persistent subscription per peer.
 */
export async function sendUserBroadcast(
  supabase: SupabaseClient | null,
  targetUserId: string,
  event: string,
  payload: Record<string, unknown>
): Promise<void> {
  if (!supabase || !targetUserId) return;
  const channel = supabase.channel(`user:${targetUserId}`);
  try {
    await channel.httpSend(event, payload);
  } catch {
    // Ignore transient broadcast failures.
  } finally {
    await supabase.removeChannel(channel);
  }
}
