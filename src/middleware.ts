import { type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";
import { buildContentSecurityPolicy, generateNonce } from "@/lib/security/csp";
import { config as appConfig } from "@/lib/config";

/**
 * Every HTML response gets a fresh CSP nonce. Next.js reads the Content-Security-Policy request
 * header and applies the nonce to its own inline scripts, so no unsafe-inline script is allowed.
 */
export async function middleware(request: NextRequest) {
  const nonce = generateNonce();
  const csp = buildContentSecurityPolicy({
    nonce,
    supabaseUrl: appConfig.supabase.url,
    isDevelopment: process.env.NODE_ENV !== "production",
  });

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("content-security-policy", csp);

  const response = await updateSession(request, requestHeaders);
  response.headers.set("content-security-policy", csp);
  return response;
}

export const config = {
  matcher: [
    /*
     * Run on everything except Next.js internals and static assets so that
     * protected routes are enforced without blocking static file delivery.
     */
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
