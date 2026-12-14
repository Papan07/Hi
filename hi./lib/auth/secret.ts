/**
 * Returns the HMAC signing secret for OTP hashes and session cookies.
 */
export function getAuthSecret(): string {
  const secret = process.env.AUTH_SECRET || process.env.SUPABASE_SECRET_KEY;

  if (!secret) {
    throw new Error("Missing AUTH_SECRET environment variable");
  }

  return secret;
}
