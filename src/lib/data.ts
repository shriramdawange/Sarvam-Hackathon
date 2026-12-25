import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { emptyDataset, type FinanceDataset } from "@/lib/finance";
import type {
  Budget,
  EmiSchedule,
  FinancialAccount,
  GoalContribution,
  Loan,
  LoanRepayment,
  Profile,
  RecurringPayment,
  SavingsGoal,
  Transaction,
  TransactionCategory,
} from "@/types/db";
import type { TransactionType } from "@/types/db";

/** Fetch the user profile, creating a default row on first access. */
export async function ensureProfile(userId: string, email?: string | null, fullName?: string | null) {
  const supabase = await createSupabaseServerClient();
  const { data: existing } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .maybeSingle();

  if (existing) return existing as Profile;

  const { data, error } = await supabase
    .from("profiles")
    .upsert(
      {
        id: userId,
        email: email ?? null,
        full_name: fullName ?? null,
        currency: "INR",
        locale: "en",
      },
      { onConflict: "id" },
    )
    .select("*")
    .maybeSingle();

  if (error) throw error;
  return data as Profile;
}

export async function getProfile(userId: string): Promise<Profile | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("profiles").select("*").eq("id", userId).maybeSingle();
  return (data as Profile) ?? null;
}

/** Window used by "all time" views. Future-dated records are included. */
export const ALL_TIME_START = new Date(2000, 0, 1);
export const ALL_TIME_END = new Date(2100, 11, 31, 23, 59, 59);

export interface TransactionFilters {
  type?: TransactionType | "all";
  categoryId?: string;
  accountId?: string;
  paymentMethod?: string;
  source?: string;
  search?: string;
  startDate?: string;
  endDate?: string;
  limit?: number;
  offset?: number;
}

export async function getTransactions(
  userId: string,
  filters: TransactionFilters = {},
): Promise<Transaction[]> {
  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from("transactions")
    .select("*")
    .eq("user_id", userId)
    .order("transaction_date", { ascending: false })
    .order("created_at", { ascending: false });

  if (filters.type && filters.type !== "all") query = query.eq("type", filters.type);
  if (filters.categoryId) query = query.eq("category_id", filters.categoryId);
  if (filters.accountId) query = query.eq("account_id", filters.accountId);
  if (filters.paymentMethod) query = query.eq("payment_method", filters.paymentMethod);
  if (filters.source) query = query.eq("source", filters.source);
  if (filters.startDate) query = query.gte("transaction_date", filters.startDate);
  if (filters.endDate) query = query.lte("transaction_date", `${filters.endDate}T23:59:59`);
  if (filters.search) {
    const term = filters.search.replace(/[%_]/g, "");
    query = query.or(
      `description.ilike.%${term}%,merchant.ilike.%${term}%,notes.ilike.%${term}%`,
    );
  }
  if (filters.limit) query = query.limit(filters.limit);
  if (filters.offset) query = query.range(filters.offset, filters.offset + (filters.limit ?? 50) - 1);

  const { data, error } = await query;
  if (error) throw error;
  return (data as Transaction[]) ?? [];
}

export async function countTransactions(userId: string, filters: TransactionFilters = {}) {
  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from("transactions")
    .select("*", { count: "exact", head: true })
    .eq("user_id", userId);

  if (filters.type && filters.type !== "all") query = query.eq("type", filters.type);
  if (filters.categoryId) query = query.eq("category_id", filters.categoryId);
  if (filters.accountId) query = query.eq("account_id", filters.accountId);
  if (filters.paymentMethod) query = query.eq("payment_method", filters.paymentMethod);
  if (filters.source) query = query.eq("source", filters.source);
  if (filters.startDate) query = query.gte("transaction_date", filters.startDate);
  if (filters.endDate) query = query.lte("transaction_date", `${filters.endDate}T23:59:59`);
  if (filters.search) {
    const term = filters.search.replace(/[%_]/g, "");
    query = query.or(
      `description.ilike.%${term}%,merchant.ilike.%${term}%,notes.ilike.%${term}%`,
    );
  }

  const { count, error } = await query;
  if (error) throw error;
  return count ?? 0;
}

/**
 * Load the complete dataset used by the dashboard and the AI tools.
 * All queries run in parallel and are scoped by RLS to the authenticated user.
 */
/** Loads the dataset with the caller's own client (cookie session or bearer token). RLS applies. */
export async function getFinanceDatasetWith(
  supabase: SupabaseClient,
  userId: string,
  start: Date,
  end: Date,
): Promise<FinanceDataset> {
  const startDate = start.toISOString();
  const endDate = end.toISOString();

  const [
    transactionsRes,
    accountsRes,
    categoriesRes,
    loansRes,
    repaymentsRes,
    emisRes,
    recurringRes,
    budgetsRes,
    goalsRes,
    contributionsRes,
  ] = await Promise.all([
    supabase.from("transactions").select("*").eq("user_id", userId),
    supabase.from("financial_accounts").select("*").eq("user_id", userId),
    supabase
      .from("transaction_categories")
      .select("*")
      .or(`user_id.eq.${userId},user_id.is.null`),
    supabase.from("loans").select("*").eq("user_id", userId),
    supabase.from("loan_repayments").select("*").eq("user_id", userId),
    supabase.from("emi_schedules").select("*").eq("user_id", userId),
    supabase.from("recurring_payments").select("*").eq("user_id", userId),
    supabase.from("budgets").select("*").eq("user_id", userId),
    supabase.from("savings_goals").select("*").eq("user_id", userId),
    supabase.from("goal_contributions").select("*").eq("user_id", userId),
  ]);

  const dataset = emptyDataset(start, end);
  dataset.transactions = (transactionsRes.data as Transaction[]) ?? [];
  dataset.accounts = (accountsRes.data as FinancialAccount[]) ?? [];
  dataset.categories = (categoriesRes.data as TransactionCategory[]) ?? [];
  dataset.loans = (loansRes.data as Loan[]) ?? [];
  dataset.loanRepayments = (repaymentsRes.data as LoanRepayment[]) ?? [];
  dataset.emiSchedules = (emisRes.data as EmiSchedule[]) ?? [];
  dataset.recurringPayments = (recurringRes.data as RecurringPayment[]) ?? [];
  dataset.budgets = (budgetsRes.data as Budget[]) ?? [];
  dataset.goals = (goalsRes.data as SavingsGoal[]) ?? [];
  dataset.goalContributions = (contributionsRes.data as GoalContribution[]) ?? [];

  // Restrict transactions to the requested window once, so every derived metric agrees.
  dataset.transactions = dataset.transactions.filter((t) => {
    const d = new Date(t.transaction_date);
    return d >= start && d <= new Date(end.getFullYear(), end.getMonth(), end.getDate(), 23, 59, 59, 999);
  });
  void startDate;
  void endDate;

  return dataset;
}

/** Dataset for the signed-in web user (cookie session). */
export async function getFinanceDataset(userId: string, start: Date, end: Date): Promise<FinanceDataset> {
  const supabase = await createSupabaseServerClient();
  return getFinanceDatasetWith(supabase, userId, start, end);
}

/** System + user categories, with system categories first. */
export async function getCategories(userId: string) {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("transaction_categories")
    .select("*")
    .or(`user_id.eq.${userId},user_id.is.null`)
    .order("is_system", { ascending: false })
    .order("name", { ascending: true });
  if (error) throw error;
  return (data as TransactionCategory[]) ?? [];
}

export async function getAccounts(userId: string) {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("financial_accounts")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data as FinancialAccount[]) ?? [];
}
