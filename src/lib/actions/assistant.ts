"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseServerClient, requireUser } from "@/lib/supabase/server";
import { checkRateLimit, rateLimitActionError, RATE_LIMITS } from "@/lib/security/rate-limit";
import { runAgent, type AgentResponse } from "@/lib/agent/engine";
import { getFinanceDataset } from "@/lib/data";
import { resolvePeriod } from "@/lib/period";
import { createBudget, createSavingsGoal } from "@/lib/actions/plans";
import type { AiMessage } from "@/types/db";

async function loadMessages(conversationId: string | null, user: { id: string }) {
  const supabase = await createSupabaseServerClient();
  if (!conversationId) return [] as AiMessage[];
  const { data } = await supabase
    .from("ai_messages")
    .select("*")
    .eq("conversation_id", conversationId)
    .eq("user_id", user.id)
    .order("created_at", { ascending: true })
    .limit(20);
  return (data as AiMessage[]) ?? [];
}

export async function askAssistant(
  question: string,
  conversationId: string | null,
): Promise<{ ok: true; response: AgentResponse; conversationId: string; messages: AiMessage[] } | { ok: false; error: string }> {
  const trimmed = question.trim();
  if (!trimmed) return { ok: false, error: "Ask something first." };
  if (trimmed.length > 2000) return { ok: false, error: "Question is too long." };

  const user = await requireUser();
  const supabase = await createSupabaseServerClient();

  const limited = rateLimitActionError(await checkRateLimit(supabase, RATE_LIMITS.assistant));
  if (limited) return limited;

  let conversation = conversationId;
  if (!conversation) {
    const { data } = await supabase
      .from("ai_conversations")
      .insert({ user_id: user.id, title: trimmed.slice(0, 80) })
      .select("*")
      .maybeSingle();
    conversation = data?.id ?? null;
  }

  const dataset = await getFinanceDataset(user.id, new Date(2000, 0, 1), new Date());
  const history = (await loadMessages(conversation, user))
    .filter((m) => m.role === "user" || m.role === "assistant")
    .map((m) => ({ role: m.role as "user" | "assistant", content: m.content }));

  const response = await runAgent(trimmed, dataset, history);

  await supabase.from("ai_messages").insert({
    conversation_id: conversation,
    user_id: user.id,
    role: "user",
    content: trimmed,
    tool_calls: null,
  });
  await supabase.from("ai_messages").insert({
    conversation_id: conversation,
    user_id: user.id,
    role: "assistant",
    content: response.answer,
    tool_calls: JSON.parse(JSON.stringify(response.toolCalls ?? [])),
  });

  revalidatePath("/assistant");

  const messages = await loadMessages(conversation, user);
  return { ok: true, response, conversationId: conversation ?? "", messages };
}

/** Execute an agent-proposed mutation after explicit user approval. */
export async function executeAgentAction(
  name: string,
  args: Record<string, unknown>,
): Promise<{ ok: boolean; message: string }> {
  await requireUser();
  const limited = rateLimitActionError(
    await checkRateLimit(await createSupabaseServerClient(), RATE_LIMITS.agentWrite),
  );
  if (limited) return { ok: false, message: limited.error };

  if (name === "create_budget_draft") {
    const result = await createBudget({
      category_id: (args.category_id as string) ?? null,
      period: "monthly",
      year: Number(args.year ?? new Date().getFullYear()),
      month: Number(args.month ?? new Date().getMonth() + 1),
      limit_amount: Number(args.limit_amount),
    });
    return result.ok
      ? { ok: true, message: "Budget draft saved." }
      : { ok: false, message: result.error };
  }

  if (name === "create_savings_goal") {
    const result = await createSavingsGoal({
      name: String(args.name ?? "New goal"),
      target_amount: Number(args.target_amount),
      saved_amount: 0,
      target_date: (args.target_date as string) ?? null,
      priority: (args.priority as "low" | "medium" | "high") ?? "medium",
      status: "active",
    });
    return result.ok
      ? { ok: true, message: "Savings goal created." }
      : { ok: false, message: result.error };
  }

  return { ok: false, message: "Unknown action" };
}

export async function getConversations() {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("ai_conversations")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(40);
  return data ?? [];
}

export async function deleteConversation(id: string) {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  await supabase.from("ai_conversations").delete().eq("id", id).eq("user_id", user.id);
  revalidatePath("/assistant");
  return { ok: true as const };
}

export { resolvePeriod };
