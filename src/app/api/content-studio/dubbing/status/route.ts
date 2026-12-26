import { NextResponse } from "next/server";
import { getRequestContext, notConfiguredResponse } from "@/lib/auth/request-user";
import { isSarvamConfigured, isSupabaseConfigured } from "@/lib/config";
import { getDubbingJobStatus } from "@/lib/sarvam/client";
import { verifyDubbingStatusToken } from "@/lib/sarvam/dubbing-token";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) return notConfiguredResponse();
  const ctx = await getRequestContext(request);
  if (!ctx) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  if (!isSarvamConfigured()) return NextResponse.json({ error: "Content Studio is not configured." }, { status: 503 });

  const body = await request.json().catch(() => null);
  const token = typeof body?.statusToken === "string" ? body.statusToken : "";
  const payload = verifyDubbingStatusToken(token);
  if (!payload || payload.userId !== ctx.user.id) {
    return NextResponse.json({ error: "Invalid or expired dubbing status token." }, { status: 403 });
  }

  try {
    const status = await getDubbingJobStatus(payload.jobId);
    return NextResponse.json(status);
  } catch {
    return NextResponse.json({ error: "Could not retrieve Content Studio job status." }, { status: 502 });
  }
}
