import { NextResponse } from "next/server";
import { z } from "zod";
import { getRequestContext, notConfiguredResponse } from "@/lib/auth/request-user";
import { config, isSarvamConfigured, isSupabaseConfigured } from "@/lib/config";
import { tokenFactoryCompletion } from "@/lib/sarvam/client";
import { finalizeUsage, reserveUsage, writeAuditLog } from "@/lib/usage/ledger";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const schema = z.object({
  question: z.string().trim().min(1).max(2000),
  context: z.string().max(5000).optional().default(""),
});

/** Calls a distinct open-weight Token Factory model for a user-requested second opinion. */
export async function POST(request: Request) {
  if (!isSupabaseConfigured()) return notConfiguredResponse();
  const ctx = await getRequestContext(request);
  if (!ctx) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  if (!isSarvamConfigured()) return NextResponse.json({ error: "A second opinion is temporarily unavailable. Please try again later." }, { status: 503 });

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Provide a question and optional context." }, { status: 400 });

  let reservation;
  try {
    reservation = await reserveUsage(ctx.user.id, "token_factory", config.limits.aiPerHour, "sarvam", config.sarvam.tokenFactoryModel);
  } catch {
    return NextResponse.json({ error: "A second opinion is temporarily unavailable. Please try again shortly." }, { status: 503 });
  }
  if (!reservation.allowed || !reservation.eventId) return NextResponse.json({ error: "You have reached the hourly second-opinion limit. Please try again later." }, {
    status: 429, headers: { "Retry-After": String(reservation.retryAfterSeconds ?? 3600) },
  });

  const startedAt = Date.now();
  try {
    const result = await tokenFactoryCompletion([
      { role: "system", content: "You are DARK's financial-analysis second-opinion model. Use only the supplied context. Never invent balances, dates, prices, or transactions. Distinguish recorded facts from assumptions. Do not give investment, tax, credit, or regulated financial advice. If context is insufficient, say so." },
      { role: "user", content: `Question: ${parsed.data.question}\n\nContext:\n${parsed.data.context || "No additional context supplied."}` },
    ], { temperature: 0.2, maxTokens: 1000 });
    await finalizeUsage(ctx.user.id, {
      eventId: reservation.eventId, status: "succeeded", provider: "sarvam",
      model: result.model, inputTokens: result.usage?.promptTokens ?? 0,
      outputTokens: result.usage?.completionTokens ?? 0, latencyMs: Date.now() - startedAt,
    }).catch(() => undefined);
    await writeAuditLog(ctx.user.id, {
      eventType: "ai.token_factory.second_opinion",
      metadata: { model: result.model, latencyMs: Date.now() - startedAt },
    }).catch(() => undefined);
    return NextResponse.json({ answer: result.content, model: result.model, usage: result.usage ?? null });
  } catch {
    await finalizeUsage(ctx.user.id, {
      eventId: reservation.eventId, status: "failed", provider: "sarvam",
      model: config.sarvam.tokenFactoryModel, latencyMs: Date.now() - startedAt,
    }).catch(() => undefined);
    return NextResponse.json({ error: "The second opinion could not be completed. Please try again." }, { status: 502 });
  }
}
