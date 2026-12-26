import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { safeRedirectPath } from "@/lib/security/redirects";
import { config } from "@/lib/config";

/**
 * Handles the Supabase auth redirect (email confirmation / OAuth callback).
 * The code is exchanged for a session, then the user is sent into the app.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const origin = new URL(config.app.url).origin;
  const code = searchParams.get("code");
  const next = safeRedirectPath(searchParams.get("next"), "/overview");

  if (code) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(new URL(next, origin));
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth_callback_failed`);
}
