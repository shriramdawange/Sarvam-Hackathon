import { NextResponse } from "next/server";
import { z } from "zod";
import { getRequestContext, notConfiguredResponse } from "@/lib/auth/request-user";
import { config, isSarvamConfigured, isSupabaseConfigured } from "@/lib/config";
import { createEmbeddings } from "@/lib/sarvam/client";
import { finalizeUsage, reserveUsage, writeAuditLog } from "@/lib/usage/ledger";

export const dynamic = "force-dynamic";
export const maxDuration = 45;

const schema = z.object({
  query: z.string().trim().min(1).max(1000),
  documents: z.array(z.string().trim().min(1).max(4000)).min(1).max(30),
});

function cosine(a: number[], b: number[]) {
  if (a.length !== b.length || a.length === 0) return 0;
  let dot = 0, aa = 0, bb = 0;
  for (let i = 0; i < a.length; i++) { dot += a[i] * b[i]; aa += a[i] * a[i]; bb += b[i] * b[i]; }
  return aa && bb ? dot / (Math.sqrt(aa) * Math.sqrt(bb)) : 0;
}

/** Embeds caller-owned text and ranks it by semantic relevance; no data is persisted. */
export async function POST(request: Request) {
  if (!isSupabaseConfigured()) return notConfiguredResponse();
  const ctx = await getRequestContext(request);
  if (!ctx) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  if (!isSarvamConfigured()) return NextResponse.json({ error: "Search is temporarily unavailable. Please try again later." }, { status: 503 });

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Provide a query and 1–30 text snippets." }, { status: 400 });

  let reservation;
  try {
    reservation = await reserveUsage(ctx.user.id, "embedding", config.limits.aiPerHour, "sarvam", "embeddinggemma-2");
  } catch {
    return NextResponse.json({ error: "Search is temporarily unavailable. Please try again shortly." }, { status: 503 });
  }
  if (!reservation.allowed || !reservation.eventId) return NextResponse.json({ error: "You have reached the hourly search limit. Please try again later." }, {
    status: 429, headers: { "Retry-After": String(reservation.retryAfterSeconds ?? 3600) },
  });

  const startedAt = Date.now();
  try {
    const input = [
      `task: search result | query: ${parsed.data.query}`,
      ...parsed.data.documents.map((document) => `title: none | text: ${document}`),
    ];
    const embeddingResult = await createEmbeddings(input);
    const vectors = embeddingResult.vectors;
    const ranked = parsed.data.documents.map((text, index) => ({
      text, score: cosine(vectors[0], vectors[index + 1]),
    })).sort((a, b) => b.score - a.score).slice(0, 5);
    await finalizeUsage(ctx.user.id, {
      eventId: reservation.eventId, status: "succeeded", provider: "sarvam",
      model: embeddingResult.model, inputTokens: embeddingResult.inputTokens, latencyMs: Date.now() - startedAt,
      metadata: { queryCount: 1, documentCount: parsed.data.documents.length },
    }).catch(() => undefined);
    await writeAuditLog(ctx.user.id, {
      eventType: "ai.semantic_search.completed",
      metadata: { documentCount: parsed.data.documents.length },
    }).catch(() => undefined);
    return NextResponse.json({ model: embeddingResult.model, results: ranked });
  } catch {
    await finalizeUsage(ctx.user.id, {
      eventId: reservation.eventId, status: "failed", provider: "sarvam",
      model: "embeddinggemma-2", latencyMs: Date.now() - startedAt,
    }).catch(() => undefined);
    return NextResponse.json({ error: "Semantic search failed." }, { status: 502 });
  }
}
