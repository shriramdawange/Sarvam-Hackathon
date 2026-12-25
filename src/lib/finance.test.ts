import { describe, it, expect } from "vitest";
import {
  emptyDataset,
  computeFinancialSummary,
  normaliseToMonthly,
  goalProgress,
  isEarnedIncome,
  isConsumptionExpense,
  budgetStatus,
  loanCashDirection,
  type FinanceDataset,
} from "@/lib/finance";
import type { Transaction, SavingsGoal, Budget } from "@/types/db";

const START = new Date(2026, 0, 1);
const END = new Date(2026, 11, 31, 23, 59, 59);

let seq = 0;
function tx(overrides: Partial<Transaction>): Transaction {
  seq += 1;
  return {
    id: `t-${seq}`,
    user_id: "u-1",
    account_id: null,
    category_id: null,
    type: "expense",
    amount: 100,
    currency: "INR",
    transaction_date: "2026-03-10",
    occurred_at: null,
    payment_method: "upi",
    merchant: null,
    description: null,
    notes: null,
    source: "manual",
    fingerprint: null,
    import_batch_id: null,
    loan_id: null,
    excluded_from_spending: false,
    is_refund: false,
    is_recurring: false,
    status: "posted",
    created_at: "2026-03-10T00:00:00Z",
    updated_at: "2026-03-10T00:00:00Z",
    ...overrides,
  };
}

function dataset(transactions: Transaction[]): FinanceDataset {
  return { ...emptyDataset(START, END), transactions };
}

describe("income classification", () => {
  it("counts ordinary salary as earned income", () => {
    expect(isEarnedIncome(tx({ type: "income", amount: 80000 }))).toBe(true);
  });

  it("never treats refunds as income", () => {
    expect(isEarnedIncome(tx({ type: "income", is_refund: true }))).toBe(false);
  });

  it("never treats loan-linked credits (borrowed money) as income", () => {
    expect(isEarnedIncome(tx({ type: "income", loan_id: "loan-1", excluded_from_spending: true }))).toBe(false);
  });

  it("ignores pending rows", () => {
    expect(isEarnedIncome(tx({ type: "income", status: "pending" }))).toBe(false);
  });
});

describe("spending classification", () => {
  it("counts ordinary expenses as consumption", () => {
    expect(isConsumptionExpense(tx({ type: "expense" }))).toBe(true);
  });

  it("excludes loan servicing, refunds and transfers from consumption", () => {
    expect(isConsumptionExpense(tx({ type: "expense", loan_id: "l", excluded_from_spending: true }))).toBe(false);
    expect(isConsumptionExpense(tx({ type: "expense", is_refund: true }))).toBe(false);
    expect(isConsumptionExpense(tx({ type: "transfer" }))).toBe(false);
  });
});

describe("computeFinancialSummary", () => {
  const ds = dataset([
    tx({ type: "income", amount: 100000, transaction_date: "2026-03-01", category_id: null }),
    tx({ type: "income", amount: 5000, transaction_date: "2026-03-05", is_refund: true }),
    tx({ type: "income", amount: 20000, transaction_date: "2026-03-07", loan_id: "loan-1", excluded_from_spending: true }),
    tx({ type: "expense", amount: 30000, transaction_date: "2026-03-10" }),
    tx({ type: "expense", amount: 15000, transaction_date: "2026-03-12", loan_id: "loan-1", excluded_from_spending: true }),
    tx({ type: "transfer", amount: 10000, transaction_date: "2026-03-15" }),
  ]);

  it("reports income excluding refunds and borrowings", () => {
    const s = computeFinancialSummary(ds);
    expect(s.totalIncome).toBe(100000);
  });

  it("reports spending excluding debt servicing and transfers", () => {
    const s = computeFinancialSummary(ds);
    expect(s.totalExpenses).toBe(30000);
  });

  it("derives net cash flow and savings rate from the same figures", () => {
    const s = computeFinancialSummary(ds);
    expect(s.netCashFlow).toBe(70000);
    expect(s.savingsRate).toBeCloseTo(70, 5);
  });

  it("returns an empty, honest state when there is no data", () => {
    const s = computeFinancialSummary(dataset([]));
    expect(s.totalIncome).toBe(0);
    expect(s.totalExpenses).toBe(0);
    expect(s.transactionCount).toBe(0);
  });
});

describe("normaliseToMonthly", () => {
  it("converts every frequency to a monthly equivalent", () => {
    expect(normaliseToMonthly(1000, "monthly")).toBe(1000);
    expect(normaliseToMonthly(12000, "yearly")).toBe(1000);
    expect(normaliseToMonthly(3000, "quarterly")).toBe(1000);
    expect(normaliseToMonthly(100, "weekly")).toBeCloseTo((100 * 52) / 12, 5);
  });
});

describe("goalProgress", () => {
  const goal: SavingsGoal = {
    id: "g-1",
    user_id: "u-1",
    name: "Emergency fund",
    target_amount: 120000,
    saved_amount: 20000,
    currency: "INR",
    target_date: null,
    priority: "high",
    status: "active",
    notes: null,
    created_at: "",
    updated_at: "",
  };

  it("uses the greater of stored savings and recorded contributions", () => {
    const p = goalProgress(goal, [
      { id: "c1", goal_id: "g-1", user_id: "u-1", amount: 30000, contributed_date: "2026-02-01", notes: null, created_at: "" },
    ]);
    expect(p.savedAmount).toBe(30000);
    expect(p.remaining).toBe(90000);
    expect(p.progress).toBeCloseTo(25, 5);
  });

  it("caps progress at 100 and never reports negative remaining", () => {
    const p = goalProgress({ ...goal, saved_amount: 150000 }, []);
    expect(p.progress).toBe(100);
    expect(p.remaining).toBe(0);
  });
});

describe("budgetStatus month indexing", () => {
  const budget: Budget = {
    id: "b-1",
    user_id: "u-1",
    category_id: null,
    period: "monthly",
    year: 2026,
    month: 3, // March, stored 1-12
    limit_amount: 5000,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
  };

  it("counts only spend inside the budget's own month", () => {
    const dataset: FinanceDataset = {
      ...emptyDataset(START, END),
      transactions: [
        tx({ transaction_date: "2026-03-10", amount: 1200 }), // in March
        tx({ transaction_date: "2026-04-02", amount: 900 }), // April, must not count
        tx({ transaction_date: "2026-02-28", amount: 300 }), // February, must not count
      ],
    };
    const status = budgetStatus(budget, dataset);
    expect(status.spent).toBe(1200);
    expect(status.remaining).toBe(3800);
    expect(status.over).toBe(false);
  });
});

describe("loan cash direction", () => {
  it("money received on a borrowing is an inflow", () => {
    expect(loanCashDirection("borrowed", "disbursal")).toBe("income");
  });
  it("money lent out is an outflow", () => {
    expect(loanCashDirection("lent", "disbursal")).toBe("expense");
  });
  it("repaying a borrowing is an outflow", () => {
    expect(loanCashDirection("borrowed", "repayment")).toBe("expense");
  });
  it("repayments received on money you lent are inflows", () => {
    expect(loanCashDirection("lent", "repayment")).toBe("income");
  });
  it("a loan-linked inflow never counts as earned income", () => {
    const row = tx({ type: "income", amount: 20000, loan_id: "loan-1", excluded_from_spending: true });
    expect(isEarnedIncome(row)).toBe(false);
  });
});
