import { NextResponse } from "next/server";
import { z } from "zod";
import { getRequestContext, notConfiguredResponse } from "@/lib/auth/request-user";
import { config, isSarvamConfigured, isSupabaseConfigured } from "@/lib/config";
import { translateText } from "@/lib/sarvam/client";
import { finalizeUsage, reserveUsage, writeAuditLog } from "@/lib/usage/ledger";

export const dynamic = "force-dynamic";

const LANGUAGES = new Set(["en-IN", "hi-IN", "mr-IN", "ta-IN", "te-IN", "bn-IN", "kn-IN", "ml-IN", "gu-IN", "pa-IN", "or-IN"]);
const schema = z.object({
  text: z.string().trim().min(1).max(5000),
  sourceLanguage: z.string().refine((value) => value === "auto" || LANGUAGES.has(value)),
  targetLanguage: z.string().refine((value) => LANGUAGES.has(value)),
});

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) return notConfiguredResponse();
  const ctx = await getRequestContext(request);
  if (!ctx) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  if (!isSarvamConfigured()) return NextResponse.json({ error: "Translation is temporarily unavailable. Please try again later." }, { status: 503 });

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Provide text and supported source/target languages." }, { status: 400 });
  if (parsed.data.sourceLanguage === parsed.data.targetLanguage) {
    return NextResponse.json({ error: "Choose different source and target languages." }, { status: 400 });
  }

  let reservation;
  try {
    reservation = await reserveUsage(ctx.user.id, "translate", config.limits.aiPerHour, "sarvam", config.sarvam.translateModel);
  } catch {
    return NextResponse.json({ error: "Translation is temporarily unavailable. Please try again shortly." }, { status: 503 });
  }
  if (!reservation.allowed || !reservation.eventId) return NextResponse.json({ error: "You have reached the hourly translation limit. Please try again later." }, {
    status: 429, headers: { "Retry-After": String(reservation.retryAfterSeconds ?? 3600) },
  });

  const startedAt = Date.now();
  try {
    const translation = await translateText(parsed.data.text, parsed.data.sourceLanguage, parsed.data.targetLanguage);
    await finalizeUsage(ctx.user.id, {
      eventId: reservation.eventId, status: "succeeded", provider: "sarvam",
      model: config.sarvam.translateModel, latencyMs: Date.now() - startedAt,
      metadata: { characters: parsed.data.text.length, source: parsed.data.sourceLanguage, target: parsed.data.targetLanguage },
    }).catch(() => undefined);
    await writeAuditLog(ctx.user.id, {
      eventType: "ai.translation.completed",
      metadata: { characters: parsed.data.text.length, source: parsed.data.sourceLanguage, target: parsed.data.targetLanguage },
    }).catch(() => undefined);
    return NextResponse.json({ translation, model: config.sarvam.translateModel });
  } catch {
    await finalizeUsage(ctx.user.id, {
      eventId: reservation.eventId, status: "failed", provider: "sarvam",
      model: config.sarvam.translateModel, latencyMs: Date.now() - startedAt,
    }).catch(() => undefined);
    return NextResponse.json({ error: "Translation failed. Please retry." }, { status: 502 });
  }
}
