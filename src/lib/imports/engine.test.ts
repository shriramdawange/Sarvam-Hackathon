import { describe, it, expect } from "vitest";
import {
  parseSmsText,
  parseEmailText,
  rowsFromCsv,
  mapColumns,
  rowsToParsed,
  dedupeRows,
  rowFingerprint,
  extractAmount,
  detectDirection,
} from "@/lib/imports/engine";

describe("amount and direction extraction", () => {
  it("reads Indian digit grouping", () => {
    expect(extractAmount("Rs.1,00,000.50 credited")).toBe(100000.5);
    expect(extractAmount("INR 1,250.00 debited")).toBe(1250);
  });

  it("classifies debits as expenses and credits as income", () => {
    expect(detectDirection("Rs 500 debited from A/c XX1234")).toBe("expense");
    expect(detectDirection("Rs 25,000 credited to your account by SALARY")).toBe("income");
  });
});

describe("SMS parsing", () => {
  it("parses a UPI debit alert into an expense with method and merchant", () => {
    const rows = parseSmsText(
      "HDFC Bank: Rs.1,250.00 debited from A/c XX1234 on 24-Dec-26 via UPI to SWIGGY. Avl bal Rs.8,420.55",
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].type).toBe("expense");
    expect(rows[0].amount).toBe(1250);
    expect(rows[0].payment_method).toBe("upi");
    expect(rows[0].transaction_date).toBe("2026-12-24");
  });

  it("parses multiple alerts separated by blank lines", () => {
    const rows = parseSmsText(
      "Rs.500 debited via UPI on 01-Dec-26\n\nRs.20,000 credited to your account on 02-Dec-26",
    );
    expect(rows).toHaveLength(2);
    expect(rows.map((r) => r.type)).toEqual(["expense", "income"]);
  });

  it("marks parsed SMS rows with the sms source", () => {
    const [row] = parseSmsText("Rs.300 debited on 03-Dec-26 at CAFE COFFEE DAY");
    expect(row.source).toBe("sms");
  });

  it("parses email alerts with the email source", () => {
    const rows = parseEmailText("Your card ending 9876 was charged INR 2,499.00 at AMAZON on 05 Dec 2026.");
    expect(rows[0].source).toBe("email");
    expect(rows[0].amount).toBe(2499);
  });
});

describe("CSV parsing and column mapping", () => {
  const csv = [
    "Txn Date,Narration,Debit,Credit,Balance",
    "01/12/2026,UPI-ZOMATO,450.00,,9550.00",
    "02/12/2026,SALARY DEC,,80000.00,89550.00",
  ].join("\n");

  it("detects headers from common bank export aliases", () => {
    const headers = csv.split("\n")[0].split(",");
    const map = mapColumns(headers);
    expect(map.date).toBe("Txn Date");
    expect(map.description).toBe("Narration");
    expect(map.debit_column).toBe("Debit");
    expect(map.credit_column).toBe("Credit");
    expect(map.amount).toBeUndefined();
  });

  it("converts debit and credit columns into typed rows", () => {
    const parsed = rowsToParsed(rowsFromCsv(csv), "csv");
    expect(parsed).toHaveLength(2);
    expect(parsed[0].type).toBe("expense");
    expect(parsed[0].amount).toBe(450);
    expect(parsed[1].type).toBe("income");
    expect(parsed[1].amount).toBe(80000);
  });

  it("does not mistake 'Value Date' for an amount column", () => {
    const map = mapColumns(["Value Date", "Amount", "Narration"]);
    expect(map.amount).toBe("Amount");
    expect(map.date).toBe("Value Date");
  });

  it("auto-detects semicolon delimiters", () => {
    const rows = rowsFromCsv("Date;Description;Amount\n01/12/2026;Coffee;120");
    expect(rows[0]["Description"]).toBe("Coffee");
  });
});

describe("deduplication", () => {
  it("flags rows whose fingerprints already exist", () => {
    const parsed = rowsToParsed(
      rowsFromCsv("Date,Description,Amount\n01/12/2026,Coffee,120\n02/12/2026,Bus,40"),
      "csv",
    );
    const existing = new Set([rowFingerprint(parsed[0])]);
    const result = dedupeRows(parsed, existing, rowFingerprint);
    expect(result.unique).toHaveLength(1);
    expect(result.duplicates).toHaveLength(1);
    expect(result.unique[0].amount).toBe(40);
  });

  it("flags duplicates inside the same file", () => {
    const parsed = rowsToParsed(
      rowsFromCsv("Date,Description,Amount\n01/12/2026,Tea,20\n01/12/2026,Tea,20"),
      "csv",
    );
    const result = dedupeRows(parsed, new Set(), rowFingerprint);
    expect(result.unique).toHaveLength(1);
    expect(result.duplicates).toHaveLength(1);
  });
});
