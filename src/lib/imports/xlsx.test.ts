// @vitest-environment node
import { describe, it, expect } from "vitest";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { hasZipSignature, parseXlsxFile, sheetToRecords, XLSX_LIMITS, XlsxImportError } from "@/lib/imports/xlsx";

const fixture = path.resolve(__dirname, "../../../tests/fixtures/statement-sample.xlsx");

describe("hasZipSignature", () => {
  it("accepts ZIP local file headers", () => {
    expect(hasZipSignature(new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x00]))).toBe(true);
  });
  it("rejects other content, including legacy .xls (OLE) headers", () => {
    expect(hasZipSignature(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0]))).toBe(false);
    expect(hasZipSignature(new TextEncoder().encode("Date,Amount"))).toBe(false);
    expect(hasZipSignature(new Uint8Array([0x50, 0x4b]))).toBe(false);
  });
});

describe("sheetToRecords", () => {
  it("maps the first row to headers and returns string records", () => {
    const records = sheetToRecords([
      ["Date", "Description", "Amount"],
      ["2026-12-01", "Salary", 50000],
      ["2026-12-02", "Groceries", -1200.5],
    ]);
    expect(records).toEqual([
      { Date: "2026-12-01", Description: "Salary", Amount: "50000" },
      { Date: "2026-12-02", Description: "Groceries", Amount: "-1200.5" },
    ]);
  });

  it("formats date cells as calendar dates", () => {
    const records = sheetToRecords([["Date"], [new Date("2026-12-05T00:00:00.000Z")]]);
    expect(records[0].Date).toBe("2026-12-05");
  });

  it("drops fully blank rows and names blank headers", () => {
    const records = sheetToRecords([
      ["Date", "", "Amount"],
      [null, null, null],
      ["2026-12-01", "x", "10"],
    ]);
    expect(records).toEqual([{ Date: "2026-12-01", column_2: "x", Amount: "10" }]);
  });

  it("returns no records for an empty sheet", () => {
    expect(sheetToRecords([])).toEqual([]);
  });

  it("rejects sheets over the row limit", () => {
    const rows: (string | number)[][] = [["Amount"]];
    for (let i = 0; i < XLSX_LIMITS.maxRows + 1; i++) rows.push([i]);
    expect(() => sheetToRecords(rows)).toThrow(XlsxImportError);
  });

  it("rejects sheets over the column limit", () => {
    const header = Array.from({ length: XLSX_LIMITS.maxColumns + 1 }, (_, i) => `c${i}`);
    expect(() => sheetToRecords([header])).toThrow(/columns/);
  });

  it("truncates oversized cells", () => {
    const records = sheetToRecords([["Description"], ["x".repeat(XLSX_LIMITS.maxCellChars + 50)]]);
    expect(records[0].Description).toHaveLength(XLSX_LIMITS.maxCellChars);
  });
});

describe("parseXlsxFile", () => {
  it("parses the synthetic fixture (first sheet only)", async () => {
    const bytes = await readFile(fixture);
    const file = new File([bytes], "statement-sample.xlsx", {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const records = await parseXlsxFile(file);
    expect(records).toEqual([
      { Date: "2026-12-01", Description: "Salary", Amount: "50000" },
      { Date: "2026-12-02", Description: "Groceries", Amount: "-1200.5" },
    ]);
  });

  it("rejects a file that is not a ZIP-based workbook", async () => {
    const file = new File(["Date,Amount\n2026-12-01,10"], "fake.xlsx");
    await expect(parseXlsxFile(file)).rejects.toThrow(/not a valid .xlsx/);
  });

  it("rejects files over the size limit before reading them", async () => {
    const file = new File([new Uint8Array(XLSX_LIMITS.maxBytes + 1)], "big.xlsx");
    await expect(parseXlsxFile(file)).rejects.toThrow(/larger than/);
  });

  it("reports corrupt archives with the same user-facing error", async () => {
    const corrupt = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2, 3, 4, 5, 6, 7, 8]);
    const file = new File([corrupt], "corrupt.xlsx");
    await expect(parseXlsxFile(file)).rejects.toThrow(/Could not read this spreadsheet/);
  });
});
