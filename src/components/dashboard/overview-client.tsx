"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Plus, Upload, TrendingUp, TrendingDown, Wallet, PiggyBank, Scale,
  CalendarClock, Sparkles, ChevronLeft, ChevronRight, ArrowRight, Info,
  AlertTriangle, CheckCircle2, ArrowUpRight, ArrowDownRight, ShieldCheck,
  HandCoins, Target, ReceiptText, CircleHelp,
} from "lucide-react";
import { formatINR, greeting } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";
import { ChartCard } from "@/components/chart-card";
import { EmptyState } from "@/components/ui/empty-state";
import { Tabs } from "@/components/ui/tabs";
import {
  CashFlowAreaChart, CategoryDonut, GoalRadial, IncomeExpenseBarChart, ObligationsChart,
} from "@/components/charts";
import { TransactionForm } from "@/components/transactions/transaction-form";
import { TransactionTable } from "@/components/transactions/transaction-table";
import { ImportDialog } from "@/components/import/import-dialog";
import type { FinancialAccount, FinancialSummary, Transaction, TransactionCategory } from "@/types/db";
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
    id: string; name: string; targetAmount: number; savedAmount: number; remaining: number;
    progress: number; targetDate: string | null; monthsLeft: number; requiredMonthly: number;
    onTrack: boolean; status: string; priority: string;
  }[];
  recent: Transaction[];
  categories: TransactionCategory[];
  accounts: FinancialAccount[];
  coverageNote: string;
}

const formatPercent = (value: number) => `${value >= 0 ? "+" : ""}${value.toFixed(1)}%`;

function SectionLabel({ children }: { children: React.ReactNode }) {
  return <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-muted-foreground">{children}</p>;
}

export function OverviewClient(props: OverviewClientProps) {
  const router = useRouter();
  const {
    profileName, period, summary, deltas, insights, monthlySeries, expenseCategories,
    obligations, goals, recent, categories, accounts, coverageNote,
  } = props;

  const [txOpen, setTxOpen] = React.useState(false);
  const [importOpen, setImportOpen] = React.useState(false);
  const [editTx, setEditTx] = React.useState<Transaction | null>(null);

  function go(params: Record<string, string>) {
    const sp = new URLSearchParams(params);
    router.push(`/overview?${sp.toString()}`);
  }

  function shiftMonth(direction: -1 | 1) {
    const d = new Date(period.start);
    d.setMonth(d.getMonth() + direction);
    go({ period: "month", month: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}` });
  }

  const today = new Date().toLocaleDateString("en-IN", {
    weekday: "long", day: "numeric", month: "long", year: "numeric",
  });

  const now = new Date();
  const hour = now.getHours();
  const salutation = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const displayName = profileName?.trim().split(/\s+/)[0] || "there";
  const monthlySeriesLast = monthlySeries.slice(-6);
  const totalTracked = accounts.reduce((total, account) => total + (account.is_active ? Number(account.balance || 0) : 0), 0);
  const hasAccountRecords = accounts.length > 0;
  const savingsGoal = goals.find((goal) => goal.status === "active") ?? goals[0];
  const upcomingCommitments = Math.max(0, obligations.totalMonthlyCommitment);
  const emergencyReserve = Math.max(0, Math.min(summary.recordedBalance, upcomingCommitments * 0.25));
  const plannedSavings = Math.max(0, summary.totalSavings);
  const safeToSpendEstimate = Math.max(0, summary.recordedBalance - upcomingCommitments - emergencyReserve - plannedSavings);
  const showSafeToSpend = hasAccountRecords || summary.recordedBalance > 0;

  const insightTone = {
    positive: <CheckCircle2 className="h-4 w-4 text-success" />,
    warning: <AlertTriangle className="h-4 w-4 text-warning" />,
    neutral: <Info className="h-4 w-4 text-info" />,
  } as const;

  return (
    <div className="space-y-5 pb-6 animate-fade-in">
      <PageHeader title={`${salutation}, ${displayName}`} description="Stay on top of your money, monitor your financial health, and plan what comes next.">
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
          <Button variant="outline" size="icon-sm" onClick={() => shiftMonth(-1)} aria-label="Previous month"><ChevronLeft /></Button>
          <Button variant="outline" size="icon-sm" onClick={() => shiftMonth(1)} aria-label="Next month"><ChevronRight /></Button>
        </div>
        <Button variant="outline" onClick={() => setImportOpen(true)} className="rounded-full"><Upload /> Import</Button>
        <Button onClick={() => { setEditTx(null); setTxOpen(true); }} className="rounded-full"><Plus /> Add transaction</Button>
      </PageHeader>

      {/* Primary balance / wallet / cash position */}
      <section className="grid gap-4 xl:grid-cols-[1.08fr_.92fr]">
        <Card className="chirkut-card overflow-hidden">
          <CardContent className="p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <SectionLabel>Total recorded balance</SectionLabel>
                <p className="mt-3 text-[30px] font-semibold tracking-[-0.055em] tabular-nums sm:text-[36px]">
                  {formatINR(summary.recordedBalance)}
                </p>
                <p className="mt-2 flex items-center gap-1.5 text-[10px] text-muted-foreground">
                  {deltas.balance >= 0 ? <ArrowUpRight className="h-3.5 w-3.5 text-success" /> : <ArrowDownRight className="h-3.5 w-3.5 text-destructive" />}
                  <span className={deltas.balance >= 0 ? "font-semibold text-success" : "font-semibold text-destructive"}>{formatPercent(deltas.balance)}</span>
                  compared with previous period
                </p>
              </div>
              <Badge variant="outline" className="rounded-full bg-muted/60 px-3 py-1 text-[9px] font-semibold text-muted-foreground">
                INR · India
              </Badge>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <Button onClick={() => { setEditTx(null); setTxOpen(true); }} className="h-10 rounded-full bg-[#20211f] text-white hover:bg-[#373834] dark:bg-primary dark:text-primary-foreground">
                <TrendingUp className="h-4 w-4" /> Add income
              </Button>
              <Button variant="outline" onClick={() => { setEditTx(null); setTxOpen(true); }} className="h-10 rounded-full">
                <TrendingDown className="h-4 w-4" /> Add expense
              </Button>
            </div>

            <div className="mt-6 border-t border-border/80 pt-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Wallet className="h-4 w-4 text-muted-foreground" />
                  <span className="text-[11px] font-semibold">Accounts & wallets</span>
                  <span className="text-[9px] text-muted-foreground">({accounts.length} tracked)</span>
                </div>
                <Link href="/settings" className="text-[10px] font-semibold text-primary hover:underline">Manage</Link>
              </div>
              {accounts.length === 0 ? (
                <div className="rounded-xl bg-muted/50 px-4 py-4 text-[10px] leading-relaxed text-muted-foreground">
                  Add an account or opening balance to see your consolidated recorded balance here.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 2xl:grid-cols-3">
                  {accounts.slice(0, 3).map((account, index) => (
                    <div key={account.id} className="min-w-0 rounded-xl border border-border/70 bg-muted/35 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-[10px] font-semibold">{account.name}</span>
                        <span className={`h-2 w-2 shrink-0 rounded-full ${account.is_active ? "bg-success" : "bg-muted-foreground/40"}`} />
                      </div>
                      <p className="mt-2 truncate text-[13px] font-semibold tabular-nums">{formatINR(Number(account.balance || 0))}</p>
                      <p className="mt-1 truncate text-[9px] text-muted-foreground">{account.institution || account.type.replace("_", " ")}</p>
                    </div>
                  ))}
                </div>
              )}
              <p className="mt-3 text-[9px] text-muted-foreground">Recorded account balances. Last updated values depend on your entries and imports.</p>
            </div>
          </CardContent>
        </Card>

        <div className="grid grid-cols-2 gap-3">
          <Card className="chirkut-orange-gradient overflow-hidden border-0 text-white chirkut-soft-shadow">
            <CardContent className="flex h-full min-h-[145px] flex-col justify-between p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-semibold text-white/85">Total earnings</span>
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/20"><TrendingUp className="h-4 w-4" /></span>
              </div>
              <div>
                <p className="text-[23px] font-semibold tracking-[-0.05em] tabular-nums sm:text-[27px]">{formatINR(summary.totalIncome)}</p>
                <p className="mt-2 text-[9px] text-white/85">{formatPercent(deltas.income)} · this period</p>
              </div>
            </CardContent>
          </Card>

          <Card className="overflow-hidden border-0 bg-[#20211f] text-white chirkut-soft-shadow dark:bg-[#3a332f]">
            <CardContent className="flex h-full min-h-[145px] flex-col justify-between p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-semibold text-white/75">Total spending</span>
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10"><Wallet className="h-4 w-4" /></span>
              </div>
              <div>
                <p className="text-[23px] font-semibold tracking-[-0.05em] tabular-nums sm:text-[27px]">{formatINR(summary.totalExpenses)}</p>
                <p className="mt-2 text-[9px] text-white/65">{formatPercent(deltas.expenses)} · this period</p>
              </div>
            </CardContent>
          </Card>

          <Card className="chirkut-card">
            <CardContent className="flex h-full min-h-[145px] flex-col justify-between p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-semibold text-muted-foreground">Net cash flow</span>
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-success/10 text-success"><Scale className="h-4 w-4" /></span>
              </div>
              <div>
                <p className="text-[22px] font-semibold tracking-[-0.05em] tabular-nums">{formatINR(summary.netCashFlow)}</p>
                <p className="mt-2 text-[9px] text-muted-foreground">Savings rate {summary.savingsRate.toFixed(1)}%</p>
              </div>
            </CardContent>
          </Card>

          <Card className="chirkut-card">
            <CardContent className="flex h-full min-h-[145px] flex-col justify-between p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-semibold text-muted-foreground">Fixed commitments</span>
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-warning/10 text-warning"><CalendarClock className="h-4 w-4" /></span>
              </div>
              <div>
                <p className="text-[22px] font-semibold tracking-[-0.05em] tabular-nums">{formatINR(upcomingCommitments)}</p>
                <p className="mt-2 text-[9px] text-muted-foreground">{obligations.activeEmiCount} EMIs · {obligations.activeRecurringCount} bills</p>
              </div>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* Spending budget + income/spending chart */}
      <section className="grid gap-4 xl:grid-cols-[.82fr_1.18fr]">
        <Card className="chirkut-card">
          <CardHeader className="pb-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <CardTitle className="text-[13px] font-semibold">Safe-to-Spend estimate</CardTitle>
                <CardDescription className="mt-1 text-[10px]">A planning estimate from recorded funds and commitments</CardDescription>
              </div>
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-accent text-primary"><ShieldCheck className="h-4 w-4" /></span>
            </div>
          </CardHeader>
          <CardContent>
            {showSafeToSpend ? (
              <>
                <p className="text-[27px] font-semibold tracking-[-0.05em] tabular-nums">{formatINR(safeToSpendEstimate)}</p>
                <div className="mt-4 space-y-3">
                  <div className="flex items-center justify-between text-[10px]"><span className="text-muted-foreground">Recorded balance</span><span className="font-semibold tabular-nums">{formatINR(summary.recordedBalance)}</span></div>
                  <div className="flex items-center justify-between text-[10px]"><span className="text-muted-foreground">Known monthly commitments</span><span className="font-semibold tabular-nums">− {formatINR(upcomingCommitments)}</span></div>
                  <div className="flex items-center justify-between text-[10px]"><span className="text-muted-foreground">Planning reserve</span><span className="font-semibold tabular-nums">− {formatINR(emergencyReserve)}</span></div>
                  <div className="flex items-center justify-between text-[10px]"><span className="text-muted-foreground">Current period net savings</span><span className="font-semibold tabular-nums">− {formatINR(plannedSavings)}</span></div>
                </div>
                <div className="mt-4 rounded-xl bg-muted/55 p-3 text-[9px] leading-relaxed text-muted-foreground">
                  <Info className="mr-1 inline h-3 w-3" /> Estimate only. It uses the recorded balance and known commitments, not live bank availability. Review upcoming due dates and missing records before making a spending decision.
                </div>
              </>
            ) : (
              <EmptyState icon={<Wallet className="h-5 w-5" />} title="Add an account balance" description="Add a recorded account balance and commitments to calculate a spending estimate." />
            )}
          </CardContent>
        </Card>

        <ChartCard
          title="Income & spending"
          description={`Monthly movement · ${period.label}`}
          action={<Badge variant="outline" className="rounded-full text-[9px]">INR</Badge>}
          contentClassName="pt-1"
        >
          {monthlySeriesLast.length > 0 ? <IncomeExpenseBarChart data={monthlySeriesLast} /> : (
            <EmptyState icon={<TrendingUp className="h-5 w-5" />} title="Your chart is waiting" description="Add income and expense transactions to see your monthly cash flow." />
          )}
        </ChartCard>
      </section>

      {/* Activity and spending composition */}
      <section className="grid gap-4 xl:grid-cols-[1.25fr_.75fr]">
        <ChartCard
          title="Recent activities"
          description="The latest transactions recorded in CHIRKUT"
          className="min-w-0"
          action={<Link href="/transactions" className="inline-flex items-center gap-1 text-[10px] font-semibold text-primary hover:underline">View all <ArrowRight className="h-3 w-3" /></Link>}
          contentClassName="min-w-0"
        >
          <div className="min-w-0 overflow-x-auto chirkut-scroll">
            <div className="min-w-[600px]">
              <TransactionTable
                transactions={recent}
                categories={categories}
                accounts={accounts}
                onEdit={(transaction) => { setEditTx(transaction); setTxOpen(true); }}
                emptyTitle="No transactions in this period"
                emptyDescription="Record income or expenses to populate your activity feed."
              />
            </div>
          </div>
        </ChartCard>

        <div className="grid gap-4">
          <ChartCard title="Where your money goes" description="Recorded expenses by category">
            {expenseCategories.length > 0 ? <CategoryDonut data={expenseCategories.slice(0, 6)} /> : (
              <EmptyState icon={<ReceiptText className="h-5 w-5" />} title="No spending categories yet" description="Your category breakdown will appear after you record expenses." />
            )}
          </ChartCard>
          <Card className="chirkut-card">
            <CardContent className="p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2"><PiggyBank className="h-4 w-4 text-primary" /><p className="text-[11px] font-semibold">Savings progress</p></div>
                <Link href="/goals" className="text-[9px] font-semibold text-primary hover:underline">All goals</Link>
              </div>
              {savingsGoal ? (
                <div className="mt-4 flex items-center gap-3">
                  <GoalRadial name={savingsGoal.name} progress={savingsGoal.progress} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[11px] font-semibold">{savingsGoal.name}</p>
                    <p className="mt-1 text-[9px] text-muted-foreground tabular-nums">{formatINR(savingsGoal.savedAmount)} of {formatINR(savingsGoal.targetAmount)}</p>
                    <Progress value={savingsGoal.progress} className="mt-2 h-1.5" />
                    {!savingsGoal.onTrack ? <Badge variant="warning" className="mt-2 text-[8px]">Needs attention</Badge> : null}
                  </div>
                </div>
              ) : (
                <div className="mt-3 rounded-xl bg-muted/50 p-3 text-[10px] text-muted-foreground">
                  Create a savings target for a laptop, emergency fund or a future plan.
                  <Link href="/goals" className="ml-1 font-semibold text-primary hover:underline">Create goal</Link>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </section>

      {/* AI insight and upcoming obligations */}
      <section className="grid gap-4 xl:grid-cols-2">
        <Card className="chirkut-card overflow-hidden">
          <CardHeader className="pb-2">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-accent text-primary"><Sparkles className="h-4 w-4" /></span>
              <div><CardTitle className="text-[12px]">CHIRKUT intelligence</CardTitle><CardDescription className="text-[9px]">Insights grounded in your financial records</CardDescription></div>
              <Badge variant="secondary" className="ml-auto text-[8px]">AI</Badge>
            </div>
          </CardHeader>
          <CardContent>
            {insights.length === 0 ? (
              <p className="rounded-xl bg-muted/45 p-3 text-[10px] text-muted-foreground">Add a few transactions and CHIRKUT will begin explaining your spending patterns.</p>
            ) : (
              <ul className="grid gap-2 sm:grid-cols-2">
                {insights.slice(0, 4).map((insight) => (
                  <li key={insight.id} className="rounded-xl border border-border/70 bg-muted/25 p-3 transition-colors hover:bg-muted/45">
                    <div className="flex items-center gap-2">
                      {insightTone[insight.tone]}
                      <p className="text-[10px] font-semibold">{insight.title}</p>
                      {insight.metric ? <span className="ml-auto text-[9px] font-semibold text-muted-foreground">{insight.metric}</span> : null}
                    </div>
                    <p className="mt-1.5 text-[9px] leading-relaxed text-muted-foreground">{insight.body}</p>
                  </li>
                ))}
              </ul>
            )}
            <Link href="/assistant" className="mt-3 inline-flex items-center gap-1.5 text-[10px] font-semibold text-primary hover:underline">Ask your money coach <ArrowRight className="h-3 w-3" /></Link>
          </CardContent>
        </Card>

        <ChartCard title="Upcoming commitments" description="EMIs and recurring bills due soon" action={<Link href="/emis" className="text-[10px] font-semibold text-primary hover:underline">Manage</Link>}>
          {obligations.upcoming.length === 0 ? (
            <EmptyState icon={<CalendarClock className="h-5 w-5" />} title="Nothing due soon" description="Add EMIs and recurring bills to keep future commitments visible." />
          ) : (
            <div className="space-y-3">
              <ObligationsChart data={obligations.upcoming.slice(0, 5).map((item) => ({ name: item.name, amount: item.amount, type: item.type }))} />
              {obligations.overdue.length > 0 ? <div className="flex items-start gap-2 rounded-xl border border-destructive/25 bg-destructive/5 p-2.5 text-[9px] text-destructive"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />{obligations.overdue.length} overdue payment{obligations.overdue.length > 1 ? "s" : ""} need review.</div> : null}
            </div>
          )}
        </ChartCard>
      </section>

      {/* Borrowing and receivables snapshot */}
      <section className="grid gap-3 sm:grid-cols-2">
        <Card className="chirkut-card">
          <CardContent className="flex items-center justify-between gap-3 p-4">
            <div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-muted text-foreground"><HandCoins className="h-5 w-5" /></span><div><p className="text-[10px] text-muted-foreground">Money you owe</p><p className="mt-1 text-[19px] font-semibold tabular-nums">{formatINR(summary.totalYouOwe)}</p></div></div>
            <Link href="/loans" className="text-[10px] font-semibold text-primary hover:underline">Manage</Link>
          </CardContent>
        </Card>
        <Card className="chirkut-card">
          <CardContent className="flex items-center justify-between gap-3 p-4">
            <div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-success/10 text-success"><Target className="h-5 w-5" /></span><div><p className="text-[10px] text-muted-foreground">Owed to you</p><p className="mt-1 text-[19px] font-semibold tabular-nums">{formatINR(summary.totalOwedToYou)}</p></div></div>
            <Link href="/loans" className="text-[10px] font-semibold text-primary hover:underline">Manage</Link>
          </CardContent>
        </Card>
      </section>

      <p className="flex items-start gap-1.5 text-[9px] leading-relaxed text-muted-foreground"><CircleHelp className="mt-0.5 h-3 w-3 shrink-0" />{coverageNote} All figures reflect stored records. The spending estimate is informational and should be checked against current account information and upcoming obligations.</p>

      <TransactionForm open={txOpen} onOpenChange={setTxOpen} accounts={accounts} categories={categories} transaction={editTx} />
      <ImportDialog open={importOpen} onOpenChange={setImportOpen} />
    </div>
  );
}
