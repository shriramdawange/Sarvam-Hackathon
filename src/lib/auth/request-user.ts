import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { config } from "@/lib/config";
import { createSupabaseServerClient, getCurrentUser } from "@/lib/supabase/server";

export interface RequestContext {
  user: User;
  /** Client scoped to the caller. RLS applies to every query made through it. */
  supabase: SupabaseClient;
  via: "cookie" | "bearer";
}

/**
 * Resolves the caller for Route Handlers used by both the web app (cookie session)
 * and the Flutter companion (Supabase access token sent as `Authorization: Bearer`).
 * The bearer token is verified by Supabase Auth; it is never trusted on its own.
 */
/** 503 response for Route Handlers when Supabase is not configured yet. */
export function notConfiguredResponse() {
  return NextResponse.json({ error: "This service is temporarily unavailable. Please try again shortly." }, { status: 503 });
}

export async function getRequestContext(request: Request): Promise<RequestContext | null> {
  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(header);

  if (match) {
    const token = match[1].trim();
    const supabase = createClient(config.supabase.url, config.supabase.publishableKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data.user) return null;
    return { user: data.user, supabase, via: "bearer" };
  }

  const user = await getCurrentUser();
  if (!user) return null;
  const supabase = await createSupabaseServerClient();
  return { user, supabase, via: "cookie" };
}
