import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, TrendingDown, Wallet, Receipt } from "lucide-react";
import { getCurrentUser } from "@/lib/supabase/server";
import { getFinanceDataset, getCategories, getAccounts } from "@/lib/data";
import { computeFinancialSummary, expensesByPaymentMethod, isConsumptionExpense } from "@/lib/finance";
import { resolvePeriod } from "@/lib/period";
import { formatINR } from "@/lib/utils";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";
import { ChartCard } from "@/components/chart-card";
import { CategoryDonut } from "@/components/charts";
import { PeriodSwitcher } from "@/components/period-switcher";
import { TransactionTable } from "@/components/transactions/transaction-table";
import { EmptyState } from "@/components/ui/empty-state";
import { Progress } from "@/components/ui/progress";
import { TransactionAddButton } from "@/components/transactions/transaction-add-button";

export const dynamic = "force-dynamic";
export const metadata = { title: "Expenses" };

const METHOD_LABEL: Record<string, string> = {
  upi: "UPI",
  cash: "Cash",
  card: "Card",
  netbanking: "Net banking",
  wallet: "Wallet",
  bank_transfer: "Bank transfer",
  cheque: "Cheque",
  other: "Other",
};

export default async function ExpensesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const params = await searchParams;
  const raw = Array.isArray(params.period) ? params.period[0] : params.period;
  const period = resolvePeriod({ period: raw ?? "month" });

  const [ds, categories, accounts] = await Promise.all([
    getFinanceDataset(user.id, period.start, period.end),
    getCategories(user.id),
    getAccounts(user.id),
  ]);

  const summary = computeFinancialSummary(ds);
  const methods = expensesByPaymentMethod(ds);
  const methodTotal = methods.reduce((a, m) => a + m.value, 0);
  const expenses = ds.transactions
    .filter(isConsumptionExpense)
    .sort((a, b) => b.transaction_date.localeCompare(a.transaction_date));
  const topCategory = summary.expenseCategories[0];
  const average = expenses.length > 0 ? summary.totalExpenses / expenses.length : 0;

  return (
    <div className="space-y-5 animate-fade-in">
      <PageHeader title="Expenses" description="Where your money goes: consumption spending by category and payment method.">
        <PeriodSwitcher basePath="/expenses" active={raw ?? "month"} />
        <TransactionAddButton accounts={accounts} categories={categories} label="Add expense" />
      </PageHeader>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total spend" value={summary.totalExpenses} icon={<TrendingDown />} tone="destructive" hint={period.label} />
        <StatCard label="Largest category" value={topCategory?.value ?? 0} icon={<Wallet />} hint={topCategory?.name ?? "No spending yet"} />
        <StatCard label="Average per entry" value={average} icon={<Receipt />} hint={`${expenses.length} expense entries`} />
        <StatCard label="Excluded from spend" value={ds.transactions.filter((t) => t.type === "expense" && !isConsumptionExpense(t)).reduce((a, t) => a + t.amount, 0)} icon={<Wallet />} tone="info" hint="Loan servicing, refunds, pending" />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <ChartCard title="Spending by category" description={period.label} className="xl:col-span-2">
          {summary.expenseCategories.length === 0 ? (
            <EmptyState icon={<TrendingDown className="h-6 w-6" />} title="No expenses recorded" description="Add an expense or import a statement to see your breakdown." />
          ) : (
            <div className="grid gap-6 lg:grid-cols-2">
              <CategoryDonut data={summary.expenseCategories.slice(0, 7)} />
              <ul className="space-y-3.5">
                {summary.expenseCategories.map((c) => {
                  const pct = summary.totalExpenses > 0 ? (c.value / summary.totalExpenses) * 100 : 0;
                  return (
                    <li key={c.name} className="space-y-1">
                      <div className="flex items-center justify-between text-sm">
                        <span className="flex items-center gap-2">
                          <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: c.color }} />
                          {c.name}
                        </span>
                        <span className="tabular-nums text-muted-foreground">
                          {formatINR(c.value)} · {pct.toFixed(0)}%
                        </span>
                      </div>
                      <Progress value={pct} className="h-1.5" />
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </ChartCard>

        <ChartCard title="By payment method" description="Consumption spend">
          {methods.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">No payment data yet.</p>
          ) : (
            <ul className="space-y-3">
              {methods.map((m) => (
                <li key={m.method} className="flex items-center justify-between gap-3 text-sm">
                  <span>{METHOD_LABEL[m.method] ?? m.method}</span>
                  <span className="tabular-nums text-muted-foreground">
                    {formatINR(m.value)} · {methodTotal > 0 ? ((m.value / methodTotal) * 100).toFixed(0) : 0}%
                  </span>
                </li>
              ))}
            </ul>
          )}
        </ChartCard>
      </div>

      <ChartCard
        title="Recent expenses"
        description="Latest consumption spending in this period"
        action={
          <Link href="/transactions?type=expense" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
            Full ledger <ArrowRight className="h-3 w-3" />
          </Link>
        }
      >
        <TransactionTable
          transactions={expenses.slice(0, 10)}
          categories={categories}
          accounts={accounts}
          showAccount
          emptyTitle="No expenses in this period"
          emptyDescription="Record an expense to start seeing category insights."
        />
      </ChartCard>
    </div>
  );
}

