import { NextResponse } from "next/server";
import { getRequestContext, notConfiguredResponse } from "@/lib/auth/request-user";
import { config, isDubbingStatusSigningConfigured, isSarvamConfigured, isSupabaseConfigured } from "@/lib/config";
import { createDubbingJob } from "@/lib/sarvam/client";
import { createDubbingStatusToken } from "@/lib/sarvam/dubbing-token";
import { isSupportedDubbingMedia } from "@/lib/security/media";
import { finalizeUsage, reserveUsage, writeAuditLog } from "@/lib/usage/ledger";

export const runtime = "nodejs";
export const maxDuration = 60;

const LANGUAGES = new Set(["en-IN", "hi-IN", "mr-IN", "ta-IN", "te-IN", "bn-IN", "kn-IN", "ml-IN", "gu-IN", "pa-IN", "or-IN"]);
const MEDIA_TYPES = new Set([
  "video/mp4", "video/quicktime", "video/x-matroska", "video/webm",
  "audio/wav", "audio/mpeg", "audio/mp4", "audio/x-m4a",
]);

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) return notConfiguredResponse();
  const ctx = await getRequestContext(request);
  if (!ctx) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  if (!isSarvamConfigured()) return NextResponse.json({ error: "Media processing is temporarily unavailable. Please try again later." }, { status: 503 });
  if (!isDubbingStatusSigningConfigured()) return NextResponse.json({ error: "Media processing is temporarily unavailable. Please try again later." }, { status: 503 });

  const declaredLength = Number(request.headers.get("content-length") ?? 0);
  if (declaredLength > 52 * 1024 * 1024) return NextResponse.json({ error: "Media upload exceeds the 50 MB limit." }, { status: 413 });

  const form = await request.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "Could not read the media upload form." }, { status: 400 });
  const file = form.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Choose an audio or video file." }, { status: 400 });
  if (!MEDIA_TYPES.has(file.type)) return NextResponse.json({ error: "Supported formats: MP4, MOV, MKV, WebM, WAV, MP3 and M4A." }, { status: 415 });
  if (file.size < 1 || file.size > 50 * 1024 * 1024) {
    return NextResponse.json({ error: "For this web demo, media must be 50 MB or smaller." }, { status: 413 });
  }
  const signature = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  if (!isSupportedDubbingMedia(file.type, signature)) {
    return NextResponse.json({ error: "The media content does not match its declared audio/video format." }, { status: 415 });
  }

  const voiceCloneConsent = form.get("voiceCloneConsent") === "true";
  if (!voiceCloneConsent) return NextResponse.json({ error: "Confirm you have the speaker's permission before enabling voice cloning." }, { status: 400 });

  const sourceLanguage = String(form.get("sourceLanguage") ?? "auto");
  let targetLanguages: unknown;
  try { targetLanguages = JSON.parse(String(form.get("targetLanguages") ?? "[]")); } catch { targetLanguages = null; }
  if (
    !(sourceLanguage === "auto" || LANGUAGES.has(sourceLanguage)) ||
    !Array.isArray(targetLanguages) ||
    targetLanguages.length < 1 ||
    targetLanguages.length > 3 ||
    !targetLanguages.every((language) => typeof language === "string" && LANGUAGES.has(language))
  ) {
    return NextResponse.json({ error: "Choose a supported source language and 1–3 target languages." }, { status: 400 });
  }

  let reservation;
  try {
    reservation = await reserveUsage(ctx.user.id, "content_studio_dubbing", config.limits.importPerHour, "sarvam", "content-studio-dubbing");
  } catch {
    return NextResponse.json({ error: "Media processing is temporarily unavailable. Please try again shortly." }, { status: 503 });
  }
  if (!reservation.allowed || !reservation.eventId) return NextResponse.json({ error: "Hourly dubbing limit reached." }, {
    status: 429, headers: { "Retry-After": String(reservation.retryAfterSeconds ?? 3600) },
  });

  const startedAt = Date.now();
  try {
    const result = await createDubbingJob({
      file,
      sourceLanguage,
      targetLanguages: targetLanguages as string[],
    });
    await finalizeUsage(ctx.user.id, {
      eventId: reservation.eventId, status: "succeeded", provider: "sarvam",
      model: "content-studio-dubbing", latencyMs: Date.now() - startedAt,
      metadata: { mediaBytes: file.size, targetLanguages, voiceCloneConsent: true },
    }).catch(() => undefined);
    await writeAuditLog(ctx.user.id, {
      eventType: "ai.content_studio.dubbing_started",
      resourceType: "dubbing_job",
      resourceId: result.jobId,
      metadata: { mediaBytes: file.size, targetLanguages },
    }).catch(() => undefined);
    return NextResponse.json({
      jobId: result.jobId,
      statusToken: createDubbingStatusToken(ctx.user.id, result.jobId),
      status: result.status,
    });
  } catch {
    await finalizeUsage(ctx.user.id, {
      eventId: reservation.eventId, status: "failed", provider: "sarvam",
      model: "content-studio-dubbing", latencyMs: Date.now() - startedAt,
    }).catch(() => undefined);
    return NextResponse.json({ error: "Could not start media processing. Please try again." }, { status: 502 });
  }
}
