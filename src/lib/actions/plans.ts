"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseServerClient, requireUser } from "@/lib/supabase/server";
import {
  budgetSchema,
  emiSchema,
  goalContributionSchema,
  recurringPaymentSchema,
  savingsGoalSchema,
} from "@/lib/validation";
import type { ActionResult } from "@/lib/actions/transactions";

function revalidate() {
  revalidatePath("/overview");
  revalidatePath("/emis");
  revalidatePath("/budgets");
  revalidatePath("/goals");
  revalidatePath("/assistant");
  revalidatePath("/analytics");
}

/* ------------------------------- EMI schedules ---------------------------- */

export async function createEmi(input: unknown): Promise<ActionResult> {
  const parsed = emiSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid" };
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const d = parsed.data;
  const { data, error } = await supabase
    .from("emi_schedules")
    .insert({
      user_id: user.id,
      loan_id: d.loan_id ?? null,
      name: d.name,
      type: d.type,
      amount: d.amount,
      currency: "INR",
      frequency: d.frequency,
      start_date: d.start_date,
      end_date: d.end_date ?? null,
      next_due_date: d.next_due_date ?? d.start_date,
      day_of_month: d.day_of_month ?? null,
      autopay: d.autopay,
      status: d.status,
      notes: d.notes ?? null,
    })
    .select("*")
    .maybeSingle();
  if (error) return { ok: false, error: "Could not save this change. Please review the details and try again." };
  revalidate();
  return { ok: true, id: data?.id };
}

export async function updateEmi(id: string, input: unknown): Promise<ActionResult> {
  const parsed = emiSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid" };
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const d = parsed.data;
  const { error } = await supabase
    .from("emi_schedules")
    .update({
      loan_id: d.loan_id ?? null,
      name: d.name,
      type: d.type,
      amount: d.amount,
      frequency: d.frequency,
      start_date: d.start_date,
      end_date: d.end_date ?? null,
      next_due_date: d.next_due_date ?? d.start_date,
      day_of_month: d.day_of_month ?? null,
      autopay: d.autopay,
      status: d.status,
      notes: d.notes ?? null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("user_id", user.id);
  if (error) return { ok: false, error: "Could not save this change. Please review the details and try again." };
  revalidate();
  return { ok: true, id };
}

export async function deleteEmi(id: string): Promise<ActionResult> {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("emi_schedules").delete().eq("id", id).eq("user_id", user.id);
  if (error) return { ok: false, error: "Could not save this change. Please review the details and try again." };
  revalidate();
  return { ok: true };
}

/* ---------------------------- Recurring payments -------------------------- */

export async function createRecurringPayment(input: unknown): Promise<ActionResult> {
  const parsed = recurringPaymentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid" };
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const d = parsed.data;
  const { data, error } = await supabase
    .from("recurring_payments")
    .insert({
      user_id: user.id,
      name: d.name,
      category: d.category ?? null,
      amount: d.amount,
      currency: "INR",
      frequency: d.frequency,
      next_due_date: d.next_due_date ?? null,
      day_of_month: d.day_of_month ?? null,
      last_paid_date: d.last_paid_date ?? null,
      autopay: d.autopay,
      status: d.status,
      notes: d.notes ?? null,
    })
    .select("*")
    .maybeSingle();
  if (error) return { ok: false, error: "Could not save this change. Please review the details and try again." };
  revalidate();
  return { ok: true, id: data?.id };
}

export async function updateRecurringPayment(id: string, input: unknown): Promise<ActionResult> {
  const parsed = recurringPaymentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid" };
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const d = parsed.data;
  const { error } = await supabase
    .from("recurring_payments")
    .update({
      name: d.name,
      category: d.category ?? null,
      amount: d.amount,
      frequency: d.frequency,
      next_due_date: d.next_due_date ?? null,
      day_of_month: d.day_of_month ?? null,
      last_paid_date: d.last_paid_date ?? null,
      autopay: d.autopay,
      status: d.status,
      notes: d.notes ?? null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("user_id", user.id);
  if (error) return { ok: false, error: "Could not save this change. Please review the details and try again." };
  revalidate();
  return { ok: true, id };
}

export async function deleteRecurringPayment(id: string): Promise<ActionResult> {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("recurring_payments")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);
  if (error) return { ok: false, error: "Could not save this change. Please review the details and try again." };
  revalidate();
  return { ok: true };
}

/* --------------------------------- Budgets -------------------------------- */

export async function createBudget(input: unknown): Promise<ActionResult> {
  const parsed = budgetSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid" };
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const d = parsed.data;
  const { data, error } = await supabase
    .from("budgets")
    .upsert(
      {
        user_id: user.id,
        category_id: d.category_id ?? null,
        period: d.period,
        year: d.year,
        month: d.period === "monthly" ? (d.month ?? new Date().getMonth() + 1) : null,
        limit_amount: d.limit_amount,
      },
      {
        onConflict: "budgets_user_id_category_id_period_year_month_key",
      },
    )
    .select("*")
    .maybeSingle();
  if (error) return { ok: false, error: "Could not save this change. Please review the details and try again." };
  revalidate();
  return { ok: true, id: data?.id };
}

export async function deleteBudget(id: string): Promise<ActionResult> {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("budgets").delete().eq("id", id).eq("user_id", user.id);
  if (error) return { ok: false, error: "Could not save this change. Please review the details and try again." };
  revalidate();
  return { ok: true };
}

/* ------------------------------ Savings goals ----------------------------- */

export async function createSavingsGoal(input: unknown): Promise<ActionResult> {
  const parsed = savingsGoalSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid" };
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const d = parsed.data;
  const { data, error } = await supabase
    .from("savings_goals")
    .insert({
      user_id: user.id,
      name: d.name,
      target_amount: d.target_amount,
      saved_amount: d.saved_amount,
      currency: "INR",
      target_date: d.target_date ?? null,
      priority: d.priority,
      status: d.status,
      notes: d.notes ?? null,
    })
    .select("*")
    .maybeSingle();
  if (error) return { ok: false, error: "Could not save this change. Please review the details and try again." };
  revalidate();
  return { ok: true, id: data?.id };
}

export async function updateSavingsGoal(id: string, input: unknown): Promise<ActionResult> {
  const parsed = savingsGoalSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid" };
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const d = parsed.data;
  const { error } = await supabase
    .from("savings_goals")
    .update({
      name: d.name,
      target_amount: d.target_amount,
      saved_amount: d.saved_amount,
      target_date: d.target_date ?? null,
      priority: d.priority,
      status: d.status,
      notes: d.notes ?? null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("user_id", user.id);
  if (error) return { ok: false, error: "Could not save this change. Please review the details and try again." };
  revalidate();
  return { ok: true, id };
}

export async function deleteSavingsGoal(id: string): Promise<ActionResult> {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("savings_goals")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);
  if (error) return { ok: false, error: "Could not save this change. Please review the details and try again." };
  revalidate();
  return { ok: true };
}

export async function contributeToGoal(input: unknown): Promise<ActionResult> {
  const parsed = goalContributionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid" };
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const d = parsed.data;

  const { data: goal } = await supabase
    .from("savings_goals")
    .select("*")
    .eq("id", d.goal_id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!goal) return { ok: false, error: "Goal not found" };

  const { error } = await supabase.from("goal_contributions").insert({
    goal_id: d.goal_id,
    user_id: user.id,
    amount: d.amount,
    contributed_date: d.contributed_date,
    notes: d.notes ?? null,
  });
  if (error) return { ok: false, error: "Could not save this change. Please review the details and try again." };

  const saved = Math.max((goal.saved_amount ?? 0) + d.amount, 0);
  await supabase
    .from("savings_goals")
    .update({
      saved_amount: saved,
      status: saved >= goal.target_amount ? "achieved" : goal.status,
      updated_at: new Date().toISOString(),
    })
    .eq("id", goal.id)
    .eq("user_id", user.id);

  revalidate();
  return { ok: true };
}
