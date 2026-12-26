import { describe, expect, it } from "vitest";
import { isConsumptionExpense, isEarnedIncome, isInternalTransfer, loanCashDirection } from "@/lib/finance";
import type { Transaction } from "@/types/db";

function transaction(overrides: Partial<Transaction> = {}): Transaction {
  return {
    id: "00000000-0000-4000-8000-000000000001",
    user_id: "00000000-0000-4000-8000-000000000002",
    type: "expense",
    amount: 100,
    currency: "INR",
    transaction_date: "2026-12-01",
    occurred_at: "2026-12-01T00:00:00.000Z",
    payment_method: null,
    merchant: null,
    description: null,
    source: "manual",
    fingerprint: null,
    category_id: null,
    account_id: null,
    loan_id: null,
    import_batch_id: null,
    excluded_from_spending: false,
    is_refund: false,
    status: "posted",
    created_at: "2026-12-01T00:00:00.000Z",
    updated_at: "2026-12-01T00:00:00.000Z",
    ...overrides,
  } as Transaction;
}

describe("DARK financial classification invariants", () => {
  it("counts only posted, non-refund, non-loan income as earned income", () => {
    expect(isEarnedIncome(transaction({ type: "income" }))).toBe(true);
    expect(isEarnedIncome(transaction({ type: "income", status: "pending" }))).toBe(false);
    expect(isEarnedIncome(transaction({ type: "income", is_refund: true }))).toBe(false);
    expect(isEarnedIncome(transaction({ type: "income", loan_id: "00000000-0000-4000-8000-000000000003" }))).toBe(false);
  });

  it("excludes transfers, refunds, pending rows and debt-service rows from consumption", () => {
    expect(isConsumptionExpense(transaction({ type: "expense" }))).toBe(true);
    expect(isConsumptionExpense(transaction({ type: "transfer" }))).toBe(false);
    expect(isConsumptionExpense(transaction({ type: "expense", is_refund: true }))).toBe(false);
    expect(isConsumptionExpense(transaction({ type: "expense", status: "pending" }))).toBe(false);
    expect(isConsumptionExpense(transaction({ type: "expense", excluded_from_spending: true }))).toBe(false);
  });

  it("identifies own-account transfers without treating them as income or expense", () => {
    const row = transaction({ type: "transfer" });
    expect(isInternalTransfer(row)).toBe(true);
    expect(isEarnedIncome(row)).toBe(false);
    expect(isConsumptionExpense(row)).toBe(false);
  });

  it("keeps loan disbursals and repayments directionally distinct", () => {
    expect(loanCashDirection("borrowed", "disbursal")).toBe("income");
    expect(loanCashDirection("borrowed", "repayment")).toBe("expense");
    expect(loanCashDirection("lent", "disbursal")).toBe("expense");
    expect(loanCashDirection("lent", "repayment")).toBe("income");
  });
});
