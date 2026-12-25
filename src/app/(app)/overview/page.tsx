import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/supabase/server";
import { ensureProfile, getFinanceDataset, getTransactions, getCategories, getAccounts } from "@/lib/data";
import { computeFinancialSummary, emiMetrics, generateInsights, goalProgress } from "@/lib/finance";
import { resolvePeriod } from "@/lib/period";
import { OverviewClient } from "@/components/dashboard/overview-client";
import { PageLoader } from "@/components/ui/spinner";

export const dynamic = "force-dynamic";
export const metadata = { title: "CHIRKUT Financial Overview" };

function previousPeriod(period: ReturnType<typeof resolvePeriod>) {
  const start = new Date(period.start);
  if (period.kind === "year") {
    return {
      start: new Date(start.getFullYear() - 1, 0, 1),
      end: new Date(start.getFullYear() - 1, 11, 31, 23, 59, 59),
    };
  }
  const prevMonth = new Date(start.getFullYear(), start.getMonth() - 1, 1);
  return {
    start: prevMonth,
    end: new Date(prevMonth.getFullYear(), prevMonth.getMonth() + 1, 0, 23, 59, 59),
  };
}

export default async function OverviewPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const params = await searchParams;
  const pick = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? null;
  const period = resolvePeriod({
    period: pick(params.period),
    start: pick(params.start),
    end: pick(params.end),
    month: pick(params.month),
    year: pick(params.year),
  });

  const profile = await ensureProfile(user.id, user.email, (user.user_metadata?.full_name as string) ?? null);
  const previous = previousPeriod(period);

  const [dataset, prevDataset, recent, categories, accounts] = await Promise.all([
    getFinanceDataset(user.id, period.start, period.end),
    getFinanceDataset(user.id, previous.start, previous.end),
    getTransactions(user.id, { limit: 8 }),
    getCategories(user.id),
    getAccounts(user.id),
  ]);

  const summary = computeFinancialSummary(dataset);
  const prevSummary = computeFinancialSummary(prevDataset);
  const insights = generateInsights(dataset);
  const obligations = emiMetrics(dataset);
  const goals = dataset.goals
    .filter((goal) => goal.status === "active")
    .map((goal) => goalProgress(goal, dataset.goalContributions))
    .sort((a, b) => b.priority.localeCompare(a.priority))
    .slice(0, 3);

  const delta = (current: number, previousValue: number) =>
    previousValue > 0 ? ((current - previousValue) / previousValue) * 100 : current > 0 ? 100 : 0;

  return (
    <Suspense fallback={<PageLoader />}>
      <OverviewClient
        profileName={profile?.full_name}
        period={period}
        summary={summary}
        prevSummary={prevSummary}
        deltas={{
          income: delta(summary.totalIncome, prevSummary.totalIncome),
          expenses: delta(summary.totalExpenses, prevSummary.totalExpenses),
          net: delta(summary.netCashFlow, prevSummary.netCashFlow),
          balance: delta(summary.recordedBalance, prevSummary.recordedBalance),
        }}
        insights={insights}
        monthlySeries={summary.monthlySeries}
        incomeSources={summary.incomeSources}
        expenseCategories={summary.expenseCategories}
        obligations={obligations}
        goals={goals}
        recent={recent}
        categories={categories}
        accounts={accounts}
        coverageNote={summary.coverage.note}
      />
    </Suspense>
  );
}
