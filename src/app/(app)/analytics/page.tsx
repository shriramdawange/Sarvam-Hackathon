import { redirect } from "next/navigation";
import { BarChart3, TrendingUp, PiggyBank, Percent } from "lucide-react";
import { getCurrentUser } from "@/lib/supabase/server";
import { getFinanceDataset } from "@/lib/data";
import { computeFinancialSummary, expensesByPaymentMethod, isConsumptionExpense, incomeBySource } from "@/lib/finance";
import { resolvePeriod } from "@/lib/period";
import { formatINR } from "@/lib/utils";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";
import { ChartCard } from "@/components/chart-card";
import { CashFlowAreaChart, CategoryDonut, IncomeExpenseBarChart, SavingsTrendChart } from "@/components/charts";
import { PeriodSwitcher } from "@/components/period-switcher";
import { EmptyState } from "@/components/ui/empty-state";

export const dynamic = "force-dynamic";
export const metadata = { title: "Analytics" };

export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const params = await searchParams;
  const raw = Array.isArray(params.period) ? params.period[0] : params.period;
  const period = resolvePeriod({ period: raw ?? "year" });

  const ds = await getFinanceDataset(user.id, period.start, period.end);
  const summary = computeFinancialSummary(ds);
  const methods = expensesByPaymentMethod(ds);
  const sources = incomeBySource(ds);
  const largest = ds.transactions
    .filter(isConsumptionExpense)
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 8);
  const hasData = summary.transactionCount > 0;

  return (
    <div className="space-y-5 animate-fade-in">
      <PageHeader
        title="Analytics"
        description="Trends, mix and savings behaviour computed from your recorded transactions."
      >
        <PeriodSwitcher basePath="/analytics" active={raw ?? "year"} />
      </PageHeader>

      {!hasData ? (
        <EmptyState
          icon={<BarChart3 className="h-6 w-6" />}
          title="Not enough data yet"
          description="Analytics appear once transactions are recorded for this period. Add entries or import a statement."
        />
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Income" value={summary.totalIncome} icon={<TrendingUp />} tone="success" hint={period.label} />
        <StatCard label="Expenses" value={summary.totalExpenses} icon={<BarChart3 />} tone="destructive" hint="Consumption only" />
        <StatCard label="Savings" value={summary.totalSavings} icon={<PiggyBank />} tone="info" hint="Income minus spending" />
        <StatCard label="Savings rate" value={summary.totalIncome > 0 ? summary.savingsRate : 0} icon={<Percent />} hint={`${summary.savingsRate.toFixed(1)}% of income`} />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <ChartCard title="Income vs expenses" description="Monthly" className="xl:col-span-2">
          <IncomeExpenseBarChart data={summary.monthlySeries} />
        </ChartCard>
        <ChartCard title="Spending mix" description="Consumption by category">
          <CategoryDonut data={summary.expenseCategories.slice(0, 7)} />
        </ChartCard>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <ChartCard title="Cash flow" description="Net position over time">
          <CashFlowAreaChart data={summary.monthlySeries} />
        </ChartCard>
        <ChartCard title="Savings trend" description="Monthly savings">
          <SavingsTrendChart data={summary.monthlySeries} />
        </ChartCard>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <ChartCard title="Income sources" description={period.label}>
          {sources.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">No income recorded.</p>
          ) : (
            <ul className="space-y-2.5 text-sm">
              {sources.map((s) => (
                <li key={s.categoryId} className="flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: s.color }} />
                    {s.name}
                  </span>
                  <span className="tabular-nums text-muted-foreground">{formatINR(s.value)}</span>
                </li>
              ))}
            </ul>
          )}
        </ChartCard>

        <ChartCard title="Payment methods" description="Consumption spend">
          {methods.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">No payment data.</p>
          ) : (
            <ul className="space-y-2.5 text-sm">
              {methods.map((m) => (
                <li key={m.method} className="flex items-center justify-between">
                  <span className="capitalize">{m.method.replace("_", " ")}</span>
                  <span className="tabular-nums text-muted-foreground">{formatINR(m.value)}</span>
                </li>
              ))}
            </ul>
          )}
        </ChartCard>

        <ChartCard title="Largest expenses" description="Top 8 in this period">
          {largest.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">No expenses.</p>
          ) : (
            <ul className="space-y-2.5 text-sm">
              {largest.map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate">
                    {t.merchant || t.description || "Expense"}
                    <span className="ml-1.5 text-xs text-muted-foreground">{t.transaction_date}</span>
                  </span>
                  <span className="shrink-0 tabular-nums font-medium">{formatINR(t.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </ChartCard>
      </div>

      <p className="text-[11px] leading-relaxed text-muted-foreground">{summary.coverage.note}</p>
    </div>
  );
}
