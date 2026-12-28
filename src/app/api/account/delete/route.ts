import { getRequestContext } from "@/lib/auth/request-user";
import { isSupabaseConfigured } from "@/lib/config";
import { handleAccountDeletion } from "@/lib/account/delete-account";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { checkRateLimit, RATE_LIMITS } from "@/lib/security/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/account/delete  body: { "confirm": "DELETE MY ACCOUNT" }
 * Deletes the caller's Supabase Auth user. Every user-owned table cascades from auth.users,
 * so the caller's data is removed in the same operation.
 */
export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return Response.json({ error: "Supabase is not configured on this server." }, { status: 503 });
  }

  return handleAccountDeletion(request, {
    getCaller: async (req) => {
      const ctx = await getRequestContext(req);
      return ctx ? { user: ctx.user, via: ctx.via, client: ctx.supabase } : null;
    },
    checkRateLimit: (caller) => checkRateLimit(caller.client, RATE_LIMITS.accountDelete),
    deleteAuthUser: async (userId) => {
      const admin = createSupabaseAdminClient();
      if (!admin) return { ok: false, reason: "not_configured" };
      const { error } = await admin.auth.admin.deleteUser(userId);
      return error ? { ok: false, reason: "failed" } : { ok: true };
    },
    endLocalSession: async (caller) => {
      await caller.client.auth.signOut({ scope: "local" }).catch(() => undefined);
    },
  });
}
