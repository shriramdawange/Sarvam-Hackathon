"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseServerClient, requireUser } from "@/lib/supabase/server";
import { accountSchema } from "@/lib/validation";
import type { ActionResult } from "@/lib/actions/transactions";

function revalidate() {
  revalidatePath("/overview");
  revalidatePath("/transactions");
  revalidatePath("/settings");
}

export async function createAccount(input: unknown): Promise<ActionResult> {
  const parsed = accountSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid" };
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const d = parsed.data;
  const { data, error } = await supabase
    .from("financial_accounts")
    .insert({
      user_id: user.id,
      name: d.name,
      type: d.type,
      institution: d.institution ?? null,
      account_number_last4: d.account_number_last4 ?? null,
      balance: d.balance,
      currency: "INR",
      is_active: d.is_active,
    })
    .select("*")
    .maybeSingle();
  if (error) return { ok: false, error: "Could not save this account. Please review the details and try again." };
  revalidate();
  return { ok: true, id: data?.id };
}

export async function updateAccount(id: string, input: unknown): Promise<ActionResult> {
  const parsed = accountSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid" };
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const d = parsed.data;
  const { error } = await supabase
    .from("financial_accounts")
    .update({
      name: d.name,
      type: d.type,
      institution: d.institution ?? null,
      account_number_last4: d.account_number_last4 ?? null,
      balance: d.balance,
      is_active: d.is_active,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("user_id", user.id);
  if (error) return { ok: false, error: "Could not save this account. Please review the details and try again." };
  revalidate();
  return { ok: true, id };
}

export async function deleteAccount(id: string): Promise<ActionResult> {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("financial_accounts")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);
  if (error) return { ok: false, error: "Could not save this account. Please review the details and try again." };
  revalidate();
  return { ok: true };
}
