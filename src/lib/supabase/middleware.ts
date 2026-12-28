import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";
import { config } from "@/lib/config";

/**
 * Refreshes the Supabase session on every mutating request and redirects
 * unauthenticated visitors away from protected application routes.
 */
export async function updateSession(request: NextRequest, requestHeaders: Headers = request.headers) {
  let response = NextResponse.next({ request: { headers: requestHeaders } });

  if (!config.supabase.url || !config.supabase.publishableKey) {
    return response;
  }

  const supabase = createServerClient(
    config.supabase.url,
    config.supabase.publishableKey,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
          cookiesToSet.forEach(({ name, value }: { name: string; value: string }) => request.cookies.set(name, value));
          response = NextResponse.next({ request: { headers: requestHeaders } });
          cookiesToSet.forEach(({ name, value, options }: { name: string; value: string; options: CookieOptions }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;
  const isAuthRoute = ["/login", "/register", "/forgot-password"].some((p) =>
    pathname.startsWith(p),
  );
  const isPublicRoute =
    pathname === "/" ||
    pathname.startsWith("/api/") ||
    pathname.startsWith("/_next") ||
    pathname.startsWith("/favicon") ||
    pathname.includes(".");

  if (!user && !isAuthRoute && !isPublicRoute && pathname !== "/auth/callback") {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (user && isAuthRoute) {
    return NextResponse.redirect(new URL("/overview", request.url));
  }

  return response;
}
