import type { RateLimitDecision } from "@/lib/security/rate-limit";

/**
 * Full account deletion: the Supabase Auth user and, through ON DELETE CASCADE on every
 * user-owned table, all of that user's rows. Pure logic with injected dependencies so that
 * the authorization and CSRF rules can be tested without a live project.
 */

export const ACCOUNT_DELETE_CONFIRMATION = "DELETE MY ACCOUNT";

export interface AuthenticatedCaller<TClient = unknown> {
  user: { id: string };
  via: "cookie" | "bearer";
  /** The caller-scoped client. RLS applies to anything done through it. */
  client: TClient;
}

export interface AccountDeletionDeps<TClient = unknown> {
  /** Resolve the caller from the request (cookie or bearer). Null when unauthenticated. */
  getCaller(request: Request): Promise<AuthenticatedCaller<TClient> | null>;
  /** Consume one unit of the caller's deletion quota. */
  checkRateLimit(caller: AuthenticatedCaller<TClient>): Promise<RateLimitDecision>;
  /** Delete the Auth user with the service-role key. Returns "not_configured" when no key is set. */
  deleteAuthUser(userId: string): Promise<{ ok: true } | { ok: false; reason: "not_configured" | "failed" }>;
  /** Clear the caller's local session cookies. Errors are ignored. */
  endLocalSession(caller: AuthenticatedCaller<TClient>): Promise<void>;
}

export function isSameOriginRequest(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    return origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

function json(status: number, body: Record<string, unknown>, headers?: Record<string, string>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });
}

export async function handleAccountDeletion<TClient>(
  request: Request,
  deps: AccountDeletionDeps<TClient>,
): Promise<Response> {
  if (request.method !== "POST") return json(405, { error: "Method not allowed" }, { Allow: "POST" });

  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    return json(415, { error: "Send the confirmation as JSON." });
  }

  const caller = await deps.getCaller(request);
  if (!caller) return json(401, { error: "Unauthenticated" });

  // Cookies are sent automatically by browsers, so a cookie-authenticated request from another
  // site could delete the account without the user's intent. Require a matching Origin header.
  // Bearer tokens are not ambient credentials, so they do not need this check.
  if (caller.via === "cookie" && !isSameOriginRequest(request)) {
    return json(403, { error: "Cross-site account deletion is not allowed." });
  }

  const body = (await request.json().catch(() => null)) as { confirm?: unknown } | null;
  if (!body || body.confirm !== ACCOUNT_DELETE_CONFIRMATION) {
    return json(400, { error: `Type ${ACCOUNT_DELETE_CONFIRMATION} to confirm.` });
  }

  const limit = await deps.checkRateLimit(caller);
  if (limit.status === "unavailable") {
    return json(503, { error: "The service is temporarily unavailable. Please try again shortly." });
  }
  if (limit.status === "limited") {
    return json(
      429,
      { error: "Too many deletion attempts. Please try again later." },
      { "Retry-After": String(limit.retryAfterSeconds) },
    );
  }

  const result = await deps.deleteAuthUser(caller.user.id);
  if (!result.ok) {
    if (result.reason === "not_configured") {
      return json(503, { error: "Account deletion is not configured on this server." });
    }
    // Do not echo provider details: they can include identifiers.
    return json(500, { error: "Account deletion failed. Please try again or contact support." });
  }

  await deps.endLocalSession(caller);
  return json(200, { ok: true });
}
