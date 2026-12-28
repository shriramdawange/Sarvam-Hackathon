import { NextResponse } from "next/server";
import { createSupabaseServerClient, getCurrentUser } from "@/lib/supabase/server";
import { checkRateLimit, rateLimitRouteResponse, RATE_LIMITS } from "@/lib/security/rate-limit";
import { textToSpeech } from "@/lib/sarvam/client";
import { isSarvamConfigured } from "@/lib/config";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Voice output: returns base64 audio rendered by Sarvam Bulbul v4 Flash.
 * The client plays it locally; nothing is persisted.
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });

  const limited = rateLimitRouteResponse(
    await checkRateLimit(await createSupabaseServerClient(), RATE_LIMITS.speech),
  );
  if (limited) return limited;

  if (!isSarvamConfigured()) {
    return NextResponse.json(
      { error: "Voice output is not configured. Set SARVAM_API_KEY to enable spoken answers." },
      { status: 503 },
    );
  }

  const body = await request.json().catch(() => null);
  const text = String(body?.text ?? "").trim();
  const language = String(body?.language ?? "en");
  const speaker = String(body?.speaker ?? "meera");

  if (!text) return NextResponse.json({ error: "No text provided" }, { status: 400 });
  if (text.length > 1200) return NextResponse.json({ error: "Text too long" }, { status: 413 });

  const result = await textToSpeech(text, language, speaker);
  return NextResponse.json(result);
}
