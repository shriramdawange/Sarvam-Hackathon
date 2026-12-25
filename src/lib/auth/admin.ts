import type { User } from "@supabase/supabase-js";

/**
 * Authorization is based only on Supabase Auth app_metadata, which users cannot
 * change through the normal user.update() endpoint. Never use user_metadata here.
 * The claim must be provisioned by a trusted server/admin process outside the client.
 */
export function isPlatformSuperAdmin(user: User | null | undefined): boolean {
  return user?.app_metadata?.role === "super_admin";
}
