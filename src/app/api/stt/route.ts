import { NextResponse } from "next/server";
import { getRequestContext, notConfiguredResponse } from "@/lib/auth/request-user";
import { config, isSarvamConfigured, isSupabaseConfigured } from "@/lib/config";
import { speechToText } from "@/lib/sarvam/client";
import { finalizeUsage, reserveUsage, writeAuditLog } from "@/lib/usage/ledger";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Cookie and verified Bearer auth for web and Flutter; audio is processed in memory only. */
export async function POST(request: Request) {
  if (!isSupabaseConfigured()) return notConfiguredResponse();
  const ctx = await getRequestContext(request);
  if (!ctx) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  if (!isSarvamConfigured()) {
    return NextResponse.json({ error: "Voice input is temporarily unavailable. Please try again later." }, { status: 503 });
  }

  const form = await request.formData().catch(() => null);
  const file = form?.get("audio");
  if (!(file instanceof Blob)) return NextResponse.json({ error: "No audio provided" }, { status: 400 });
  if (file.size === 0 || file.size > 25 * 1024 * 1024) {
    return NextResponse.json({ error: "Audio must be between 1 byte and 25 MB." }, { status: 413 });
  }

  const language = String(form?.get("language") ?? "en").slice(0, 12);
  let reservation;
  try {
    reservation = await reserveUsage(ctx.user.id, "speech_to_text", config.limits.aiPerHour);
  } catch {
    return NextResponse.json({ error: "Voice input is temporarily unavailable. Please try again shortly." }, { status: 503 });
  }
  if (!reservation.allowed || !reservation.eventId) {
    return NextResponse.json(
      { error: "Hourly speech recognition limit reached." },
      { status: 429, headers: { "Retry-After": String(reservation.retryAfterSeconds ?? 3600) } },
    );
  }

  const startedAt = Date.now();
  try {
    const result = await speechToText(file, language);
    await finalizeUsage(ctx.user.id, {
      eventId: reservation.eventId, status: "succeeded", provider: "sarvam",
      model: config.sarvam.sttModel, latencyMs: Date.now() - startedAt,
      metadata: { audioBytes: file.size, language: result.language },
    }).catch(() => undefined);
    await writeAuditLog(ctx.user.id, {
      eventType: "ai.speech.transcribed",
      metadata: { audioBytes: file.size, language: result.language, latencyMs: Date.now() - startedAt },
    }).catch(() => undefined);
    return NextResponse.json(result);
  } catch {
    await finalizeUsage(ctx.user.id, {
      eventId: reservation.eventId, status: "failed", provider: "sarvam",
      model: config.sarvam.sttModel, latencyMs: Date.now() - startedAt,
    }).catch(() => undefined);
    return NextResponse.json({ error: "Speech recognition failed. Please try again." }, { status: 502 });
  }
}
