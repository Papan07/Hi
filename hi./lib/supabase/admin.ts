import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const globalForSupabaseAdmin = globalThis as unknown as {
  __hieeSupabaseAdmin?: SupabaseClient;
};

/**
 * Returns a shared privileged Supabase server client using the secret key.
 * Never import this file in Client Components.
 */
export function createAdminClient(): SupabaseClient {
  if (globalForSupabaseAdmin.__hieeSupabaseAdmin) {
    return globalForSupabaseAdmin.__hieeSupabaseAdmin;
  }

  const supabaseUrl =
    process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseSecretKey = process.env.SUPABASE_SECRET_KEY;

  if (!supabaseUrl || !supabaseSecretKey) {
    throw new Error(
      "Missing SUPABASE_URL or SUPABASE_SECRET_KEY environment variables"
    );
  }

  const client = createClient(supabaseUrl, supabaseSecretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  globalForSupabaseAdmin.__hieeSupabaseAdmin = client;
  return client;
}
