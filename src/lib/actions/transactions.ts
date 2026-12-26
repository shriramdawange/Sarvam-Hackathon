"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseServerClient, requireUser } from "@/lib/supabase/server";
import { transactionSchema, type TransactionInput } from "@/lib/validation";
import { fingerprint } from "@/lib/utils";
import type { Transaction } from "@/types/db";

function revalidate() {
  revalidatePath("/overview");
  revalidatePath("/transactions");
  revalidatePath("/income");
  revalidatePath("/expenses");
  revalidatePath("/analytics");
  revalidatePath("/assistant");
}

export type ActionResult = { ok: true; id?: string } | { ok: false; error: string };

export async function createTransaction(input: unknown): Promise<ActionResult> {
  const parsed = transactionSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();

  const data = parsed.data;
  const fp = fingerprint([
    user.id,
    data.type,
    data.amount,
    data.transaction_date,
    data.account_id ?? "",
    data.merchant ?? "",
    data.description ?? "",
    data.source,
  ]);

  const { data: row, error } = await supabase
    .from("transactions")
    .insert({
      user_id: user.id,
      account_id: data.account_id ?? null,
      category_id: data.category_id ?? null,
      type: data.type,
      amount: data.amount,
      currency: "INR",
      transaction_date: data.transaction_date,
      occurred_at: new Date().toISOString(),
      payment_method: data.payment_method ?? null,
      merchant: data.merchant ?? null,
      description: data.description ?? null,
      notes: data.notes ?? null,
      source: data.source,
      fingerprint: fp,
      loan_id: data.loan_id ?? null,
      excluded_from_spending: data.excluded_from_spending,
      is_refund: data.is_refund,
      is_recurring: data.is_recurring,
      status: data.status,
    })
    .select("*")
    .maybeSingle();

  if (error) return { ok: false, error: "Could not save this transaction. Please review the details and try again." };
  revalidate();
  return { ok: true, id: row?.id };
}

export async function updateTransaction(
  id: string,
  input: unknown,
): Promise<ActionResult> {
  const parsed = transactionSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const data = parsed.data;

  const { error } = await supabase
    .from("transactions")
    .update({
      account_id: data.account_id ?? null,
      category_id: data.category_id ?? null,
      type: data.type,
      amount: data.amount,
      transaction_date: data.transaction_date,
      payment_method: data.payment_method ?? null,
      merchant: data.merchant ?? null,
      description: data.description ?? null,
      notes: data.notes ?? null,
      source: data.source,
      loan_id: data.loan_id ?? null,
      excluded_from_spending: data.excluded_from_spending,
      is_refund: data.is_refund,
      is_recurring: data.is_recurring,
      status: data.status,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) return { ok: false, error: "Could not save this transaction. Please review the details and try again." };
  revalidate();
  return { ok: true, id };
}

export async function deleteTransaction(id: string): Promise<ActionResult> {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("transactions")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);
  if (error) return { ok: false, error: "Could not save this transaction. Please review the details and try again." };
  revalidate();
  return { ok: true };
}

/** Bulk insert used by the CSV/XLSX importer. Runs in a single transaction. */
export async function bulkInsertTransactions(
  rows: unknown[],
  importBatchId?: string | null,
): Promise<ActionResult> {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();

  const valid: TransactionInput[] = [];
  for (const r of rows) {
    const parsed = transactionSchema.safeParse(r);
    if (parsed.success) valid.push(parsed.data);
  }

  if (valid.length === 0) return { ok: false, error: "No valid rows to import" };

  const payload = valid.map((data) => ({
    user_id: user.id,
    account_id: data.account_id ?? null,
    category_id: data.category_id ?? null,
    type: data.type,
    amount: data.amount,
    currency: "INR",
    transaction_date: data.transaction_date,
    occurred_at: new Date().toISOString(),
    payment_method: data.payment_method ?? null,
    merchant: data.merchant ?? null,
    description: data.description ?? null,
    notes: data.notes ?? null,
    source: data.source,
    fingerprint: fingerprint([
      user.id,
      data.type,
      data.amount,
      data.transaction_date,
      data.account_id ?? "",
      data.merchant ?? "",
      data.description ?? "",
      data.source,
    ]),
    import_batch_id: importBatchId ?? null,
    excluded_from_spending: data.excluded_from_spending,
    is_refund: data.is_refund,
    status: data.status,
  }));

  const { error } = await supabase.from("transactions").insert(payload);
  if (error) return { ok: false, error: "Could not save this transaction. Please review the details and try again." };
  revalidate();
  return { ok: true, id: undefined };
}

export async function getTransaction(id: string): Promise<Transaction | null> {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("transactions")
    .select("*")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();
  return (data as Transaction) ?? null;
}
