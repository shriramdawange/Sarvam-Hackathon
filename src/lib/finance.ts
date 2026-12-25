/**
 * PaisaSense AI — deterministic financial engine.
 *
 * Every number shown anywhere in the product (web dashboard, mobile app, AI
 * assistant) is produced here from stored records. Nothing is hardcoded and the
 * AI layer is never allowed to compute balances.
 *
 * Calculation rules (product contract):
 *   1. Money borrowed is not earned income.
 *   2. Money lent is not consumption expenditure.
 *   3. Transfers between the user's own accounts are not income or expenses.
 *   4. Refunds are recoveries of previous spend, not new income.
 *   5. Loan principal repayments are tracked separately from ordinary spending.
 *   6. EMI interest and principal are distinguished when the source provides it.
 *   7. Savings-account transfers are not consumption expenditure.
 */

import {
  type Budget,
  type EmiSchedule,
  type FinancialAccount,
  type FinancialSummary,
  type GoalContribution,
  type Loan,
  type LoanRepayment,
  type MonthlyCashFlow,
  type PurchaseAffordability,
  type RecurringPayment,
  type SavingsGoal,
  type SavingsPlan,
  type Transaction,
  type TransactionCategory,
} from "@/types/db";
import { monthKey, monthLabel, safeNumber, sum } from "@/lib/utils";

/* -------------------------------------------------------------------------- */
/* Dataset                                                                    */
/* -------------------------------------------------------------------------- */

export interface FinanceDataset {
  transactions: Transaction[];
  accounts: FinancialAccount[];
  loans: Loan[];
  loanRepayments: LoanRepayment[];
  emiSchedules: EmiSchedule[];
  recurringPayments: RecurringPayment[];
  budgets: Budget[];
  goals: SavingsGoal[];
  goalContributions: GoalContribution[];
  categories: TransactionCategory[];
  start: Date;
  end: Date;
}

export function emptyDataset(start = new Date(), end = new Date()): FinanceDataset {
  return {
    transactions: [],
    accounts: [],
    loans: [],
    loanRepayments: [],
    emiSchedules: [],
    recurringPayments: [],
    budgets: [],
    goals: [],
    goalContributions: [],
    categories: [],
    start,
    end,
  };
}

/* -------------------------------------------------------------------------- */
/* Date helpers                                                               */
/* -------------------------------------------------------------------------- */

function toDate(value: string | Date): Date {
  return value instanceof Date ? value : new Date(value);
}

export function isWithinPeriod(value: string | Date, start: Date, end: Date): boolean {
  const d = toDate(value);
  const s = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  const e = new Date(end.getFullYear(), end.getMonth(), end.getDate(), 23, 59, 59, 999);
  return d >= s && d <= e;
}

export function startOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

export function endOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59, 999);
}

export function monthRange(year: number, month: number): { start: Date; end: Date } {
  const start = new Date(year, month, 1);
  return { start, end: endOfMonth(start) };
}

export function lastMonths(count: number, anchor = new Date()): { year: number; month: number }[] {
  const out: { year: number; month: number }[] = [];
  const cursor = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  for (let i = 0; i < count; i++) {
    out.push({ year: cursor.getFullYear(), month: cursor.getMonth() });
    cursor.setMonth(cursor.getMonth() - 1);
  }
  return out.reverse();
}

/* -------------------------------------------------------------------------- */
/* Core classification                                                        */
/* -------------------------------------------------------------------------- */

/** True when the transaction is earned income (excludes refunds & borrowings). */
export function isEarnedIncome(t: Transaction): boolean {
  if (t.status === "pending") return false;
  if (t.type !== "income") return false;
  if (t.is_refund) return false; // refunds are recoveries, not earnings
  if (t.loan_id !== null) return false; // borrowed or lent principal is never earned income
  return true;
}

/** True when the transaction is ordinary consumption expenditure. */
export function isConsumptionExpense(t: Transaction): boolean {
  if (t.status === "pending") return false;
  if (t.type !== "expense") return false;
  if (t.excluded_from_spending) return false; // debt service / savings transfers
  if (t.is_refund) return false;
  return true;
}

/**
 * Cash-flow direction of a loan movement in the ledger.
 * - Borrowed money in (disbursal) and repayments received on lent money are INFLOWS.
 * - Lent money out (disbursal) and repayments made on borrowed money are OUTFLOWS.
 * Both kinds are linked by loan_id and excluded from spending, so they never count as earned
 * income or consumption (see isEarnedIncome and isConsumptionExpense).
 */
export function loanCashDirection(
  kind: "borrowed" | "lent",
  movement: "disbursal" | "repayment",
): "income" | "expense" {
  const inflow = (kind === "borrowed") === (movement === "disbursal");
  return inflow ? "income" : "expense";
}

/** True when the transaction moves money between the user's own accounts. */
export function isInternalTransfer(t: Transaction): boolean {
  return t.type === "transfer";
}

/** True when the transaction services debt (principal and/or interest). */
export function isDebtService(t: Transaction): boolean {
  return t.loan_id !== null && t.excluded_from_spending;
}

export function consumptionTransactions(dataset: FinanceDataset): Transaction[] {
  return dataset.transactions.filter(
    (t) => isConsumptionExpense(t) && isWithinPeriod(t.transaction_date, dataset.start, dataset.end),
  );
}

export function incomeTransactions(dataset: FinanceDataset): Transaction[] {
  return dataset.transactions.filter(
    (t) => isEarnedIncome(t) && isWithinPeriod(t.transaction_date, dataset.start, dataset.end),
  );
}

/* -------------------------------------------------------------------------- */
/* Aggregations                                                               */
/* -------------------------------------------------------------------------- */

export function sumIncome(dataset: FinanceDataset): number {
  return sum(incomeTransactions(dataset).map((t) => t.amount));
}

export function sumExpenses(dataset: FinanceDataset): number {
  return sum(consumptionTransactions(dataset).map((t) => t.amount));
}

export function sumTransfers(dataset: FinanceDataset): number {
  return sum(
    dataset.transactions
      .filter(
        (t) => isInternalTransfer(t) && isWithinPeriod(t.transaction_date, dataset.start, dataset.end),
      )
      .map((t) => t.amount),
  );
}

export function sumRefunds(dataset: FinanceDataset): number {
  return sum(
    dataset.transactions
      .filter((t) => t.is_refund && isWithinPeriod(t.transaction_date, dataset.start, dataset.end))
      .map((t) => t.amount),
  );
}

/** Debt servicing outflow in the period (principal + interest). */
export function sumDebtService(dataset: FinanceDataset): number {
  return sum(
    dataset.transactions
      .filter(
        (t) => isDebtService(t) && isWithinPeriod(t.transaction_date, dataset.start, dataset.end),
      )
      .map((t) => t.amount),
  );
}

export function recordedBalance(dataset: FinanceDataset): number {
  return sum(dataset.accounts.filter((a) => a.is_active).map((a) => safeNumber(a.balance)));
}

export function expensesByCategory(
  dataset: FinanceDataset,
): { categoryId: string; name: string; color: string; value: number; count: number }[] {
  const categoryName = new Map<string, TransactionCategory>();
  for (const c of dataset.categories) categoryName.set(c.id, c);

  const buckets = new Map<
    string,
    { categoryId: string; name: string; color: string; value: number; count: number }
  >();

  for (const t of consumptionTransactions(dataset)) {
    const cat = t.category_id ? categoryName.get(t.category_id) : undefined;
    const key = t.category_id ?? "__uncategorised__";
    const existing = buckets.get(key) ?? {
      categoryId: key,
      name: cat?.name ?? "Uncategorised",
      color: cat?.color ?? "#64748b",
      value: 0,
      count: 0,
    };
    existing.value += t.amount;
    existing.count += 1;
    buckets.set(key, existing);
  }

  return [...buckets.values()].sort((a, b) => b.value - a.value);
}

export function incomeBySource(
  dataset: FinanceDataset,
): { categoryId: string; name: string; color: string; value: number }[] {
  const categoryName = new Map<string, TransactionCategory>();
  for (const c of dataset.categories) categoryName.set(c.id, c);

  const buckets = new Map<string, { categoryId: string; name: string; color: string; value: number }>();
  for (const t of incomeTransactions(dataset)) {
    const cat = t.category_id ? categoryName.get(t.category_id) : undefined;
    const key = t.category_id ?? "__other__";
    const existing = buckets.get(key) ?? {
      categoryId: key,
      name: cat?.name ?? "Other income",
      color: cat?.color ?? "#0e7c66",
      value: 0,
    };
    existing.value += t.amount;
    buckets.set(key, existing);
  }
  return [...buckets.values()].sort((a, b) => b.value - a.value);
}

/** Expenses grouped by payment method. */
export function expensesByPaymentMethod(
  dataset: FinanceDataset,
): { method: string; value: number }[] {
  const buckets = new Map<string, number>();
  for (const t of consumptionTransactions(dataset)) {
    const key = t.payment_method ?? "other";
    buckets.set(key, (buckets.get(key) ?? 0) + t.amount);
  }
  return [...buckets.entries()]
    .map(([method, value]) => ({ method, value }))
    .sort((a, b) => b.value - a.value);
}

/* -------------------------------------------------------------------------- */
/* Summary                                                                    */
/* -------------------------------------------------------------------------- */

export function computeMonthlyCashFlow(
  transactions: Transaction[],
  months = 12,
  anchor = new Date(),
): MonthlyCashFlow[] {
  const ranges = lastMonths(months, anchor);
  return ranges.map(({ year, month }) => {
    const { start, end } = monthRange(year, month);
    const inPeriod = transactions.filter((t) =>
      isWithinPeriod(t.transaction_date, start, end),
    );
    const income = sum(inPeriod.filter(isEarnedIncome).map((t) => t.amount));
    const expenses = sum(inPeriod.filter(isConsumptionExpense).map((t) => t.amount));
    const savings = income - expenses;
    return {
      month: monthLabel(monthKey(year, month)),
      income,
      expenses,
      savings,
      net: income - expenses,
    };
  });
}

export function computeFinancialSummary(dataset: FinanceDataset): FinancialSummary {
  const totalIncome = sumIncome(dataset);
  const totalExpenses = sumExpenses(dataset);
  const netCashFlow = totalIncome - totalExpenses;

  const activeLoans = dataset.loans.filter((l) => l.status === "active");
  const totalBorrowed = sum(activeLoans.filter((l) => l.kind === "borrowed").map((l) => l.outstanding));
  const totalLent = sum(activeLoans.filter((l) => l.kind === "lent").map((l) => l.outstanding));

  const now = new Date();
  const in30 = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  const upcomingEmis = sum(
    dataset.emiSchedules
      .filter((e) => e.status === "active" && e.next_due_date)
      .filter((e) => {
        const d = new Date(e.next_due_date as string);
        return d >= now && d <= in30;
      })
      .map((e) => e.amount),
  );
  const upcomingBills = sum(
    dataset.recurringPayments
      .filter((r) => r.status === "active" && r.next_due_date)
      .filter((r) => {
        const d = new Date(r.next_due_date as string);
        return d >= now && d <= in30;
      })
      .map((r) => r.amount),
  );

  const savingsRate = totalIncome > 0 ? (netCashFlow / totalIncome) * 100 : 0;

  const monthlySeries = computeMonthlyCashFlow(dataset.transactions, 12).map((m) => ({
    month: m.month,
    income: m.income,
    expenses: m.expenses,
    savings: m.savings,
  }));

  const sources = new Set(dataset.transactions.map((t) => t.source));
  const sourceLabels: Record<string, string> = {
    manual: "Manual entry",
    csv: "CSV statement",
    xlsx: "Excel statement",
    sms: "SMS text",
    email: "Email",
    pdf: "PDF statement",
    api: "Connected service",
    receipt: "Receipt",
  };

  return {
    totalIncome,
    totalExpenses,
    netCashFlow,
    totalSavings: Math.max(netCashFlow, 0),
    savingsRate,
    recordedBalance: recordedBalance(dataset),
    totalBorrowed,
    totalLent,
    totalOwedToYou: totalLent,
    totalYouOwe: totalBorrowed,
    upcomingEmis,
    upcomingBills,
    periodStart: dataset.start.toISOString(),
    periodEnd: dataset.end.toISOString(),
    transactionCount: dataset.transactions.length,
    incomeSources: incomeBySource(dataset).map((s) => ({ name: s.name, value: s.value })),
    expenseCategories: expensesByCategory(dataset).map((c) => ({
      name: c.name,
      value: c.value,
      color: c.color,
    })),
    monthlySeries,
    coverage: {
      sources: Array.from(sources),
      note:
        sources.size === 0
          ? "No transactions recorded yet. Figures below reflect recorded data only."
          : `Figures reflect ${Array.from(sources)
              .map((s) => sourceLabels[s] ?? s)
              .join(", ")} records. They may not include every transaction in your financial life.`,
    },
  };
}

/* -------------------------------------------------------------------------- */
/* Loans                                                                      */
/* -------------------------------------------------------------------------- */

export function loanMetrics(dataset: FinanceDataset) {
  const active = dataset.loans.filter((l) => l.status === "active");
  const borrowed = active.filter((l) => l.kind === "borrowed");
  const lent = active.filter((l) => l.kind === "lent");

  return {
    totalBorrowed: sum(borrowed.map((l) => l.outstanding)),
    totalLent: sum(lent.map((l) => l.outstanding)),
    totalBorrowedPrincipal: sum(borrowed.map((l) => l.principal)),
    totalLentPrincipal: sum(lent.map((l) => l.principal)),
    activeLoans: borrowed.length,
    activeLends: lent.length,
    dueSoon: active
      .filter((l) => l.due_date)
      .filter((l) => {
        const due = new Date(l.due_date as string);
        const now = new Date();
        const diff = (due.getTime() - now.getTime()) / (1000 * 60 * 60 * 24);
        return diff >= 0 && diff <= 30;
      })
      .map((l) => ({ id: l.id, name: l.counterparty_name, dueDate: l.due_date as string, outstanding: l.outstanding, kind: l.kind })),
    overdue: active
      .filter((l) => l.due_date && new Date(l.due_date) < new Date())
      .map((l) => ({ id: l.id, name: l.counterparty_name, dueDate: l.due_date as string, outstanding: l.outstanding, kind: l.kind })),
  };
}

export function loanRepaymentProgress(loan: Loan, repayments: LoanRepayment[]) {
  const repaid = sum(
    repayments.filter((r) => r.loan_id === loan.id).map((r) => safeNumber(r.amount)),
  );
  const principalRepaid = sum(
    repayments
      .filter((r) => r.loan_id === loan.id)
      .map((r) => safeNumber(r.principal_portion ?? r.amount)),
  );
  const interestPaid = sum(
    repayments
      .filter((r) => r.loan_id === loan.id)
      .map((r) => safeNumber(r.interest_portion ?? 0)),
  );
  const progress = loan.principal > 0 ? Math.min(100, (principalRepaid / loan.principal) * 100) : 0;
  return { repaid, principalRepaid, interestPaid, progress, remaining: Math.max(loan.principal - principalRepaid, 0) };
}

/* -------------------------------------------------------------------------- */
/* EMI / recurring                                                            */
/* -------------------------------------------------------------------------- */

export function emiMetrics(dataset: FinanceDataset) {
  const activeEmis = dataset.emiSchedules.filter((e) => e.status === "active");
  const monthlyCommitment = sum(activeEmis.map((e) => normaliseToMonthly(e.amount, e.frequency)));
  const upcoming = activeEmis
    .filter((e) => e.next_due_date)
    .sort((a, b) => new Date(a.next_due_date as string).getTime() - new Date(b.next_due_date as string).getTime())
    .map((e) => ({
      id: e.id,
      name: e.name,
      type: e.type,
      amount: e.amount,
      dueDate: e.next_due_date as string,
      overdue: new Date(e.next_due_date as string) < new Date(),
    }));
  const overdue = upcoming.filter((u) => u.overdue);
  const activeRecurring = dataset.recurringPayments.filter((r) => r.status === "active");
  const monthlyBills = sum(activeRecurring.map((r) => normaliseToMonthly(r.amount, r.frequency)));
  return {
    monthlyEmiCommitment: monthlyCommitment,
    monthlyBillCommitment: monthlyBills,
    totalMonthlyCommitment: monthlyCommitment + monthlyBills,
    upcoming,
    overdue,
    activeEmiCount: activeEmis.length,
    activeRecurringCount: activeRecurring.length,
  };
}

export type EmiMetrics = ReturnType<typeof emiMetrics>;

export function normaliseToMonthly(amount: number, frequency: string): number {
  switch (frequency) {
    case "weekly":
      return amount * 52 / 12;
    case "monthly":
      return amount;
    case "quarterly":
      return amount / 3;
    case "yearly":
      return amount / 12;
    case "once":
      return amount;
    default:
      return amount;
  }
}

/* -------------------------------------------------------------------------- */
/* Goals                                                                      */
/* -------------------------------------------------------------------------- */

export function goalProgress(
  goal: SavingsGoal,
  contributions: GoalContribution[] = [],
) {
  const contributed = sum(
    contributions.filter((c) => c.goal_id === goal.id).map((c) => safeNumber(c.amount)),
  );
  const saved = Math.max(safeNumber(goal.saved_amount), contributed);
  const remaining = Math.max(goal.target_amount - saved, 0);
  const progress = goal.target_amount > 0 ? Math.min(100, (saved / goal.target_amount) * 100) : 0;

  let monthsLeft = 0;
  if (goal.target_date) {
    const target = new Date(goal.target_date);
    const now = new Date();
    monthsLeft = Math.max(
      (target.getFullYear() - now.getFullYear()) * 12 + (target.getMonth() - now.getMonth()),
      0,
    );
  }
  const requiredMonthly = monthsLeft > 0 ? remaining / monthsLeft : remaining;

  const onTrack = monthsLeft === 0 ? progress >= 100 : requiredMonthly <= Math.max(saved, 1);

  return {
    id: goal.id,
    name: goal.name,
    targetAmount: goal.target_amount,
    savedAmount: saved,
    remaining,
    progress,
    targetDate: goal.target_date,
    monthsLeft,
    requiredMonthly,
    onTrack,
    status: goal.status,
    priority: goal.priority,
  };
}

export function goalsOverview(dataset: FinanceDataset) {
  return dataset.goals
    .filter((g) => g.status === "active")
    .map((g) => goalProgress(g, dataset.goalContributions));
}

/* -------------------------------------------------------------------------- */
/* Budgets                                                                    */
/* -------------------------------------------------------------------------- */

export function budgetStatus(
  budget: Budget,
  dataset: FinanceDataset,
): { limit: number; spent: number; remaining: number; utilization: number; over: boolean } {
  const { start, end } =
    budget.period === "yearly"
      ? { start: new Date(budget.year, 0, 1), end: new Date(budget.year, 11, 31, 23, 59, 59) }
      : // Budget months are stored 1-12 (see budgets.month); monthRange takes a 0-based index.
        monthRange(budget.year, budget.month != null ? budget.month - 1 : new Date().getMonth());

  const spent = sum(
    consumptionTransactions({ ...dataset, start, end })
      .filter((t) => (budget.category_id ? t.category_id === budget.category_id : true))
      .map((t) => t.amount),
  );

  const utilization = budget.limit_amount > 0 ? (spent / budget.limit_amount) * 100 : 0;
  return {
    limit: budget.limit_amount,
    spent,
    remaining: Math.max(budget.limit_amount - spent, 0),
    utilization,
    over: spent > budget.limit_amount,
  };
}

/* -------------------------------------------------------------------------- */
/* Purchase affordability                                                     */
/* -------------------------------------------------------------------------- */

export interface PurchaseInput {
  itemName: string;
  price: number;
  dataset: FinanceDataset;
  annualInterestRate?: number;
  tenureMonths?: number;
}

export function calculatePurchaseAffordability(input: PurchaseInput): PurchaseAffordability {
  const { itemName, price, dataset } = input;
  const annualInterestRate = input.annualInterestRate ?? 12;
  const tenureMonths = input.tenureMonths ?? 12;

  const cashFlow = computeMonthlyCashFlow(dataset.transactions, 6);
  const recent = cashFlow.slice(-3);
  const monthlyIncome = recent.length ? sum(recent.map((m) => m.income)) / recent.length : 0;
  const monthlyExpenses = recent.length ? sum(recent.map((m) => m.expenses)) / recent.length : 0;
  const disposableIncome = Math.max(monthlyIncome - monthlyExpenses, 0);

  const emis = emiMetrics(dataset);
  const fixedCommitments = emis.totalMonthlyCommitment;

  // Liquid-ish resources: recorded account balances (excluding credit lines).
  const liquidBalance = sum(
    dataset.accounts
      .filter((a) => a.is_active && a.type !== "credit_card")
      .map((a) => safeNumber(a.balance)),
  );

  // Conservative purchase budget: disposable income for 3 months, capped by liquid balance.
  const availablePurchaseBudget = Math.max(Math.min(disposableIncome * 3, liquidBalance), 0);
  const shortfall = Math.max(price - availablePurchaseBudget, 0);

  const affordable = availablePurchaseBudget >= price && disposableIncome > 0;

  const remainingAfterPurchase = liquidBalance - price;
  const monthsOfEmergencyFundImpact =
    monthlyExpenses > 0 ? Math.max(liquidBalance / monthlyExpenses - remainingAfterPurchase / monthlyExpenses, 0) : 0;

  const monthlyRate = annualInterestRate / 12 / 100;
  const monthlyEmi =
    monthlyRate > 0
      ? (price * monthlyRate * Math.pow(1 + monthlyRate, tenureMonths)) /
        (Math.pow(1 + monthlyRate, tenureMonths) - 1)
      : price / tenureMonths;
  const totalPayable = monthlyEmi * tenureMonths;
  const totalInterest = Math.max(totalPayable - price, 0);
  const emiFeasible = monthlyEmi <= disposableIncome * 0.4 && disposableIncome > 0;

  const recommendations: string[] = [];
  const warnings: string[] = [];

  if (price > liquidBalance) {
    warnings.push(
      `The full price (${price.toLocaleString("en-IN")}) exceeds your recorded liquid balance. A cash purchase would leave no buffer.`,
    );
  }
  if (fixedCommitments > 0 && monthlyIncome > 0 && fixedCommitments / monthlyIncome > 0.4) {
    warnings.push(
      `Your existing EMIs and bills already consume ${((fixedCommitments / monthlyIncome) * 100).toFixed(0)}% of recorded income. Adding another commitment increases fixed obligations.`,
    );
  }
  if (disposableIncome <= 0) {
    warnings.push(
      "Your recorded expenses currently equal or exceed recorded income, so there is no disposable income to fund this purchase.",
    );
  }
  if (affordable) {
    recommendations.push(
      "A cash purchase is affordable from recorded balances without touching your emergency buffer.",
    );
    recommendations.push(
      `Keep at least 3 months of expenses (≈ ₹${(monthlyExpenses * 3).toLocaleString("en-IN")}) aside before paying.`,
    );
  } else if (emiFeasible) {
    recommendations.push(
      `An EMI route is viable: about ₹${Math.round(monthlyEmi).toLocaleString("en-IN")} per month for ${tenureMonths} months.`,
    );
    recommendations.push(
      "Prefer a shorter tenure to reduce total interest, and check for zero-cost EMI offers from your card issuer.",
    );
  } else {
    recommendations.push(
      "Consider delaying the purchase or reducing the target amount until disposable income improves.",
    );
    recommendations.push(
      "Build a dedicated goal for this purchase so contributions are planned rather than ad-hoc.",
    );
  }

  return {
    itemName,
    price,
    affordable,
    confidence: monthlyIncome > 0 ? "high" : "low",
    monthlyIncome,
    monthlyExpenses,
    disposableIncome,
    existingEmis: fixedCommitments,
    availablePurchaseBudget,
    shortfall,
    cashScenario: {
      feasible: price <= liquidBalance && remainingAfterPurchase >= monthlyExpenses * 3,
      remainingAfterPurchase,
      monthsOfEmergencyFundImpact,
      explanation:
        price <= liquidBalance
          ? `Paying cash leaves ₹${Math.round(remainingAfterPurchase).toLocaleString("en-IN")} across recorded accounts.`
          : "Paying cash in full is not possible from recorded balances.",
    },
    emiScenario: {
      feasible: emiFeasible,
      monthlyEmi,
      tenureMonths,
      interestRate: annualInterestRate,
      totalPayable,
      totalInterest,
      explanation: `Splitting over ${tenureMonths} months at ${annualInterestRate}% p.a. costs ₹${Math.round(monthlyEmi).toLocaleString("en-IN")} per month and ₹${Math.round(totalInterest).toLocaleString("en-IN")} in total interest.`,
    },
    recommendations,
    warnings,
  };
}

/* -------------------------------------------------------------------------- */
/* Savings plan                                                               */
/* -------------------------------------------------------------------------- */

export function generateSavingsPlan(
  targetAmount: number,
  targetDate: string,
  currentSaved: number,
  dataset: FinanceDataset,
): SavingsPlan {
  const target = new Date(targetDate);
  const now = new Date();
  const monthsLeft = Math.max(
    (target.getFullYear() - now.getFullYear()) * 12 + (target.getMonth() - now.getMonth()),
    1,
  );
  const remaining = Math.max(targetAmount - currentSaved, 0);
  const requiredMonthly = remaining / monthsLeft;

  const cashFlow = computeMonthlyCashFlow(dataset.transactions, 6);
  const recent = cashFlow.slice(-3);
  const avgIncome = recent.length ? sum(recent.map((m) => m.income)) / recent.length : 0;
  const avgExpenses = recent.length ? sum(recent.map((m) => m.expenses)) / recent.length : 0;
  const disposable = Math.max(avgIncome - avgExpenses, 0);
  const achievable = requiredMonthly <= disposable;

  const topCategories = expensesByCategory({ ...dataset, start: new Date(now.getFullYear(), now.getMonth() - 2, 1), end: endOfMonth(now) }).slice(0, 5);

  const suggestedBudget = topCategories.map((c) => ({
    category: c.name,
    limit: Math.max(c.value * 0.85, 0),
  }));

  const steps: string[] = [];
  steps.push(
    `Save ₹${Math.round(requiredMonthly).toLocaleString("en-IN")} per month for ${monthsLeft} months to reach ₹${targetAmount.toLocaleString("en-IN")} by ${target.toLocaleDateString("en-IN", { month: "short", year: "numeric" })}.`,
  );
  if (!achievable) {
    steps.push(
      `This is above your current disposable income of ₹${Math.round(disposable).toLocaleString("en-IN")}. Either extend the target date or reduce the target amount.`,
    );
  }
  if (suggestedBudget.length > 0) {
    steps.push(
      `Trimming the largest spending categories by ~15% would free roughly ₹${Math.round(
        sum(topCategories.map((c) => c.value * 0.15)),
      ).toLocaleString("en-IN")} per month.`,
    );
  }
  steps.push("Automate a monthly transfer to a separate savings account on payday.");

  return {
    targetAmount,
    targetDate,
    currentSaved,
    requiredMonthly,
    achievable,
    projectedShortfall: Math.max(requiredMonthly - disposable, 0) * monthsLeft,
    suggestedBudget,
    steps,
  };
}

/* -------------------------------------------------------------------------- */
/* Insights (deterministic)                                                   */
/* -------------------------------------------------------------------------- */

export interface Insight {
  id: string;
  title: string;
  body: string;
  tone: "positive" | "warning" | "neutral";
  metric?: string;
}

export function generateInsights(dataset: FinanceDataset): Insight[] {
  const insights: Insight[] = [];
  const cashFlow = computeMonthlyCashFlow(dataset.transactions, 3);
  const [twoMonthsAgo, lastMonth, thisMonth] = [
    cashFlow[cashFlow.length - 3],
    cashFlow[cashFlow.length - 2],
    cashFlow[cashFlow.length - 1],
  ];

  if (thisMonth && lastMonth) {
    if (lastMonth.income > 0) {
      const delta = thisMonth.expenses - lastMonth.expenses;
      const pct = (delta / lastMonth.expenses) * 100;
      if (Math.abs(pct) >= 10 && delta !== 0) {
        insights.push({
          id: "expense-delta",
          title: delta > 0 ? "Spending rose this month" : "Spending fell this month",
          body: `You spent ${Math.abs(pct).toFixed(0)}% ${delta > 0 ? "more" : "less"} than last month (${Math.abs(delta).toLocaleString("en-IN", { maximumFractionDigits: 0 })} ₹ difference).`,
          tone: delta > 0 ? "warning" : "positive",
          metric: `${pct > 0 ? "+" : ""}${pct.toFixed(0)}%`,
        });
      }
    }

    const savingsRate = lastMonth.income > 0 ? (lastMonth.savings / lastMonth.income) * 100 : 0;
    if (savingsRate >= 20) {
      insights.push({
        id: "savings-rate-good",
        title: "Healthy savings rate",
        body: `You kept ${savingsRate.toFixed(0)}% of last month's recorded income. Financial planners commonly suggest at least 20%.`,
        tone: "positive",
        metric: `${savingsRate.toFixed(0)}%`,
      });
    } else if (savingsRate < 10 && lastMonth.income > 0) {
      insights.push({
        id: "savings-rate-low",
        title: "Savings rate is low",
        body: `Only ${savingsRate.toFixed(0)}% of recorded income was retained last month. Reviewing discretionary categories could raise this.`,
        tone: "warning",
        metric: `${savingsRate.toFixed(0)}%`,
      });
    }

    const top = expensesByCategory({ ...dataset, start: startOfMonth(new Date()), end: endOfMonth(new Date()) })[0];
    if (top && thisMonth.expenses > 0) {
      const share = (top.value / thisMonth.expenses) * 100;
      insights.push({
        id: "top-category",
        title: `${top.name} is your largest expense`,
        body: `${top.name} accounts for ${share.toFixed(0)}% of this month's recorded spending (₹${Math.round(top.value).toLocaleString("en-IN")}).`,
        tone: "neutral",
        metric: `${share.toFixed(0)}%`,
      });
    }
  }

  const emis = emiMetrics(dataset);
  if (emis.overdue.length > 0) {
    insights.push({
      id: "overdue-emi",
      title: "Overdue obligations detected",
      body: `${emis.overdue.length} EMI/bill payment${emis.overdue.length > 1 ? "s are" : " is"} past due. Prioritise these to avoid penalties and credit-score impact.`,
      tone: "warning",
      metric: String(emis.overdue.length),
    });
  }

  const loans = loanMetrics(dataset);
  if (loans.totalBorrowed > 0 && thisMonth && thisMonth.income > 0) {
    const burden = (loans.totalBorrowed / (thisMonth.income * 12)) * 100;
    insights.push({
      id: "debt-burden",
      title: "Outstanding borrowings",
      body: `You owe ₹${Math.round(loans.totalBorrowed).toLocaleString("en-IN")} across ${loans.activeLoans} active loan${loans.activeLoans > 1 ? "s" : ""}.`,
      tone: burden > 40 ? "warning" : "neutral",
      metric: `₹${Math.round(loans.totalBorrowed).toLocaleString("en-IN")}`,
    });
  }

  if (twoMonthsAgo && lastMonth && thisMonth) {
    const trend = thisMonth.savings - twoMonthsAgo.savings;
    if (Math.abs(trend) > 0 && twoMonthsAgo.savings !== 0) {
      insights.push({
        id: "savings-trend",
        title: trend > 0 ? "Savings momentum improving" : "Savings momentum slowing",
        body: `Month-on-month retained savings moved from ₹${Math.round(twoMonthsAgo.savings).toLocaleString("en-IN")} to ₹${Math.round(thisMonth.savings).toLocaleString("en-IN")}.`,
        tone: trend > 0 ? "positive" : "neutral",
      });
    }
  }

  return insights.slice(0, 6);
}
