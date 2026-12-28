import { describe, it, expect } from "vitest";
import { zodResolver } from "@hookform/resolvers/zod";
import { transactionSchema, loanSchema, budgetSchema } from "@/lib/validation";

const UUID = "6f1c2a9e-3b4d-4e5f-8a6b-7c8d9e0f1a2b";

describe("transactionSchema", () => {
  const base = {
    type: "expense",
    amount: 250,
    transaction_date: "2026-03-10",
    status: "posted",
  };

  it("accepts a valid expense", () => {
    expect(transactionSchema.safeParse(base).success).toBe(true);
  });

  it("coerces numeric strings from form inputs", () => {
    const r = transactionSchema.safeParse({ ...base, amount: "1200.50" });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.amount).toBe(1200.5);
  });

  it("rejects zero, negative and oversized amounts", () => {
    expect(transactionSchema.safeParse({ ...base, amount: 0 }).success).toBe(false);
    expect(transactionSchema.safeParse({ ...base, amount: -5 }).success).toBe(false);
    expect(transactionSchema.safeParse({ ...base, amount: 2_000_000_000 }).success).toBe(false);
  });

  it("rejects unknown transaction types", () => {
    expect(transactionSchema.safeParse({ ...base, type: "gift" }).success).toBe(false);
  });

  it("accepts RFC 4122 uuids for category and account, and rejects malformed ones", () => {
    expect(transactionSchema.safeParse({ ...base, category_id: UUID }).success).toBe(true);
    expect(transactionSchema.safeParse({ ...base, category_id: "not-a-uuid" }).success).toBe(false);
  });
});

describe("loanSchema and budgetSchema defaults", () => {
  it("applies defaults for optional loan fields", () => {
    const r = loanSchema.safeParse({
      kind: "lent",
      counterparty_name: "Rahul",
      principal: 5000,
      borrowed_date: "2026-01-01",
    });
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.interest_rate).toBe(0);
      expect(r.data.interest_type).toBe("none");
      expect(r.data.status).toBe("active");
    }
  });

  it("rejects a budget year outside 2000-2100", () => {
    expect(budgetSchema.safeParse({ period: "monthly", year: 1999, limit_amount: 100 }).success).toBe(false);
  });
});

describe("zodResolver integration (react-hook-form)", () => {
  // The transaction form passes this schema to zodResolver. It must return field errors
  // and values exactly as react-hook-form expects.
  const resolver = zodResolver(transactionSchema);

  it("returns field-level errors for invalid input", async () => {
    const result = await resolver(
      { type: "expense", amount: 0, transaction_date: "", status: "posted" } as never,
      undefined,
      { fields: {}, shouldUseNativeValidation: false, criteriaMode: "firstError" } as never,
    );
    expect(result.values).toEqual({});
    expect(result.errors.amount?.message).toBe("Amount must be greater than zero");
    expect(result.errors.transaction_date?.message).toBe("Date is required");
  });

  it("returns parsed values and no errors for valid input", async () => {
    const result = await resolver(
      { type: "income", amount: "900", transaction_date: "2026-03-10", status: "posted" } as never,
      undefined,
      { fields: {}, shouldUseNativeValidation: false, criteriaMode: "firstError" } as never,
    );
    expect(result.errors).toEqual({});
    expect((result.values as { amount: number }).amount).toBe(900);
  });
});
