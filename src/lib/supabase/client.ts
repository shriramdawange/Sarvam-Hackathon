"use client";

import { createBrowserClient } from "@supabase/ssr";
import { config } from "@/lib/config";

/**
 * Browser-side Supabase client. Uses the publishable key only — the service
 * role key must never reach the client bundle.
 */
export function createSupabaseBrowserClient() {
  return createBrowserClient(config.supabase.url, config.supabase.publishableKey, {
    auth: {
      flowType: "pkce",
      detectSessionInUrl: true,
      persistSession: true,
      autoRefreshToken: true,
    },
  });
}
