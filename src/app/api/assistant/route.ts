import { config, isSarvamConfigured, isSupabaseConfigured } from "@/lib/config";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getRequestContext, notConfiguredResponse } from "@/lib/auth/request-user";
import { getFinanceDatasetWith, ALL_TIME_START, ALL_TIME_END } from "@/lib/data";
import { runAgent, type AgentResponse } from "@/lib/agent/engine";
import { finalizeUsage, reserveUsage, writeAuditLog } from "@/lib/usage/ledger";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const bodySchema = z.object({
  question: z.string().trim().min(1).max(2000),
  conversationId: z.string().uuid().nullable().optional(),
});

/**
 * Companion chat for the Flutter app. Same agent loop, tools and approval rules as
 * the web assistant. Write actions are returned as proposals and are never executed here.
 */
export async function POST(request: Request) {
  if (!isSupabaseConfigured()) return notConfiguredResponse();
  const ctx = await getRequestContext(request);
  if (!ctx) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Ask a question of up to 2000 characters." }, { status: 400 });
  }
  const { question } = parsed.data;
  const { supabase, user } = ctx;

  let reservation;
  try {
    reservation = await reserveUsage(
      user.id,
      "assistant",
      config.limits.aiPerHour,
      isSarvamConfigured() ? "sarvam" : "local",
      isSarvamConfigured() ? config.sarvam.chatModel : "local",
    );
  } catch {
    return NextResponse.json(
      { error: "Usage controls are not ready. Apply the platform readiness migration before using AI." },
      { status: 503 },
    );
  }
  if (!reservation.allowed || !reservation.eventId) {
    return NextResponse.json(
      { error: "Hourly AI request limit reached. Please try again later." },
      { status: 429, headers: { "Retry-After": String(reservation.retryAfterSeconds ?? 3600) } },
    );
  }

  let conversationId = parsed.data.conversationId ?? null;
  if (!conversationId) {
    const { data, error } = await supabase
      .from("ai_conversations")
      .insert({ user_id: user.id, title: question.slice(0, 80) })
      .select("id")
      .single();
    if (error || !data) {
      await finalizeUsage(user.id, {
        eventId: reservation.eventId, status: "failed",
        provider: isSarvamConfigured() ? "sarvam" : "local",
      }).catch(() => undefined);
      return NextResponse.json({ error: "Could not start a conversation." }, { status: 500 });
    }
    conversationId = data.id as string;
  }

  const { data: previous } = await supabase
    .from("ai_messages")
    .select("role, content")
    .eq("conversation_id", conversationId)
    .eq("user_id", user.id)
    .order("created_at", { ascending: true })
    .limit(20);

  const history = (previous ?? [])
    .filter((m) => m.role === "user" || m.role === "assistant")
    .map((m) => ({ role: m.role as "user" | "assistant", content: m.content as string }));

  const startedAt = Date.now();
  let response: AgentResponse;
  try {
    const dataset = await getFinanceDatasetWith(supabase, user.id, ALL_TIME_START, ALL_TIME_END);
    response = await runAgent(question, dataset, history);
  } catch {
    await finalizeUsage(user.id, {
      eventId: reservation.eventId,
      status: "failed",
      provider: isSarvamConfigured() ? "sarvam" : "local",
      latencyMs: Date.now() - startedAt,
    }).catch(() => undefined);
    return NextResponse.json({ error: "The assistant could not complete this request." }, { status: 502 });
  }

  const usageTracked = await finalizeUsage(user.id, {
    eventId: reservation.eventId,
    inputTokens: response.usage?.inputTokens ?? 0,
    outputTokens: response.usage?.outputTokens ?? 0,
    latencyMs: Date.now() - startedAt,
    status: response.mode === "error" ? "failed" : "succeeded",
    provider: response.mode === "sarvam" ? "sarvam" : "local",
    model: response.model ?? (response.mode === "sarvam" ? config.sarvam.chatModel : "local"),
  }).then(() => true).catch(() => false);

  await writeAuditLog(user.id, {
    eventType: "ai.assistant.requested",
    resourceType: "ai_conversation",
    resourceId: conversationId,
    metadata: {
      mode: response.mode,
      inputTokens: response.usage?.inputTokens ?? 0,
      outputTokens: response.usage?.outputTokens ?? 0,
      latencyMs: Date.now() - startedAt,
      usageTracked,
    },
  }).catch(() => undefined);

  await supabase.from("ai_messages").insert([
    { conversation_id: conversationId, user_id: user.id, role: "user", content: question, tool_calls: null },
    {
      conversation_id: conversationId,
      user_id: user.id,
      role: "assistant",
      content: response.answer,
      tool_calls: JSON.parse(JSON.stringify(response.toolCalls ?? [])),
    },
  ]);

  return NextResponse.json({
    conversationId,
    answer: response.answer,
    mode: response.mode,
    toolCalls: response.toolCalls,
    pendingActions: response.pendingActions,
    usage: {
      inputTokens: response.usage?.inputTokens ?? 0,
      outputTokens: response.usage?.outputTokens ?? 0,
      tracked: usageTracked,
    },
  });
}
