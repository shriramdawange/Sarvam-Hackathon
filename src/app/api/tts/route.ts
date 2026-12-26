import { NextResponse } from "next/server";
import { getRequestContext, notConfiguredResponse } from "@/lib/auth/request-user";
import { config, isSarvamConfigured, isSupabaseConfigured } from "@/lib/config";
import { textToSpeech } from "@/lib/sarvam/client";
import { finalizeUsage, reserveUsage, writeAuditLog } from "@/lib/usage/ledger";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Cookie and verified Bearer auth for web and Flutter; generated audio is not persisted. */
export async function POST(request: Request) {
  if (!isSupabaseConfigured()) return notConfiguredResponse();
  const ctx = await getRequestContext(request);
  if (!ctx) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  if (!isSarvamConfigured()) {
    return NextResponse.json({ error: "Voice playback is temporarily unavailable. Please try again later." }, { status: 503 });
  }

  const body = await request.json().catch(() => null);
  const text = String(body?.text ?? "").trim();
  const language = String(body?.language ?? "en").slice(0, 12);
  const requestedSpeaker = String(body?.speaker ?? "meera").slice(0, 30);
  if (!text) return NextResponse.json({ error: "No text provided" }, { status: 400 });
  if (text.length > 1200) return NextResponse.json({ error: "Text too long" }, { status: 413 });
  const speaker = /^[a-zA-Z0-9_-]+$/.test(requestedSpeaker) ? requestedSpeaker : "meera";

  let reservation;
  try {
    reservation = await reserveUsage(ctx.user.id, "text_to_speech", config.limits.aiPerHour);
  } catch {
    return NextResponse.json({ error: "Voice playback is temporarily unavailable. Please try again shortly." }, { status: 503 });
  }
  if (!reservation.allowed || !reservation.eventId) {
    return NextResponse.json(
      { error: "Hourly voice generation limit reached." },
      { status: 429, headers: { "Retry-After": String(reservation.retryAfterSeconds ?? 3600) } },
    );
  }

  const startedAt = Date.now();
  try {
    const result = await textToSpeech(text, language, speaker);
    await finalizeUsage(ctx.user.id, {
      eventId: reservation.eventId, status: "succeeded", provider: "sarvam",
      model: config.sarvam.ttsModel, latencyMs: Date.now() - startedAt,
      metadata: { characters: text.length, language, speaker },
    }).catch(() => undefined);
    await writeAuditLog(ctx.user.id, {
      eventType: "ai.speech.generated",
      metadata: { characters: text.length, language, speaker, latencyMs: Date.now() - startedAt },
    }).catch(() => undefined);
    return NextResponse.json(result);
  } catch {
    await finalizeUsage(ctx.user.id, {
      eventId: reservation.eventId, status: "failed", provider: "sarvam",
      model: config.sarvam.ttsModel, latencyMs: Date.now() - startedAt,
    }).catch(() => undefined);
    return NextResponse.json({ error: "Voice generation failed. Please try again." }, { status: 502 });
  }
}
