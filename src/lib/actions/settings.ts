"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseServerClient, requireUser } from "@/lib/supabase/server";
import { z } from "zod";
import type { ActionResult } from "@/lib/actions/transactions";
import type { UserConsent } from "@/types/db";

const profileSchema = z.object({
  full_name: z.string().trim().max(120).optional().nullable(),
  monthly_budget: z.coerce.number().min(0).max(100_000_000).optional().nullable(),
  locale: z.enum(["en", "hi", "mr"]).default("en"),
});

export async function updateProfile(input: unknown): Promise<ActionResult> {
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid profile" };
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("profiles")
    .update({
      full_name: parsed.data.full_name || null,
      monthly_budget: parsed.data.monthly_budget ?? null,
      locale: parsed.data.locale,
    })
    .eq("id", user.id);
  if (error) return { ok: false, error: "Could not save your profile. Please try again." };
  revalidatePath("/settings");
  revalidatePath("/overview");
  return { ok: true };
}

const CONSENT_SCOPES = ["sms_alerts", "email_alerts", "statement_import", "ai_processing"] as const;

/** Explicit, revocable consent records for each data-ingestion channel. */
export async function setConsent(
  source: string,
  scope: (typeof CONSENT_SCOPES)[number],
  granted: boolean,
): Promise<ActionResult> {
  if (!(CONSENT_SCOPES as readonly string[]).includes(scope)) return { ok: false, error: "Unknown consent scope" };
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const now = new Date().toISOString();
  const { error } = await supabase.from("user_consents").upsert(
    {
      user_id: user.id,
      source: source.slice(0, 40),
      scope,
      granted,
      granted_at: granted ? now : null,
      revoked_at: granted ? null : now,
    },
    { onConflict: "user_id,source,scope" },
  );
  if (error) return { ok: false, error: "Could not update consent." };
  revalidatePath("/settings");
  return { ok: true };
}

export async function getConsents(): Promise<UserConsent[]> {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("user_consents").select("*").eq("user_id", user.id);
  return (data as UserConsent[]) ?? [];
}
