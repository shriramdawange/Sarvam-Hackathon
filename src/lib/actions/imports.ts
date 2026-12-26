"use server";

import { createSupabaseServerClient, requireUser } from "@/lib/supabase/server";
import {
  dedupeRows,
  rowsToParsed,
  rowFingerprint,
  type ParsedRow,
} from "@/lib/imports/engine";
import { transactionSchema } from "@/lib/validation";
import { config } from "@/lib/config";
import { finalizeUsage, reserveUsage, writeAuditLog } from "@/lib/usage/ledger";

export interface ImportPreview {
  rows: ParsedRow[];
  unique: ParsedRow[];
  duplicates: ParsedRow[];
  total: number;
  error?: string;
}

/**
 * Normalise client-parsed statement rows and compute a deduplicated preview.
 * Nothing is written to the database until `confirmImport` is called.
 */
export async function previewImportRows(
  rawRows: unknown[],
  source: "csv" | "xlsx" | "pdf" | "sms" | "email",
): Promise<ImportPreview> {
  if (!Array.isArray(rawRows)) return { rows: [], unique: [], duplicates: [], total: 0, error: "Invalid payload" };
  if (rawRows.length === 0) return { rows: [], unique: [], duplicates: [], total: 0, error: "No rows found in file" };

  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  let reservation;
  try {
    reservation = await reserveUsage(user.id, "import_preview", config.limits.importPerHour, "local", "local-parser");
  } catch {
    return { rows: [], unique: [], duplicates: [], total: 0, error: "Import is temporarily unavailable. Please try again shortly." };
  }
  if (!reservation.allowed || !reservation.eventId) {
    return { rows: [], unique: [], duplicates: [], total: 0, error: "Hourly import preview limit reached. Please try again later." };
  }

  const parsed = rowsToParsed(rawRows as Record<string, string>[], source);
  const existing = await supabase
    .from("transactions")
    .select("fingerprint")
    .eq("user_id", user.id)
    .not("fingerprint", "is", null);

  const existingFingerprints = new Set(
    (existing.data ?? []).map((r) => String((r as { fingerprint: string | null }).fingerprint)),
  );

  const { unique, duplicates } = dedupeRows(parsed, existingFingerprints, rowFingerprint);
  await finalizeUsage(user.id, {
    eventId: reservation.eventId, status: "succeeded", provider: "local",
    metadata: { source, rowCount: parsed.length },
  }).catch(() => undefined);
  await writeAuditLog(user.id, {
    eventType: "finance.import.previewed",
    metadata: { source, rowCount: parsed.length, uniqueCount: unique.length },
  }).catch(() => undefined);
  return { rows: parsed, unique, duplicates, total: parsed.length };
}

/** Parse pasted SMS/email text into a deduplicated preview. */
export async function previewTextImport(
  text: string,
  source: "sms" | "email",
): Promise<ImportPreview> {
  const trimmed = (text ?? "").trim();
  if (!trimmed) return { rows: [], unique: [], duplicates: [], total: 0, error: "Paste some text first" };
  if (trimmed.length > 200_000) {
    return { rows: [], unique: [], duplicates: [], total: 0, error: "Text is too long" };
  }

  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  let reservation;
  try {
    reservation = await reserveUsage(user.id, "import_preview", config.limits.importPerHour, "local", "local-parser");
  } catch {
    return { rows: [], unique: [], duplicates: [], total: 0, error: "Import is temporarily unavailable. Please try again shortly." };
  }
  if (!reservation.allowed || !reservation.eventId) {
    return { rows: [], unique: [], duplicates: [], total: 0, error: "Hourly import preview limit reached. Please try again later." };
  }

  const { parseEmailText, parseSmsText } = await import("@/lib/imports/engine");
  const parsed = source === "sms" ? parseSmsText(trimmed) : parseEmailText(trimmed);

  const existing = await supabase
    .from("transactions")
    .select("fingerprint")
    .eq("user_id", user.id)
    .not("fingerprint", "is", null);
  const existingFingerprints = new Set(
    (existing.data ?? []).map((r) => String((r as { fingerprint: string | null }).fingerprint)),
  );

  const { unique, duplicates } = dedupeRows(parsed, existingFingerprints, rowFingerprint);
  await finalizeUsage(user.id, {
    eventId: reservation.eventId, status: "succeeded", provider: "local",
    metadata: { source, rowCount: parsed.length },
  }).catch(() => undefined);
  await writeAuditLog(user.id, {
    eventType: "finance.import.previewed",
    metadata: { source, rowCount: parsed.length, uniqueCount: unique.length },
  }).catch(() => undefined);
  return { rows: parsed, unique, duplicates, total: parsed.length };
}

/** Persist approved rows and record the import batch. */
export async function confirmImport(rows: unknown[], source: "csv" | "xlsx" | "pdf" | "sms" | "email"): Promise<
  | { ok: true; inserted: number; batchId: string }
  | { ok: false; error: string }
> {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();

  const parsed = rowsToParsed(
    (rows as ParsedRow[]).map((r) => ({
      ...(r as unknown as Record<string, string>),
    })),
    source,
  );

  if (parsed.length === 0) return { ok: false, error: "Nothing to import" };

  let reservation;
  try {
    reservation = await reserveUsage(user.id, "import_confirm", config.limits.importPerHour, "local", "local-importer");
  } catch {
    return { ok: false, error: "Import is temporarily unavailable. Please try again shortly." };
  }
  if (!reservation.allowed || !reservation.eventId) {
    return { ok: false, error: "Hourly import confirmation limit reached. Please try again later." };
  }

  const existing = await supabase
    .from("transactions")
    .select("fingerprint")
    .eq("user_id", user.id)
    .not("fingerprint", "is", null);
  const existingFingerprints = new Set(
    (existing.data ?? []).map((r) => String((r as { fingerprint: string | null }).fingerprint)),
  );
  const { unique, duplicates } = dedupeRows(parsed, existingFingerprints, rowFingerprint);

  const batch = await supabase
    .from("import_batches")
    .insert({
      user_id: user.id,
      source_type: source,
      file_name: null,
      row_count: parsed.length,
      inserted_count: 0,
      duplicate_count: duplicates.length,
      skipped_count: 0,
      status: "imported",
      errors: null,
    })
    .select("*")
    .maybeSingle();

  const payload = unique.map((row) => {
    const mapped = transactionSchema.parse({
      type: row.type,
      amount: row.amount,
      transaction_date: row.transaction_date,
      merchant: row.merchant ?? undefined,
      description: row.description ?? undefined,
      payment_method: row.payment_method ?? undefined,
      source,
    });
    return {
      user_id: user.id,
      type: mapped.type,
      amount: mapped.amount,
      currency: "INR",
      transaction_date: mapped.transaction_date,
      occurred_at: new Date().toISOString(),
      payment_method: mapped.payment_method ?? null,
      merchant: mapped.merchant ?? row.merchant ?? null,
      description: mapped.description ?? row.description ?? null,
      source,
      fingerprint: rowFingerprint(row),
      import_batch_id: batch?.data?.id ?? null,
      category_id: null,
      account_id: null,
      excluded_from_spending: false,
      is_refund: false,
      status: "posted",
    };
  });

  if (payload.length > 0) {
    const { error } = await supabase.from("transactions").insert(payload);
    if (error) {
      await finalizeUsage(user.id, {
        eventId: reservation.eventId, status: "failed", provider: "local",
        metadata: { source, rowCount: parsed.length, reason: "transaction_insert_failed" },
      }).catch(() => undefined);
      return { ok: false, error: "Could not import your transactions. Please check the file and try again." };
    }
  }

  if (batch?.data?.id) {
    await supabase
      .from("import_batches")
      .update({ inserted_count: payload.length })
      .eq("id", batch.data.id)
      .eq("user_id", user.id);
  }

  await finalizeUsage(user.id, {
    eventId: reservation.eventId, status: "succeeded", provider: "local",
    metadata: { source, rowCount: parsed.length, insertedCount: payload.length, duplicateCount: duplicates.length },
  }).catch(() => undefined);
  await writeAuditLog(user.id, {
    eventType: "finance.import.confirmed",
    metadata: { source, rowCount: parsed.length, insertedCount: payload.length, duplicateCount: duplicates.length },
  }).catch(() => undefined);
  return { ok: true, inserted: payload.length, batchId: batch?.data?.id ?? "" };
}

/** Export the user's transactions as CSV (data portability). */
export async function exportTransactions(): Promise<
  | { ok: true; csv: string; filename: string }
  | { ok: false; error: string }
> {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("transactions")
    .select("*")
    .eq("user_id", user.id)
    .order("transaction_date", { ascending: false });

  if (error) return { ok: false, error: "Could not prepare your export. Please try again." };

  const header = [
    "date",
    "type",
    "amount",
    "category",
    "account",
    "payment_method",
    "merchant",
    "description",
    "source",
  ];
  const lines = (data ?? []).map((t) =>
    [
      t.transaction_date,
      t.type,
      String(t.amount),
      "",
      "",
      t.payment_method ?? "",
      (t.merchant ?? "").replaceAll(",", " "),
      (t.description ?? "").replaceAll(",", " "),
      t.source,
    ].join(","),
  );

  return {
    ok: true,
    csv: [header.join(","), ...lines].join("\n"),
    filename: `dark-transactions-${new Date().toISOString().slice(0, 10)}.csv`,
  };
}

/** Delete every record belonging to the user (right to erasure). */
export async function deleteAllUserData(): Promise<{ ok: boolean; error?: string }> {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const tables = [
    "transactions",
    "financial_accounts",
    "loans",
    "loan_repayments",
    "emi_schedules",
    "recurring_payments",
    "budgets",
    "savings_goals",
    "goal_contributions",
    "import_batches",
    "ai_conversations",
    "ai_messages",
    "financial_snapshots",
  ] as const;

  for (const table of tables) {
    const { error } = await supabase.from(table).delete().eq("user_id", user.id);
    if (error) return { ok: false, error: "Could not delete all of your data. Please try again." };
  }
  void config;
  return { ok: true };
}
