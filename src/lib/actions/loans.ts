"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseServerClient, requireUser } from "@/lib/supabase/server";
import { loanRepaymentSchema, loanSchema } from "@/lib/validation";
import { fingerprint } from "@/lib/utils";
import { loanCashDirection } from "@/lib/finance";
import type { ActionResult } from "@/lib/actions/transactions";

function revalidate() {
  revalidatePath("/overview");
  revalidatePath("/loans");
  revalidatePath("/transactions");
  revalidatePath("/assistant");
}

export async function createLoan(input: unknown): Promise<ActionResult> {
  const parsed = loanSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid" };
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const d = parsed.data;

  const { data, error } = await supabase
    .from("loans")
    .insert({
      user_id: user.id,
      kind: d.kind,
      counterparty_name: d.counterparty_name,
      counterparty_contact: d.counterparty_contact ?? null,
      principal: d.principal,
      interest_rate: d.interest_rate,
      interest_type: d.interest_type,
      outstanding: d.principal,
      borrowed_date: d.borrowed_date,
      due_date: d.due_date ?? null,
      status: d.status,
      notes: d.notes ?? null,
    })
    .select("*")
    .maybeSingle();

  if (error) return { ok: false, error: "Could not complete this loan update. Please review the details and try again." };

  // Record the cash movement so the consolidated cash position reflects it, without
  // polluting earned income or spending.
  if (data) {
    await supabase.from("transactions").insert({
      user_id: user.id,
      type: loanCashDirection(d.kind, "disbursal"),
      amount: d.principal,
      currency: "INR",
      transaction_date: d.borrowed_date,
      occurred_at: new Date().toISOString(),
      payment_method: "bank_transfer",
      merchant: d.counterparty_name,
      description:
        d.kind === "borrowed"
          ? `Loan received from ${d.counterparty_name}`
          : `Money lent to ${d.counterparty_name}`,
      notes: d.notes ?? null,
      source: "manual",
      fingerprint: fingerprint([user.id, "loan", d.kind, d.principal, d.borrowed_date, d.counterparty_name]),
      loan_id: data.id,
      excluded_from_spending: true,
      status: "posted",
    });
  }

  revalidate();
  return { ok: true, id: data?.id };
}

export async function updateLoan(id: string, input: unknown): Promise<ActionResult> {
  const parsed = loanSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid" };
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const d = parsed.data;
  const { error } = await supabase
    .from("loans")
    .update({
      kind: d.kind,
      counterparty_name: d.counterparty_name,
      counterparty_contact: d.counterparty_contact ?? null,
      principal: d.principal,
      interest_rate: d.interest_rate,
      interest_type: d.interest_type,
      borrowed_date: d.borrowed_date,
      due_date: d.due_date ?? null,
      status: d.status,
      notes: d.notes ?? null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("user_id", user.id);
  if (error) return { ok: false, error: "Could not complete this loan update. Please review the details and try again." };
  revalidate();
  return { ok: true, id };
}

export async function deleteLoan(id: string): Promise<ActionResult> {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("loans").delete().eq("id", id).eq("user_id", user.id);
  if (error) return { ok: false, error: "Could not complete this loan update. Please review the details and try again." };
  revalidate();
  return { ok: true };
}

export async function recordLoanRepayment(input: unknown): Promise<ActionResult> {
  const parsed = loanRepaymentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid" };
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const d = parsed.data;

  const { data: loan } = await supabase
    .from("loans")
    .select("*")
    .eq("id", d.loan_id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!loan) return { ok: false, error: "Loan not found" };

  const { data: repayment, error } = await supabase
    .from("loan_repayments")
    .insert({
      loan_id: d.loan_id,
      user_id: user.id,
      amount: d.amount,
      principal_portion: d.principal_portion ?? null,
      interest_portion: d.interest_portion ?? null,
      paid_date: d.paid_date,
      payment_method: d.payment_method ?? null,
      notes: d.notes ?? null,
    })
    .select("*")
    .maybeSingle();
  if (error) return { ok: false, error: "Could not complete this loan update. Please review the details and try again." };

  const newOutstanding = Math.max((loan.outstanding ?? 0) - d.amount, 0);
  await supabase
    .from("loans")
    .update({
      outstanding: newOutstanding,
      status: newOutstanding <= 0 ? "settled" : loan.status,
      updated_at: new Date().toISOString(),
    })
    .eq("id", loan.id)
    .eq("user_id", user.id);

  // Repayment moves cash but is NOT consumption spending or earned income.
  await supabase.from("transactions").insert({
    user_id: user.id,
    type: loanCashDirection(loan.kind, "repayment"),
    amount: d.amount,
    currency: "INR",
    transaction_date: d.paid_date,
    occurred_at: new Date().toISOString(),
    payment_method: d.payment_method ?? null,
    merchant: loan.counterparty_name,
    description: `Repayment · ${loan.counterparty_name}`,
    notes: d.notes ?? null,
    source: "manual",
    fingerprint: fingerprint([user.id, "repayment", d.loan_id, d.amount, d.paid_date]),
    loan_id: loan.id,
    excluded_from_spending: true,
    status: "posted",
  });

  revalidate();
  return { ok: true, id: repayment?.id };
}
