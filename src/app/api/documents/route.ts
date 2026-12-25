import { isSupabaseConfigured } from "@/lib/config";
import { NextResponse } from "next/server";
import { getRequestContext, notConfiguredResponse } from "@/lib/auth/request-user";
import { extractDocumentText } from "@/lib/sarvam/client";
import { isSarvamConfigured, config } from "@/lib/config";
import { finalizeUsage, reserveUsage, writeAuditLog } from "@/lib/usage/ledger";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const ALLOWED = new Set(["application/pdf", "image/png", "image/jpeg"]);

/**
 * Extracts text from an uploaded statement or receipt using Sarvam document understanding.
 * Server-side only. The file is processed in memory and never stored. Returns text for review;
 * nothing is written to the ledger from this route.
 */
export async function POST(request: Request) {
  if (!isSupabaseConfigured()) return notConfiguredResponse();
  const ctx = await getRequestContext(request);
  if (!ctx) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });

  if (!isSarvamConfigured()) {
    return NextResponse.json(
      { error: "Document extraction is not configured. Set SARVAM_API_KEY." },
      { status: 503 },
    );
  }

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "No file provided" }, { status: 400 });
  if (!ALLOWED.has(file.type)) {
    return NextResponse.json({ error: "Upload a PDF, PNG or JPEG file." }, { status: 415 });
  }
  if (file.size > config.limits.maxImportFileMb * 1024 * 1024) {
    return NextResponse.json({ error: `File is larger than ${config.limits.maxImportFileMb} MB.` }, { status: 413 });
  }

  const header = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  const isPdf = file.type === "application/pdf" &&
    header[0] === 0x25 && header[1] === 0x50 && header[2] === 0x44 && header[3] === 0x46;
  const isPng = file.type === "image/png" &&
    header[0] === 0x89 && header[1] === 0x50 && header[2] === 0x4e && header[3] === 0x47;
  const isJpeg = file.type === "image/jpeg" && header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
  if (!isPdf && !isPng && !isJpeg) {
    return NextResponse.json({ error: "The file content does not match its PDF, PNG or JPEG type." }, { status: 415 });
  }

  let reservation;
  try {
    reservation = await reserveUsage(ctx.user.id, "document_extract", config.limits.importPerHour);
  } catch {
    return NextResponse.json(
      { error: "Usage controls are not ready. Apply the platform readiness migration before using document extraction." },
      { status: 503 },
    );
  }
  if (!reservation.allowed || !reservation.eventId) {
    return NextResponse.json(
      { error: "Hourly document extraction limit reached. Please try again later." },
      { status: 429, headers: { "Retry-After": String(reservation.retryAfterSeconds ?? 3600) } },
    );
  }

  const startedAt = Date.now();
  const base64 = Buffer.from(await file.arrayBuffer()).toString("base64");
  try {
    const text = await extractDocumentText(base64, file.type);
    await finalizeUsage(ctx.user.id, {
      eventId: reservation.eventId,
      status: "succeeded",
      provider: "sarvam",
      model: config.sarvam.visionModel,
      latencyMs: Date.now() - startedAt,
    }).catch(() => undefined);
    await writeAuditLog(ctx.user.id, {
      eventType: "ai.document.extracted",
      metadata: { mimeType: file.type, sizeBytes: file.size, latencyMs: Date.now() - startedAt },
    }).catch(() => undefined);
    return NextResponse.json({ text, fileName: file.name });
  } catch {
    await finalizeUsage(ctx.user.id, {
      eventId: reservation.eventId,
      status: "failed",
      provider: "sarvam",
      model: config.sarvam.visionModel,
      latencyMs: Date.now() - startedAt,
    }).catch(() => undefined);
    return NextResponse.json(
      { error: "Could not read this document. Try a clearer file or paste the text instead." },
      { status: 502 },
    );
  }
}
