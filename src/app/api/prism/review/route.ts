import { NextResponse } from "next/server";
import { z } from "zod";
import { getRequestContext, notConfiguredResponse } from "@/lib/auth/request-user";
import { config, isSarvamConfigured, isSupabaseConfigured } from "@/lib/config";
import { prismDecision } from "@/lib/sarvam/client";
import { finalizeUsage, reserveUsage, writeAuditLog } from "@/lib/usage/ledger";

export const dynamic = "force-dynamic";
export const maxDuration = 45;

const schema = z.object({ note: z.string().trim().min(3).max(4000) });

/** Prism provides calibrated triage probabilities; it never labels a transaction as fraud. */
export async function POST(request: Request) {
  if (!isSupabaseConfigured()) return notConfiguredResponse();
  const ctx = await getRequestContext(request);
  if (!ctx) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  if (!isSarvamConfigured()) return NextResponse.json({ error: "Note review is temporarily unavailable. Please try again later." }, { status: 503 });

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Provide a financial note up to 4,000 characters." }, { status: 400 });

  let reservation;
  try {
    reservation = await reserveUsage(ctx.user.id, "prism_decision", config.limits.aiPerHour, "sarvam", "sarvam-prism");
  } catch {
    return NextResponse.json({ error: "Note review is temporarily unavailable. Please try again shortly." }, { status: 503 });
  }
  if (!reservation.allowed || !reservation.eventId) return NextResponse.json({ error: "You have reached the hourly review limit. Please try again later." }, {
    status: 429, headers: { "Retry-After": String(reservation.retryAfterSeconds ?? 3600) },
  });

  const startedAt = Date.now();
  try {
    const result = await prismDecision(parsed.data.note, {
      review_level: {
        type: "choice",
        instructions: "How much human review does this financial note need? Assess only ambiguity, missing information, conflicting details, or a possible data-entry concern. Do not infer fraud or make a credit decision.",
        criteria: {
          routine: "The note is clear and internally consistent; ordinary review is sufficient.",
          needs_review: "One or more details are unclear or need confirmation.",
          urgent_review: "The note contains a material conflict or potential immediate financial-data risk that should be checked promptly.",
        },
      },
      missing_details: {
        type: "noul",
        instructions: "Does this note omit information needed to create an accurate transaction record?",
      },
    });
    await finalizeUsage(ctx.user.id, {
      eventId: reservation.eventId, status: "succeeded", provider: "sarvam", model: "sarvam-prism",
      inputTokens: result.usage?.input_tokens ?? 0, outputTokens: 0, latencyMs: Date.now() - startedAt,
    }).catch(() => undefined);
    await writeAuditLog(ctx.user.id, {
      eventType: "ai.prism.reviewed",
      metadata: { reviewLevel: result.answers.review_level?.choice ?? null },
    }).catch(() => undefined);
    return NextResponse.json({ model: result.model, answers: result.answers });
  } catch {
    await finalizeUsage(ctx.user.id, {
      eventId: reservation.eventId, status: "failed", provider: "sarvam", model: "sarvam-prism",
      latencyMs: Date.now() - startedAt,
    }).catch(() => undefined);
    return NextResponse.json({ error: "The note could not be reviewed. Please try again." }, { status: 502 });
  }
}
