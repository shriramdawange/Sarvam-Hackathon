import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, PiggyBank, TrendingUp } from "lucide-react";
import { getCurrentUser } from "@/lib/supabase/server";
import { getFinanceDataset, getTransactions, getCategories, getAccounts } from "@/lib/data";
import { computeFinancialSummary, incomeBySource } from "@/lib/finance";
import { resolvePeriod } from "@/lib/period";
import { formatINR } from "@/lib/utils";
import { StatCard } from "@/components/stat-card";
import { ChartCard } from "@/components/chart-card";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { EmptyState } from "@/components/ui/empty-state";
import { TransactionTable } from "@/components/transactions/transaction-table";
import { IncomeExpenseBarChart } from "@/components/charts";

export const dynamic = "force-dynamic";
export const metadata = { title: "Income" };

export default async function IncomePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const period = resolvePeriod({ period: "month" });
  const [dataset, recent, categories, accounts] = await Promise.all([
    getFinanceDataset(user.id, period.start, period.end),
    getTransactions(user.id, { type: "income", limit: 8 }),
    getCategories(user.id),
    getAccounts(user.id),
  ]);

  const summary = computeFinancialSummary(dataset);
  const sources = incomeBySource(dataset);
  const total = sources.reduce((a, b) => a + b.value, 0);
  const incomeEntries = dataset.transactions.filter((t) => t.type === "income").length;

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Income this period" value={summary.totalIncome} icon={<TrendingUp />} tone="success" hint={period.label} />
        <StatCard label="Income entries" value={incomeEntries} icon={<TrendingUp />} hint="In this period" />
        <StatCard label="Sources active" value={sources.length} icon={<PiggyBank />} hint="Categories with income" />
        <StatCard
          label="Savings rate"
          value={summary.totalSavings}
          icon={<PiggyBank />}
          tone="info"
          hint={`${summary.savingsRate.toFixed(1)}% of income kept after spending`}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <ChartCard title="Income by source" description={period.label}>
          {sources.length === 0 ? (
            <EmptyState
              icon={<PiggyBank className="h-6 w-6" />}
              title="No income recorded"
              description="Record salary, freelance or other income to see the breakdown."
            />
          ) : (
            <ul className="space-y-3.5">
              {sources.map((s) => (
                <li key={s.categoryId} className="space-y-1">
                  <div className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2 font-medium">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: s.color }} />
                      {s.name}
                    </span>
                    <span className="tabular-nums text-muted-foreground">
                      {formatINR(s.value)} · {total > 0 ? ((s.value / total) * 100).toFixed(0) : 0}%
                    </span>
                  </div>
                  <Progress value={total > 0 ? (s.value / total) * 100 : 0} className="h-1.5" />
                </li>
              ))}
            </ul>
          )}
        </ChartCard>

        <ChartCard title="Monthly income trend" description="Last 12 months">
          <IncomeExpenseBarChart data={summary.monthlySeries.slice(-12)} />
        </ChartCard>
      </div>

      <Card>
        <CardContent className="flex items-center justify-between gap-3 pt-5">
          <div>
            <p className="font-medium">Full income ledger</p>
            <p className="text-sm text-muted-foreground">Search, filter and edit every income record.</p>
          </div>
          <Link href="/transactions?type=income" className="text-sm font-medium text-primary hover:underline">
            Open ledger <ArrowRight className="inline h-3.5 w-3.5" />
          </Link>
        </CardContent>
      </Card>

      <ChartCard
        title="Recent income"
        description="Latest recorded entries"
        action={
          <Link href="/transactions?type=income" className="text-xs font-medium text-primary hover:underline">
            View all
          </Link>
        }
      >
        <TransactionTable
          transactions={recent}
          categories={categories}
          accounts={accounts}
          showAccount
          emptyTitle="No income yet"
          emptyDescription="Record your salary, freelance work or other earnings."
        />
      </ChartCard>
    </div>
  );
}
