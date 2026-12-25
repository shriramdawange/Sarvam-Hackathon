"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Plus,
  Upload,
  TrendingUp,
  TrendingDown,
  Wallet,
  PiggyBank,
  Scale,
  CalendarClock,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  Info,
  AlertTriangle,
  CheckCircle2,
} from "lucide-react";
import { formatINR, greeting } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";
import { ChartCard } from "@/components/chart-card";
import { EmptyState } from "@/components/ui/empty-state";
import { Tabs } from "@/components/ui/tabs";
import {
  CashFlowAreaChart,
  CategoryDonut,
  GoalRadial,
  IncomeExpenseBarChart,
  ObligationsChart,
} from "@/components/charts";
import { TransactionForm } from "@/components/transactions/transaction-form";
import { TransactionTable } from "@/components/transactions/transaction-table";
import { ImportDialog } from "@/components/import/import-dialog";
import type {
  FinancialAccount,
  FinancialSummary,
  Transaction,
  TransactionCategory,
} from "@/types/db";
import type { Insight } from "@/lib/finance";
import type { Period } from "@/lib/period";

interface OverviewClientProps {
  profileName: string | null;
  period: Period;
  summary: FinancialSummary;
  prevSummary: FinancialSummary;
  deltas: { income: number; expenses: number; net: number; balance: number };
  insights: Insight[];
  monthlySeries: { month: string; income: number; expenses: number; savings: number }[];
  incomeSources: { name: string; value: number }[];
  expenseCategories: { name: string; value: number; color: string }[];
  obligations: import("@/lib/finance").EmiMetrics;
  goals: {
    id: string;
    name: string;
    targetAmount: number;
    savedAmount: number;
    remaining: number;
    progress: number;
    targetDate: string | null;
    monthsLeft: number;
    requiredMonthly: number;
    onTrack: boolean;
    status: string;
    priority: string;
  }[];
  recent: Transaction[];
  categories: TransactionCategory[];
  accounts: FinancialAccount[];
  coverageNote: string;
}

export function OverviewClient(props: OverviewClientProps) {
  const router = useRouter();
  const {
    profileName,
    period,
    summary,
    deltas,
    insights,
    monthlySeries,
    expenseCategories,
    obligations,
    goals,
    recent,
    categories,
    accounts,
    coverageNote,
  } = props;

  const [txOpen, setTxOpen] = React.useState(false);
  const [importOpen, setImportOpen] = React.useState(false);
  const [editTx, setEditTx] = React.useState<Transaction | null>(null);
  const range = 12;

  function go(params: Record<string, string>) {
    const sp = new URLSearchParams(params);
    router.push(`/overview?${sp.toString()}`);
  }

  function shiftMonth(direction: -1 | 1) {
    const d = new Date(period.start);
    d.setMonth(d.getMonth() + direction);
    go({
      period: "month",
      month: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`,
    });
  }

  const today = new Date().toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const insightTone = {
    positive: <CheckCircle2 className="h-4 w-4 text-success" />,
    warning: <AlertTriangle className="h-4 w-4 text-warning" />,
    neutral: <Info className="h-4 w-4 text-info" />,
  } as const;

  return (
    <div className="space-y-5 animate-fade-in">
      <PageHeader
        title={greeting(profileName)}
        description={today}
      >
        <Tabs
          tabs={[
            { value: "month", label: "Month" },
            { value: "quarter", label: "3 months" },
            { value: "year", label: "Year" },
            { value: "all", label: "All" },
          ]}
          value={period.kind === "custom" ? "month" : period.kind}
          onChange={(v) => go({ period: v })}
        />
        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon-sm" onClick={() => shiftMonth(-1)} aria-label="Previous month">
            <ChevronLeft />
          </Button>
          <Button variant="outline" size="icon-sm" onClick={() => shiftMonth(1)} aria-label="Next month">
            <ChevronRight />
          </Button>
        </div>
        <Button variant="outline" onClick={() => setImportOpen(true)}>
          <Upload /> Import
        </Button>
        <Button
          onClick={() => {
            setEditTx(null);
            setTxOpen(true);
          }}
        >
          <Plus /> Add transaction
        </Button>
      </PageHeader>

      {/* Stat cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        <StatCard
          label="Income"
          value={summary.totalIncome}
          icon={<TrendingUp />}
          tone="success"
          delta={deltas.income}
          deltaLabel="vs prev"
        />
        <StatCard
          label="Expenses"
          value={summary.totalExpenses}
          icon={<TrendingDown />}
          tone="destructive"
          delta={deltas.expenses}
          deltaLabel="vs prev"
        />
        <StatCard
          label="Net cash flow"
          value={summary.netCashFlow}
          icon={<Scale />}
          tone={summary.netCashFlow >= 0 ? "info" : "warning"}
          delta={deltas.net}
          deltaLabel="vs prev"
        />
        <StatCard
          label="Recorded balance"
          value={summary.recordedBalance}
          icon={<Wallet />}
          delta={deltas.balance}
          deltaLabel="vs prev"
        />
        <StatCard
          label="Savings"
          value={summary.totalSavings}
          icon={<PiggyBank />}
          tone="success"
          hint={`${summary.savingsRate.toFixed(1)}% savings rate`}
        />
        <StatCard
          label="Fixed commitments"
          value={obligations.totalMonthlyCommitment}
          icon={<CalendarClock />}
          tone="warning"
          hint={`${obligations.activeEmiCount} EMIs · ${obligations.activeRecurringCount} bills`}
        />
      </div>

      {/* AI insights */}
      <Card className="border-primary/20 bg-gradient-to-br from-primary/5 via-transparent to-transparent">
        <CardHeader className="pb-2">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/15 text-primary">
              <Sparkles className="h-4 w-4" />
            </span>
            <CardTitle className="text-sm">AI financial insights</CardTitle>
            <Badge variant="secondary" className="ml-auto text-[10px]">
              From your records
            </Badge>
          </div>
        </CardHeader>
        <CardContent>
          {insights.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Add a few transactions and this space will explain your spending patterns.
            </p>
          ) : (
            <ul className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
              {insights.map((insight) => (
                <li
                  key={insight.id}
                  className="rounded-lg border border-border bg-card p-3 transition-colors hover:border-primary/30"
                >
                  <div className="flex items-center gap-2">
                    {insightTone[insight.tone]}
                    <p className="text-sm font-medium">{insight.title}</p>
                    {insight.metric ? (
                      <span className="ml-auto text-xs font-semibold text-muted-foreground">
                        {insight.metric}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                    {insight.body}
                  </p>
                </li>
              ))}
            </ul>
          )}
          <Link
            href="/assistant"
            className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
          >
            Ask the AI assistant <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </CardContent>
      </Card>

      {/* Main charts */}
      <div className="grid gap-4 xl:grid-cols-3">
        <ChartCard
          title="Income vs expenses"
          description={`Monthly trend · ${period.label}`}
          className="xl:col-span-2"
          action={
            <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-[hsl(var(--chart-1))]" /> Income
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-[hsl(var(--chart-5))]" /> Expenses
              </span>
            </div>
          }
        >
          <IncomeExpenseBarChart data={monthlySeries.slice(-range)} />
        </ChartCard>

        <ChartCard title="Spending by category" description="Recorded expenses in period">
          <CategoryDonut data={expenseCategories.slice(0, 7)} />
        </ChartCard>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <ChartCard
          title="Cash flow"
          description="Income and spending over time"
          className="xl:col-span-2"
        >
          <CashFlowAreaChart data={monthlySeries.slice(-range)} />
        </ChartCard>

        <ChartCard title="Upcoming obligations" description="Next 30 days">
          {obligations.upcoming.length === 0 ? (
            <EmptyState
              icon={<CalendarClock className="h-6 w-6" />}
              title="Nothing due soon"
              description="Add EMIs and recurring bills to see them here."
            />
          ) : (
            <div className="space-y-3">
              <ObligationsChart
                data={obligations.upcoming.slice(0, 6).map((o) => ({
                  name: o.name,
                  amount: o.amount,
                  type: o.type,
                }))}
              />
              {obligations.overdue.length > 0 ? (
                <div className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-2.5 text-xs text-destructive">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  {obligations.overdue.length} overdue payment
                  {obligations.overdue.length > 1 ? "s" : ""} — prioritise these to avoid penalties.
                </div>
              ) : null}
              <Link href="/emis" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
                Manage EMIs & bills <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
          )}
        </ChartCard>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <ChartCard
          title="Recent transactions"
          description="Latest recorded activity"
          className="xl:col-span-2"
          action={
            <Link href="/transactions" className="text-xs font-medium text-primary hover:underline">
              View all
            </Link>
          }
        >
          <TransactionTable
            transactions={recent}
            categories={categories}
            accounts={accounts}
            onEdit={(t) => {
              setEditTx(t);
              setTxOpen(true);
            }}
            emptyTitle="No transactions in this period"
            emptyDescription="Record income or expenses to populate your dashboard."
          />
        </ChartCard>

        <ChartCard title="Savings goals" description="Progress towards targets">
          {goals.length === 0 ? (
            <EmptyState
              icon={<PiggyBank className="h-6 w-6" />}
              title="No active goals"
              description="Create a goal to track a laptop, emergency fund or vacation."
            />
          ) : (
            <ul className="space-y-4">
              {goals.map((goal) => (
                <li key={goal.id} className="flex items-center gap-3">
                  <GoalRadial name={goal.name} progress={goal.progress} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-sm font-medium">{goal.name}</p>
                      {!goal.onTrack ? (
                        <Badge variant="warning" className="shrink-0 text-[10px]">At risk</Badge>
                      ) : null}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {formatINR(goal.savedAmount)} of {formatINR(goal.targetAmount)} ·{" "}
                      {formatINR(goal.requiredMonthly)}/mo
                    </p>
                    <Progress value={goal.progress} className="mt-2 h-1.5" />
                  </div>
                </li>
              ))}
              <Link href="/goals" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
                All goals <ArrowRight className="h-3 w-3" />
              </Link>
            </ul>
          )}
        </ChartCard>
      </div>

      {/* Borrowing / lending snapshot */}
      <div className="grid gap-4 md:grid-cols-2">
        <ChartCard title="Borrowings" description="Money you owe">
          <div className="flex items-end justify-between">
            <div>
              <p className="text-2xl font-semibold tabular-nums">{formatINR(summary.totalYouOwe)}</p>
              <p className="text-xs text-muted-foreground">Outstanding principal</p>
            </div>
            <Link href="/loans" className="text-xs font-medium text-primary hover:underline">
              Manage
            </Link>
          </div>
        </ChartCard>
        <ChartCard title="Money lent" description="Owed to you">
          <div className="flex items-end justify-between">
            <div>
              <p className="text-2xl font-semibold tabular-nums">{formatINR(summary.totalOwedToYou)}</p>
              <p className="text-xs text-muted-foreground">Expected back</p>
            </div>
            <Link href="/loans" className="text-xs font-medium text-primary hover:underline">
              Manage
            </Link>
          </div>
        </ChartCard>
      </div>

      <p className="text-[11px] leading-relaxed text-muted-foreground">
        {coverageNote} Figures are computed from stored transactions only. Nothing here is
        regulated financial, investment or credit advice.
      </p>

      <TransactionForm
        open={txOpen}
        onOpenChange={setTxOpen}
        accounts={accounts}
        categories={categories}
        transaction={editTx}
      />
      <ImportDialog open={importOpen} onOpenChange={setImportOpen} />
    </div>
  );
}
