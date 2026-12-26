"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseServerClient, requireUser } from "@/lib/supabase/server";
import { runAgent, type AgentResponse } from "@/lib/agent/engine";
import { getFinanceDataset } from "@/lib/data";
import { resolvePeriod } from "@/lib/period";
import { createBudget, createSavingsGoal } from "@/lib/actions/plans";
import type { AiMessage } from "@/types/db";
import { config, isSarvamConfigured } from "@/lib/config";
import { finalizeUsage, reserveUsage, writeAuditLog } from "@/lib/usage/ledger";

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
): Promise<{ ok: true; response: Pick<AgentResponse, "answer" | "pendingActions">; conversationId: string; messages: AiMessage[] } | { ok: false; error: string }> {
  const trimmed = question.trim();
  if (!trimmed) return { ok: false, error: "Ask something first." };
  if (trimmed.length > 2000) return { ok: false, error: "Question is too long." };

  const user = await requireUser();
  const supabase = await createSupabaseServerClient();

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
    return { ok: false, error: "The assistant is temporarily unavailable. Please try again shortly." };
  }
  if (!reservation.allowed || !reservation.eventId) {
    return { ok: false, error: "Hourly AI request limit reached. Please try again later." };
  }

  let conversation = conversationId;
  if (!conversation) {
    const { data } = await supabase
      .from("ai_conversations")
      .insert({ user_id: user.id, title: trimmed.slice(0, 80) })
      .select("*")
      .maybeSingle();
    conversation = data?.id ?? null;
  }
  if (!conversation) {
    await finalizeUsage(user.id, {
      eventId: reservation.eventId, status: "failed",
      provider: isSarvamConfigured() ? "sarvam" : "local",
    }).catch(() => undefined);
    return { ok: false, error: "Could not start a conversation. Please retry." };
  }

  const startedAt = Date.now();
  let response: AgentResponse;
  try {
    const dataset = await getFinanceDataset(user.id, new Date(2000, 0, 1), new Date());
    const history = (await loadMessages(conversation, user))
      .filter((m) => m.role === "user" || m.role === "assistant")
      .map((m) => ({ role: m.role as "user" | "assistant", content: m.content }));
    response = await runAgent(trimmed, dataset, history);
  } catch {
    await finalizeUsage(user.id, {
      eventId: reservation.eventId, status: "failed",
      provider: isSarvamConfigured() ? "sarvam" : "local",
      latencyMs: Date.now() - startedAt,
    }).catch(() => undefined);
    return { ok: false, error: "The assistant could not complete this request." };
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
    resourceId: conversation,
    metadata: {
      mode: response.mode,
      inputTokens: response.usage?.inputTokens ?? 0,
      outputTokens: response.usage?.outputTokens ?? 0,
      latencyMs: Date.now() - startedAt,
      usageTracked,
    },
  }).catch(() => undefined);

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

  const messages = (await loadMessages(conversation, user)).map((message) => ({ ...message, tool_calls: null }));
  return {
    ok: true,
    response: { answer: response.answer, pendingActions: response.pendingActions },
    conversationId: conversation ?? "",
    messages,
  };
}

/** Execute an agent-proposed mutation after explicit user approval. */
export async function executeAgentAction(
  name: string,
  args: Record<string, unknown>,
): Promise<{ ok: boolean; message: string }> {
  if (name === "create_budget_draft") {
    const result = await createBudget({
      category_id: (args.category_id as string) ?? null,
      period: "monthly",
      year: Number(args.year ?? new Date().getFullYear()),
      month: Number(args.month ?? new Date().getMonth() + 1),
      limit_amount: Number(args.limit_amount),
    });
    if (result.ok) {
      const user = await requireUser();
      await writeAuditLog(user.id, {
        eventType: "finance.budget.created",
        targetUserId: user.id,
        resourceType: "budget",
      }).catch(() => undefined);
    }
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
    if (result.ok) {
      const user = await requireUser();
      await writeAuditLog(user.id, {
        eventType: "finance.savings_goal.created",
        targetUserId: user.id,
        resourceType: "savings_goal",
      }).catch(() => undefined);
    }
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
  await writeAuditLog(user.id, {
    eventType: "ai.conversation.deleted",
    resourceType: "ai_conversation",
    resourceId: id,
  }).catch(() => undefined);
  revalidatePath("/assistant");
  return { ok: true as const };
}

export { resolvePeriod };
