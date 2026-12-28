import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { config } from "@/lib/config";

/**
 * Service-role Supabase client. It bypasses Row Level Security.
 *
 * Only Route Handlers that have already authenticated the caller may use it, and only for
 * operations that cannot be done with the caller's own session (currently: deleting the
 * Supabase Auth user during account deletion). Never import this module from a Client Component.
 *
 * The key is read from SUPABASE_SERVICE_ROLE_KEY on the server. It is never prefixed with
 * NEXT_PUBLIC_ and never appears in the client bundle.
 */
export function createSupabaseAdminClient(): SupabaseClient | null {
  if (typeof window !== "undefined") {
    throw new Error("Service-role client must not run in the browser.");
  }
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  if (!config.supabase.url || !serviceRoleKey) return null;
  return createClient(config.supabase.url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
