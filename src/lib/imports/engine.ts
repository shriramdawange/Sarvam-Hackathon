/**
 * Statement ingestion engine.
 *
 * Converts raw CSV / XLSX rows, SMS alert text and email text into normalised
 * transaction candidates. Pure functions only — no I/O — so they are unit tested
 * and safe to run server side.
 */

import { fingerprint, parseAmount } from "@/lib/utils";

export interface ParsedRow {
  type: "income" | "expense" | "transfer";
  amount: number;
  transaction_date: string; // YYYY-MM-DD
  merchant: string | null;
  description: string | null;
  payment_method: string | null;
  category_hint: string | null;
  source: "csv" | "xlsx" | "sms" | "email" | "pdf" | "manual";
  confidence: number; // 0..1
  raw: string;
}

export interface DedupeResult {
  unique: ParsedRow[];
  duplicates: ParsedRow[];
  total: number;
}

const DATE_RE = /\b(\d{1,4})[\/\-.](\d{1,2})[\/\-.](\d{1,4})\b/;

function normaliseDate(raw: string, reference = new Date()): string | null {
  const m = raw.match(DATE_RE);
  if (!m) return null;
  const a = Number(m[1]);
  const b = Number(m[2]);
  const c = Number(m[3]);

  let day: number, month: number, year: number;
  if (a > 31 && a >= 1900) {
    // YYYY-MM-DD
    year = a;
    month = b;
    day = c;
  } else if (c > 31 && c >= 1900) {
    // DD-MM-YYYY
    day = a;
    month = b;
    year = c;
  } else if (c >= 1900) {
    day = a;
    month = b;
    year = c;
  } else if (c <= 99) {
    // assume 20xx
    day = a;
    month = b;
    year = 2000 + c;
  } else {
    return null;
  }
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(year, month - 1, day);
  if (Number.isNaN(date.getTime())) return null;
  // Guard against far-future garbage.
  const max = new Date(reference.getTime() + 365 * 24 * 60 * 60 * 1000);
  if (date > max) return null;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function normaliseDateToIso(raw: string, reference = new Date()): string {
  return normaliseDate(raw, reference) ?? formatToday(reference);
}

function formatToday(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/* -------------------------------------------------------------------------- */
/* Amount extraction                                                          */
/* -------------------------------------------------------------------------- */

const AMOUNT_RES = [
  /(?:rs\.?|inr|₹|rupees?)\s*[:\-]?\s*([0-9][0-9,]*(?:\.\d{1,2})?)/i,
  /([0-9][0-9,]*(?:\.\d{1,2})?)\s*(?:rs\.?|inr|₹)/i,
  /(?:amount|amt|value)\s*[:\-]?\s*([0-9][0-9,]*(?:\.\d{1,2})?)/i,
  /\b([0-9]{1,3}(?:,[0-9]{2,3})+(?:\.\d{1,2})?)\b/,
  /\b([0-9]+(?:\.\d{1,2})?)\b/,
];

export function extractAmount(text: string): number | null {
  for (const re of AMOUNT_RES) {
    const m = text.match(re);
    if (m) {
      const value = parseAmount(m[1]);
      if (value !== null && value > 0) return value;
    }
  }
  return null;
}

export function extractDate(text: string): string | null {
  // Named-month forms: "24 Dec 2026", "Dec 24, 2026"
  const named = text.match(
    /(\d{1,2})(?:st|nd|rd|th)?[\s\-]+([A-Za-z]{3,9})[\s,\-]+(\d{2,4})/i,
  );
  if (named) {
    const months = [
      "jan", "feb", "mar", "apr", "may", "jun",
      "jul", "aug", "sep", "oct", "nov", "dec",
    ];
    const mi = months.findIndex((m) => named[2].toLowerCase().startsWith(m));
    if (mi >= 0) {
      let year = Number(named[3]);
      if (year < 100) year += 2000;
      const iso = `${year}-${String(mi + 1).padStart(2, "0")}-${String(Number(named[1])).padStart(2, "0")}`;
      if (!Number.isNaN(new Date(iso).getTime())) return iso;
    }
  }
  const reversed = text.match(/([A-Za-z]{3,9})[\s\-]+(\d{1,2})(?:st|nd|rd|th)?[,]?\s+(\d{2,4})/i);
  if (reversed) {
    const months = [
      "jan", "feb", "mar", "apr", "may", "jun",
      "jul", "aug", "sep", "oct", "nov", "dec",
    ];
    const mi = months.findIndex((m) => reversed[1].toLowerCase().startsWith(m));
    if (mi >= 0) {
      let year = Number(reversed[3]);
      if (year < 100) year += 2000;
      const iso = `${year}-${String(mi + 1).padStart(2, "0")}-${String(Number(reversed[2])).padStart(2, "0")}`;
      if (!Number.isNaN(new Date(iso).getTime())) return iso;
    }
  }
  return normaliseDate(text);
}

/* -------------------------------------------------------------------------- */
/* Direction detection                                                        */
/* -------------------------------------------------------------------------- */

const CREDIT_WORDS = [
  "credited", "credit", "received", "received in", "deposited", "salary",
  "refund", "reversed", "cashback", "reward", "interest credited", "income",
  "added", "top-up", "topup", "recharge done", "money added",
];
const DEBIT_WORDS = [
  "debited", "debit", "spent", "paid", "purchase", "withdrawn", "withdrawal",
  "sent", "transferred to", "paid to", "billed", "charged", "deducted",
  "outgoing", "payment of", "upi txn", "pos txn", "txn of",
];
const TRANSFER_WORDS = ["transferred", "transfer", "self transfer", "moved to"];

export function detectDirection(text: string): "income" | "expense" | "transfer" {
  const lower = text.toLowerCase();
  const hasTransfer = TRANSFER_WORDS.some((w) => lower.includes(w));
  const hasCredit = CREDIT_WORDS.some((w) => lower.includes(w));
  const hasDebit = DEBIT_WORDS.some((w) => lower.includes(w));

  if (hasCredit && hasDebit) {
    // Prefer the last occurring keyword — SMS often ends with "avl bal".
    const creditIdx = Math.max(...CREDIT_WORDS.map((w) => lower.lastIndexOf(w)));
    const debitIdx = Math.max(...DEBIT_WORDS.map((w) => lower.lastIndexOf(w)));
    return creditIdx > debitIdx ? "income" : "expense";
  }
  if (hasCredit) return "income";
  if (hasDebit) return "expense";
  if (hasTransfer) return "transfer";
  return "expense";
}

export function detectPaymentMethod(text: string): string | null {
  const lower = text.toLowerCase();
  if (/\bupi\b/.test(lower)) return "upi";
  if (/\bimps\b/.test(lower)) return "bank_transfer";
  if (/\bneft\b/.test(lower)) return "bank_transfer";
  if (/\brtgs\b/.test(lower)) return "bank_transfer";
  if (/\batm\b/.test(lower) || /cash withdrawal/.test(lower)) return "cash";
  if (/\bvisa\b|\bmastercard\b|\brupay\b|\bcard\b/.test(lower)) return "card";
  if (/\bnet\s?banking\b|\bonline\b/.test(lower)) return "netbanking";
  if (/\bwallet\b|paytm|phonepe|google pay|gpay\b/.test(lower)) return "wallet";
  return null;
}

export function extractMerchant(text: string): string | null {
  // UPI: "to MERCHANT", "at MERCHANT", "paid to X"
  const upi = text.match(/(?:to|at|paid to|payment to)\s+([A-Za-z0-9][A-Za-z0-9 .&'_@-]{2,40})/i);
  if (upi) return upi[1].trim().replace(/[\s.]+$/, "");
  const pos = text.match(/(?:pos|card)\s+(?:at\s+)?([A-Za-z0-9][A-Za-z0-9 .&'_@-]{2,40})/i);
  if (pos) return pos[1].trim().replace(/[\s.]+$/, "");
  return null;
}

export function classifyCategory(text: string): string | null {
  const lower = text.toLowerCase();
  const rules: [RegExp, string][] = [
    [/swiggy|zomato|domino|pizza|restaurant|cafe|food|hotel|catering/, "Food & Dining"],
    [/uber|ola|rapido|fuel|petrol|diesel|transport|taxi|metro|bus|train|irctc|flight|airway|airline/, "Transport"],
    [/amazon|flipkart|myntra|ajio|meesho|shopping|mart|store|mall|purchase/, "Shopping"],
    [/electricity|bescom|mahadiscom|msedcl|tata power|power bill|utility/, "Utilities"],
    [/rent|landlord|tenant/, "Rent"],
    [/broadband|wifi|internet|jio airtel|airtel|act fibernet/, "Internet"],
    [/mobile|recharge|prepaid|postpaid/, "Mobile Recharge"],
    [/insurance|premium/, "Insurance"],
    [/hospital|clinic|pharmacy|medicine|health|doctor|lab test/, "Healthcare"],
    [/school|college|course|tuition|education|book|udemy|coursera/, "Education"],
    [/netflix|spotify|prime video|hotstar|subscription|membership|ott/, "Subscriptions"],
    [/movie|bookmyshow|pvr|entertainment|game/, "Entertainment"],
    [/salary|payroll|incentive|bonus/, "Salary"],
    [/emi|loan|equated|instalment|installment/, "Loan Repayment"],
    [/rental income|interest|dividend|mutual fund|crypto/, "Investment"],
    [/grocery|supermarket|bigbasket|vegetable|kirana/, "Groceries"],
  ];
  for (const [re, cat] of rules) if (re.test(lower)) return cat;
  return null;
}

/* -------------------------------------------------------------------------- */
/* SMS parsing                                                                */
/* -------------------------------------------------------------------------- */

export function parseSmsText(text: string): ParsedRow[] {
  const results: ParsedRow[] = [];
  const blocks = text
    .split(/\n\s*\n|\r\n\s*\r\n/)
    .map((b) => b.trim())
    .filter(Boolean);

  for (const block of blocks.length ? blocks : [text]) {
    const amount = extractAmount(block);
    if (amount === null) continue;
    const type = detectDirection(block);
    const date = extractDate(block) ?? formatToday(new Date());
    const merchant = extractMerchant(block);
    results.push({
      type,
      amount,
      transaction_date: date,
      merchant,
      description: block.replace(/\s+/g, " ").slice(0, 240),
      payment_method: detectPaymentMethod(block),
      category_hint: classifyCategory(block),
      source: "sms",
      confidence: merchant ? 0.82 : 0.66,
      raw: block,
    });
  }
  return results;
}

/* -------------------------------------------------------------------------- */
/* Email parsing                                                              */
/* -------------------------------------------------------------------------- */

export function parseEmailText(text: string): ParsedRow[] {
  // Order confirmation emails: amount, merchant, date are usually labelled.
  const rows = parseSmsText(text);
  return rows.map((r) => ({
    ...r,
    source: "email" as const,
    confidence: Math.min(1, r.confidence + 0.05),
    category_hint: r.category_hint ?? classifyCategory(text),
  }));
}

/* -------------------------------------------------------------------------- */
/* CSV / XLSX parsing                                                         */
/* -------------------------------------------------------------------------- */

export type RawRow = Record<string, string | number | undefined>;

export const COLUMN_ALIASES: Record<string, string[]> = {
  amount: ["amount", "amt", "transaction amount", "txn amount", "amount inr", "inr", "₹", "price"],
  date: ["date", "txn date", "transaction date", "value date", "posting date", "time", "datetime", "dt"],
  type: ["type", "txn type", "transaction type", "dr/cr", "debit/credit", "d/c", "direction"],
  description: ["description", "desc", "narration", "details", "particulars", "remarks", "memo", "note", "transaction details"],
  merchant: ["merchant", "counterparty", "payee", "to", "from", "name", "party", "atm", "pos", "vendor"],
  category: ["category", "category name", "group", "classification"],
  payment_method: ["payment method", "mode", "channel", "via", "instrument"],
  balance: ["balance", "available balance", "closing balance", "bal"],
  reference: ["reference", "ref no", "transaction id", "txn id", "utr", "receipt no"],
};

export function normaliseHeader(header: string): string {
  return header.toLowerCase().trim().replace(/[\s_\-]+/g, " ").replace(/[^a-z0-9 ]/g, "");
}

export function mapColumns(headers: string[]): Record<string, string> {
  const map: Record<string, string> = {};
  const used = new Set<string>();

  for (const header of headers) {
    const norm = normaliseHeader(header);
    for (const [field, aliases] of Object.entries(COLUMN_ALIASES)) {
      if (map[field]) continue;
      // Short aliases (e.g. "to", "dt", "amt") must match the whole header to avoid false hits.
      if (aliases.some((a) => norm === a || (a.length > 4 && norm.includes(a)))) {
        map[field] = header;
        used.add(header);
        break;
      }
    }
  }

  // Separate debit / credit columns when both exist (common in bank statements).
  const debit = headers.find((h) => /debit|withdrawal|\bdr\b/.test(normaliseHeader(h)));
  const credit = headers.find((h) => /credit|deposit|\bcr\b/.test(normaliseHeader(h)));
  if (debit && credit && debit !== credit) {
    map.debit_column = debit;
    map.credit_column = credit;
  }

  return map;
}

export function rowsFromCsv(text: string, delimiter?: string): RawRow[] {
  const clean = text.replace(/^\uFEFF/, "");
  const separator = delimiter ?? detectDelimiter(clean);
  const lines = clean.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) return [];

  const splitLine = (line: string): string[] => {
    const out: string[] = [];
    let cur = "";
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (quoted && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          quoted = !quoted;
        }
      } else if (ch === separator && !quoted) {
        out.push(cur);
        cur = "";
      } else {
        cur += ch;
      }
    }
    out.push(cur);
    return out.map((s) => s.trim());
  };

  const headers = splitLine(lines[0]);
  return lines.slice(1).map((line) => {
    const cells = splitLine(line);
    const row: RawRow = {};
    headers.forEach((h, i) => {
      row[h] = cells[i] ?? "";
    });
    return row;
  });
}

export function detectDelimiter(sample: string): string {
  const firstLine = sample.split(/\r?\n/)[0] ?? "";
  const candidates = [",", ";", "\t", "|"];
  let best = ",";
  let bestCount = 0;
  for (const c of candidates) {
    const count = firstLine.split(c).length;
    if (count > bestCount) {
      bestCount = count;
      best = c;
    }
  }
  return best;
}

export function rowsFromXlsxSheet(sheet: unknown[][]): RawRow[] {
  if (!Array.isArray(sheet) || sheet.length === 0) return [];
  const headers = (sheet[0] as unknown[]).map((h) => String(h ?? "").trim());
  return sheet.slice(1).map((cells) => {
    const row: RawRow = {};
    headers.forEach((h, i) => {
      const value = (cells as unknown[])[i];
      row[h] = value === undefined || value === null ? "" : String(value);
    });
    return row;
  });
}

export function rowsToParsed(
  rows: RawRow[],
  source: "csv" | "xlsx" | "pdf" | "sms" | "email",
): ParsedRow[] {
  if (rows.length === 0) return [];
  const headers = Object.keys(rows[0]);
  const map = mapColumns(headers);
  const out: ParsedRow[] = [];

  for (const row of rows) {
    const getValue = (field: string) => {
      const col = map[field];
      if (!col) return "";
      const v = row[col];
      return v === undefined || v === null ? "" : String(v).trim();
    };

    let amount = parseAmount(getValue("amount"));
    let type: "income" | "expense" | "transfer" = detectDirection(
      `${getValue("type")} ${getValue("description")}`,
    );

    if (amount === null && map.debit_column && map.credit_column) {
      const debit = parseAmount(String(row[map.debit_column] ?? ""));
      const credit = parseAmount(String(row[map.credit_column] ?? ""));
      if (debit !== null && debit > 0) {
        amount = debit;
        type = "expense";
      } else if (credit !== null && credit > 0) {
        amount = credit;
        type = "income";
      }
    }

    if (amount === null) continue;

    const explicitType = getValue("type").toLowerCase();
    if (/cr|credit|deposit|income/.test(explicitType)) type = "income";
    else if (/dr|debit|payment|expense/.test(explicitType)) type = "expense";
    else if (/transfer|trf/.test(explicitType)) type = "transfer";

    const dateRaw = getValue("date");
    const date = normaliseDate(dateRaw) ?? formatToday(new Date());

    const description =
      getValue("description") || getValue("merchant") || null;
    const merchant = getValue("merchant") || extractMerchant(description ?? "") || null;

    out.push({
      type,
      amount,
      transaction_date: date,
      merchant,
      description,
      payment_method: detectPaymentMethod(`${getValue("payment_method")} ${description ?? ""}`),
      category_hint: getValue("category") || classifyCategory(`${description ?? ""} ${merchant ?? ""}`),
      source,
      confidence: dateRaw ? 0.9 : 0.72,
      raw: JSON.stringify(row).slice(0, 400),
    });
  }

  return out;
}

/* -------------------------------------------------------------------------- */
/* Deduplication                                                              */
/* -------------------------------------------------------------------------- */

/** Stable fingerprint for an imported row, used for duplicate suppression. */
export function rowFingerprint(row: ParsedRow): string {
  return fingerprint([
    row.type,
    row.amount,
    row.transaction_date,
    row.merchant ?? "",
    row.description ?? "",
    row.source,
  ]);
}

export function dedupeRows(
  rows: ParsedRow[],
  existingFingerprints: Set<string>,
  fingerprintFn: (row: ParsedRow) => string,
): DedupeResult {
  const seen = new Set<string>();
  const unique: ParsedRow[] = [];
  const duplicates: ParsedRow[] = [];

  for (const row of rows) {
    const fp = fingerprintFn(row);
    if (existingFingerprints.has(fp) || seen.has(fp)) {
      duplicates.push(row);
      continue;
    }
    seen.add(fp);
    unique.push(row);
  }

  return { unique, duplicates, total: rows.length };
}
