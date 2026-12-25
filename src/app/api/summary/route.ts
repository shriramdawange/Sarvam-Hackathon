import { isSupabaseConfigured } from "@/lib/config";
import { NextResponse } from "next/server";
import { getRequestContext, notConfiguredResponse } from "@/lib/auth/request-user";
import { getFinanceDatasetWith, ALL_TIME_START, ALL_TIME_END } from "@/lib/data";
import {
  computeFinancialSummary,
  budgetStatus,
  emiMetrics,
  generateInsights,
  goalProgress,
  expensesByCategory,
} from "@/lib/finance";
import { resolvePeriod } from "@/lib/period";

export const dynamic = "force-dynamic";

/**
 * Dashboard figures for any client (web or mobile). Uses the same finance engine as
 * the web dashboard, so both surfaces always show identical numbers.
 */
export async function GET(request: Request) {
  if (!isSupabaseConfigured()) return notConfiguredResponse();
  const ctx = await getRequestContext(request);
  if (!ctx) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });

  const url = new URL(request.url);
  const requested = url.searchParams.get("period") ?? "month";
  const period =
    requested === "all"
      ? { kind: "all" as const, start: ALL_TIME_START, end: ALL_TIME_END, label: "All time" }
      : resolvePeriod({ period: requested });

  const ds = await getFinanceDatasetWith(ctx.supabase, ctx.user.id, period.start, period.end);
  const summary = computeFinancialSummary(ds);
  const obligations = emiMetrics(ds);
  const goals = ds.goals
    .filter((g) => g.status === "active")
    .map((g) => goalProgress(g, ds.goalContributions));

  const categoryNames = new Map(ds.categories.map((c) => [c.id, c.name]));
  const budgets = ds.budgets.map((b) => ({
    id: b.id,
    category: b.category_id ? (categoryNames.get(b.category_id) ?? "Category") : "All consumption",
    period: b.period,
    year: b.year,
    month: b.month,
    ...budgetStatus(b, ds),
  }));

  return NextResponse.json({
    period: { kind: period.kind, label: period.label, start: period.start, end: period.end },
    summary,
    insights: generateInsights(ds),
    obligations,
    goals,
    budgets,
    expenseCategories: expensesByCategory(ds).slice(0, 8),
  });
}
