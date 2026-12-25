import { describe, expect, it } from "vitest";
import type { User } from "@supabase/supabase-js";
import { isPlatformSuperAdmin } from "@/lib/auth/admin";

function user(appMetadata: Record<string, unknown>, userMetadata: Record<string, unknown> = {}): User {
  return {
    id: "00000000-0000-4000-8000-000000000001",
    app_metadata: appMetadata,
    user_metadata: userMetadata,
    aud: "authenticated",
    created_at: "2026-01-01T00:00:00.000Z",
  } as User;
}

describe("isPlatformSuperAdmin", () => {
  it("accepts only the trusted app_metadata role", () => {
    expect(isPlatformSuperAdmin(user({ role: "super_admin" }))).toBe(true);
  });

  it("does not trust user-editable user_metadata", () => {
    expect(isPlatformSuperAdmin(user({}, { role: "super_admin" }))).toBe(false);
  });

  it("rejects other roles and missing users", () => {
    expect(isPlatformSuperAdmin(user({ role: "admin" }))).toBe(false);
    expect(isPlatformSuperAdmin(null)).toBe(false);
  });
});
