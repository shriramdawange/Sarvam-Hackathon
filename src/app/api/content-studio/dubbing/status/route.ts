import { NextResponse } from "next/server";
import { getRequestContext, notConfiguredResponse } from "@/lib/auth/request-user";
import { config, isDubbingStatusSigningConfigured, isSarvamConfigured, isSupabaseConfigured } from "@/lib/config";
import { getDubbingJobStatus } from "@/lib/sarvam/client";
import { verifyDubbingStatusToken } from "@/lib/sarvam/dubbing-token";
import { finalizeUsage, reserveUsage } from "@/lib/usage/ledger";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) return notConfiguredResponse();
  const ctx = await getRequestContext(request);
  if (!ctx) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  if (!isSarvamConfigured()) return NextResponse.json({ error: "Content Studio is not configured." }, { status: 503 });
  if (!isDubbingStatusSigningConfigured()) return NextResponse.json({ error: "DARK_SIGNING_SECRET is not configured." }, { status: 503 });

  const body = await request.json().catch(() => null);
  const token = typeof body?.statusToken === "string" ? body.statusToken : "";
  const payload = verifyDubbingStatusToken(token);
  if (!payload || payload.userId !== ctx.user.id) {
    return NextResponse.json({ error: "Invalid or expired dubbing status token." }, { status: 403 });
  }

  let reservation;
  try {
    reservation = await reserveUsage(ctx.user.id, "content_studio_status", config.limits.dubbingStatusPerHour, "sarvam", "content-studio-dubbing");
  } catch {
    return NextResponse.json({ error: "Usage controls are not ready. Apply the platform readiness migration." }, { status: 503 });
  }
  if (!reservation.allowed || !reservation.eventId) {
    return NextResponse.json({ error: "Hourly status-check limit reached. Wait before polling again." }, {
      status: 429, headers: { "Retry-After": String(reservation.retryAfterSeconds ?? 3600) },
    });
  }

  const startedAt = Date.now();
  try {
    const status = await getDubbingJobStatus(payload.jobId);
    await finalizeUsage(ctx.user.id, {
      eventId: reservation.eventId, status: "succeeded", provider: "sarvam",
      model: "content-studio-dubbing", latencyMs: Date.now() - startedAt,
    }).catch(() => undefined);
    return NextResponse.json(status, { headers: { "Cache-Control": "no-store, private" } });
  } catch {
    await finalizeUsage(ctx.user.id, {
      eventId: reservation.eventId, status: "failed", provider: "sarvam",
      model: "content-studio-dubbing", latencyMs: Date.now() - startedAt,
    }).catch(() => undefined);
    return NextResponse.json({ error: "Could not retrieve Content Studio job status." }, { status: 502 });
  }
}
