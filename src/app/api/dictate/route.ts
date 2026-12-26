import { NextResponse } from "next/server";
import { getRequestContext, notConfiguredResponse } from "@/lib/auth/request-user";
import { config, isSarvamConfigured, isSupabaseConfigured } from "@/lib/config";
import { dictateAudio } from "@/lib/sarvam/client";
import { finalizeUsage, reserveUsage, writeAuditLog } from "@/lib/usage/ledger";

export const runtime = "nodejs";
export const maxDuration = 45;

/** Turns a short voice note into cleaned text plus an uncommitted transaction draft. */
export async function POST(request: Request) {
  if (!isSupabaseConfigured()) return notConfiguredResponse();
  const ctx = await getRequestContext(request);
  if (!ctx) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  if (!isSarvamConfigured()) return NextResponse.json({ error: "Voice note processing is temporarily unavailable. Please try again later." }, { status: 503 });

  const form = await request.formData().catch(() => null);
  const file = form?.get("audio");
  if (!(file instanceof Blob)) return NextResponse.json({ error: "No audio provided" }, { status: 400 });
  if (file.size === 0 || file.size > 10_000_000) {
    return NextResponse.json({ error: "Dictate accepts audio up to 10 MB and 30 seconds." }, { status: 413 });
  }

  const language = String(form?.get("language") ?? "auto").slice(0, 12);
  let reservation;
  try {
    reservation = await reserveUsage(ctx.user.id, "dictate", config.limits.aiPerHour, "sarvam", "dictate-v1");
  } catch {
    return NextResponse.json({ error: "Voice note processing is temporarily unavailable. Please try again shortly." }, { status: 503 });
  }
  if (!reservation.allowed || !reservation.eventId) {
    return NextResponse.json({ error: "Hourly Dictate limit reached." }, {
      status: 429, headers: { "Retry-After": String(reservation.retryAfterSeconds ?? 3600) },
    });
  }

  const startedAt = Date.now();
  try {
    const fileName = file instanceof File ? file.name : "voice-note.webm";
    const result = await dictateAudio(file, fileName, language);
    await finalizeUsage(ctx.user.id, {
      eventId: reservation.eventId, status: "succeeded", provider: "sarvam",
      model: result.model ?? "dictate-v1", inputTokens: result.usage?.llm_input_tokens ?? 0,
      outputTokens: result.usage?.llm_output_tokens ?? 0, latencyMs: Date.now() - startedAt,
      metadata: { durationSeconds: result.usage?.audio_duration_s ?? null, degraded: result.degraded ?? null },
    }).catch(() => undefined);
    await writeAuditLog(ctx.user.id, {
      eventType: "ai.dictate.completed",
      metadata: { durationSeconds: result.usage?.audio_duration_s ?? null, degraded: result.degraded ?? null },
    }).catch(() => undefined);
    return NextResponse.json({
      text: result.text ?? "",
      transcript: result.transcript ?? "",
      output: result.output?.text ?? null,
      language: result.language_code ?? null,
      corrections: result.corrections ?? [],
      degraded: result.degraded ?? null,
      requestId: result.request_id ?? null,
    });
  } catch {
    await finalizeUsage(ctx.user.id, {
      eventId: reservation.eventId, status: "failed", provider: "sarvam",
      model: "dictate-v1", latencyMs: Date.now() - startedAt,
    }).catch(() => undefined);
    return NextResponse.json({ error: "Dictate could not process this recording." }, { status: 502 });
  }
}
