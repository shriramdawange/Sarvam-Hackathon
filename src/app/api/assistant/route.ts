import { isSupabaseConfigured } from "@/lib/config";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getRequestContext, notConfiguredResponse } from "@/lib/auth/request-user";
import { checkRateLimit, rateLimitRouteResponse, RATE_LIMITS } from "@/lib/security/rate-limit";
import { getFinanceDatasetWith, ALL_TIME_START, ALL_TIME_END } from "@/lib/data";
import { runAgent } from "@/lib/agent/engine";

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

  const limited = rateLimitRouteResponse(await checkRateLimit(ctx.supabase, RATE_LIMITS.assistant));
  if (limited) return limited;

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Ask a question of up to 2000 characters." }, { status: 400 });
  }
  const { question } = parsed.data;
  const { supabase, user } = ctx;

  let conversationId = parsed.data.conversationId ?? null;
  if (!conversationId) {
    const { data, error } = await supabase
      .from("ai_conversations")
      .insert({ user_id: user.id, title: question.slice(0, 80) })
      .select("id")
      .single();
    if (error || !data) return NextResponse.json({ error: "Could not start a conversation." }, { status: 500 });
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

  const dataset = await getFinanceDatasetWith(supabase, user.id, ALL_TIME_START, ALL_TIME_END);
  const response = await runAgent(question, dataset, history);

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
  });
}
