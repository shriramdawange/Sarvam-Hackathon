import { NextResponse } from "next/server";
import { createSupabaseServerClient, getCurrentUser } from "@/lib/supabase/server";
import { checkRateLimit, rateLimitRouteResponse, RATE_LIMITS } from "@/lib/security/rate-limit";
import { speechToText } from "@/lib/sarvam/client";
import { isSarvamConfigured } from "@/lib/config";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Voice input: accepts an audio blob (multipart/form-data) and returns a
 * transcript produced by Sarvam Saaras v4. No audio is stored.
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
      { error: "Speech recognition is not configured. Set SARVAM_API_KEY to enable voice input." },
      { status: 503 },
    );
  }

  const form = await request.formData().catch(() => null);
  const file = form?.get("audio");
  if (!file || !(file instanceof Blob)) {
    return NextResponse.json({ error: "No audio provided" }, { status: 400 });
  }
  if (file.size > 25 * 1024 * 1024) {
    return NextResponse.json({ error: "Audio too large" }, { status: 413 });
  }

  const language = String(form?.get("language") ?? "en");
  const result = await speechToText(file, language);
  return NextResponse.json(result);
}
