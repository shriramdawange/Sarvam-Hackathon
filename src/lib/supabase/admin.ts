import "server-only";

import { createClient } from "@supabase/supabase-js";
import { config } from "@/lib/config";

/**
 * Privileged Supabase client for server-only platform metering and audit RPCs.
 * Never import this module into a Client Component or expose its key to clients.
 * Normal customer data access must continue to use the caller-scoped RLS client.
 */
export function createSupabaseAdminClient() {
  const secretKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!config.supabase.url || !secretKey) {
    throw new Error("Server-side Supabase service credentials are not configured.");
  }

  return createClient(config.supabase.url, secretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
    global: {
      headers: { "X-Client-Info": "dark-platform-server" },
    },
  });
}
