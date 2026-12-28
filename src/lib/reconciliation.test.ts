import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  emptyDataset,
  computeFinancialSummary,
  computeMonthlyCashFlow,
  consumptionTransactions,
  expensesByCategory,
  incomeTransactions,
  sumExpenses,
  sumIncome,
  type FinanceDataset,
} from "@/lib/finance";
import { mapColumns, rowsFromCsv, rowsToParsed } from "@/lib/imports/engine";
import type { Transaction, TransactionCategory } from "@/types/db";

/**
 * Reconciliation: every figure shown on the dashboard, in the monthly cash flow, in the category
 * breakdown and in the import preview must come from the same ledger and agree with each other.
 * All data here is synthetic.
 */

const START = new Date(2026, 0, 1);
const END = new Date(2026, 11, 31, 23, 59, 59);
const ANCHOR = new Date(2026, 11, 25);

let seq = 0;
function tx(overrides: Partial<Transaction>): Transaction {
  seq += 1;
  return {
    id: `t-${seq}`,
    user_id: "synthetic-user",
    account_id: null,
    category_id: null,
    type: "expense",
    amount: 100,
    currency: "INR",
    transaction_date: "2026-06-10",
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
    created_at: "2026-06-10T00:00:00Z",
    updated_at: "2026-06-10T00:00:00Z",
    ...overrides,
  };
}

const categories = [
  { id: "cat-food", name: "Food", color: "#f59e0b" },
  { id: "cat-rent", name: "Rent", color: "#3b82f6" },
  { id: "cat-travel", name: "Travel", color: "#10b981" },
].map((c) => ({ ...c, user_id: null, kind: "expense", is_system: true, icon: null, parent_id: null, created_at: "" })) as unknown as TransactionCategory[];

function ledger(): FinanceDataset {
  const transactions: Transaction[] = [
    // Earned income
    tx({ type: "income", amount: 90000, transaction_date: "2026-01-01", merchant: "Synthetic Employer" }),
    tx({ type: "income", amount: 90000, transaction_date: "2026-02-01", merchant: "Synthetic Employer" }),
    tx({ type: "income", amount: 90000, transaction_date: "2026-03-01", merchant: "Synthetic Employer" }),
    // Refund: a recovery, not income
    tx({ type: "income", amount: 1500, transaction_date: "2026-03-08", is_refund: true }),
    // Borrowed money: not income
    tx({ type: "income", amount: 20000, transaction_date: "2026-03-07", loan_id: "loan-1", excluded_from_spending: true }),
    // Ordinary spending across categories
    tx({ type: "expense", amount: 12000, transaction_date: "2026-03-02", category_id: "cat-rent" }),
    tx({ type: "expense", amount: 4300, transaction_date: "2026-03-05", category_id: "cat-food" }),
    tx({ type: "expense", amount: 2100, transaction_date: "2026-03-09", category_id: "cat-food" }),
    tx({ type: "expense", amount: 6800, transaction_date: "2026-04-03", category_id: "cat-travel" }),
    tx({ type: "expense", amount: 900, transaction_date: "2026-04-11" }), // uncategorised
    // Loan servicing: excluded from consumption
    tx({ type: "expense", amount: 15000, transaction_date: "2026-03-12", loan_id: "loan-1", excluded_from_spending: true }),
    // Internal transfer: neither income nor spending
    tx({ type: "transfer", amount: 10000, transaction_date: "2026-03-15" }),
  ];
  return { ...emptyDataset(START, END), transactions, categories };
}

describe("dashboard totals reconcile with the ledger", () => {
  const ds = ledger();

  it("summary income equals the sum of earned income rows", () => {
    const summary = computeFinancialSummary(ds);
    expect(summary.totalIncome).toBe(sumIncome(ds));
    expect(summary.totalIncome).toBe(270000);
  });

  it("summary spending equals the sum of consumption rows", () => {
    const summary = computeFinancialSummary(ds);
    expect(summary.totalExpenses).toBe(sumExpenses(ds));
    expect(summary.totalExpenses).toBe(12000 + 4300 + 2100 + 6800 + 900);
  });

  it("net cash flow equals income minus spending", () => {
    const summary = computeFinancialSummary(ds);
    expect(summary.netCashFlow).toBe(summary.totalIncome - summary.totalExpenses);
  });

  it("category breakdown adds up to total consumption spend", () => {
    const byCategory = expensesByCategory(ds);
    const total = byCategory.reduce((acc, c) => acc + c.value, 0);
    expect(total).toBe(computeFinancialSummary(ds).totalExpenses);
  });

  it("category breakdown counts each consumption row exactly once", () => {
    const byCategory = expensesByCategory(ds);
    const count = byCategory.reduce((acc, c) => acc + c.count, 0);
    expect(count).toBe(consumptionTransactions(ds).length);
  });

  it("monthly cash flow adds up to the period totals", () => {
    const monthly = computeMonthlyCashFlow(ds.transactions, 12, ANCHOR);
    const income = monthly.reduce((acc, m) => acc + m.income, 0);
    const expenses = monthly.reduce((acc, m) => acc + m.expenses, 0);
    const summary = computeFinancialSummary(ds);
    expect(income).toBe(summary.totalIncome);
    expect(expenses).toBe(summary.totalExpenses);
  });

  it("borrowed and lent money appear in no income or spending total", () => {
    const incomeIds = incomeTransactions(ds).map((t) => t.id);
    const consumptionIds = consumptionTransactions(ds).map((t) => t.id);
    const borrowed = ds.transactions.find((t) => t.loan_id === "loan-1" && t.type === "income");
    const loanPayment = ds.transactions.find((t) => t.loan_id === "loan-1" && t.type === "expense");
    expect(borrowed).toBeDefined();
    expect(loanPayment).toBeDefined();
    expect(incomeIds).not.toContain(borrowed!.id);
    expect(consumptionIds).not.toContain(loanPayment!.id);
  });

  it("internal transfers are not counted as income or spending", () => {
    const transfer = ds.transactions.find((t) => t.type === "transfer");
    expect(transfer).toBeDefined();
    expect(incomeTransactions(ds).map((t) => t.id)).not.toContain(transfer!.id);
    expect(consumptionTransactions(ds).map((t) => t.id)).not.toContain(transfer!.id);
  });

  it("is deterministic: the same ledger always gives the same figures", () => {
    expect(computeFinancialSummary(ledger())).toEqual(computeFinancialSummary(ledger()));
  });
});

describe("statement import reconciles with the ledger it produces", () => {
  it("the synthetic CSV fixture imports to the amounts printed in the file", () => {
    const csv = readFileSync(path.resolve(__dirname, "../../tests/fixtures/statement-sample.csv"), "utf8");
    const raw = rowsFromCsv(csv);
    expect(Object.keys(mapColumns(Object.keys(raw[0] ?? {})))).toEqual(expect.arrayContaining(["date", "amount"]));

    const parsed = rowsToParsed(raw, "csv");
    const amounts = parsed.map((r) => Math.abs(Number(r.amount)));
    const credits = parsed.filter((r) => r.type === "income").reduce((a, r) => a + Math.abs(Number(r.amount)), 0);
    const debits = parsed.filter((r) => r.type === "expense").reduce((a, r) => a + Math.abs(Number(r.amount)), 0);

    expect(parsed).toHaveLength(3);
    expect(amounts.reduce((a, b) => a + b, 0)).toBeCloseTo(50000 + 1200.5 + 840, 2);
    expect(credits).toBeCloseTo(50000, 2);
    expect(debits).toBeCloseTo(1200.5 + 840, 2);
  });
});
