import type { SupabaseClient } from "@supabase/supabase-js";

export type UsageAction = "assistant" | "document_extract" | "speech_to_text" | "text_to_speech" | "import_preview" | "import_confirm";
export type UsageProvider = "sarvam" | "local";

export interface UsageReservation {
  allowed: boolean;
  eventId?: string;
  retryAfterSeconds?: number;
}

export async function reserveUsage(
  supabase: SupabaseClient,
  action: UsageAction,
  hourlyLimit: number,
  provider: UsageProvider = "sarvam",
  model?: string,
): Promise<UsageReservation> {
  const { data, error } = await supabase.rpc("reserve_ai_usage", {
    p_action: action,
    p_hourly_limit: hourlyLimit,
    p_provider: provider,
    p_model: model ?? null,
    p_metadata: {},
  });
  if (error) throw new Error(`Usage reservation unavailable: ${error.message}`);

  const result = data as { allowed?: boolean; event_id?: string; retry_after_seconds?: number } | null;
  if (!result || typeof result.allowed !== "boolean") {
    throw new Error("Usage reservation returned an invalid response.");
  }

  return {
    allowed: result.allowed,
    eventId: typeof result.event_id === "string" ? result.event_id : undefined,
    retryAfterSeconds:
      typeof result.retry_after_seconds === "number" ? result.retry_after_seconds : undefined,
  };
}

export async function finalizeUsage(
  supabase: SupabaseClient,
  input: {
    eventId: string;
    inputTokens?: number;
    outputTokens?: number;
    latencyMs?: number;
    status: "succeeded" | "failed";
    provider: UsageProvider;
    model?: string;
    metadata?: Record<string, unknown>;
  },
): Promise<void> {
  const { data, error } = await supabase.rpc("finalize_ai_usage", {
    p_event_id: input.eventId,
    p_input_tokens: input.inputTokens ?? 0,
    p_output_tokens: input.outputTokens ?? 0,
    p_latency_ms: input.latencyMs ?? null,
    p_status: input.status,
    p_provider: input.provider,
    p_model: input.model ?? null,
    p_metadata: input.metadata ?? {},
  });
  if (error) throw new Error(`Usage finalization failed: ${error.message}`);
  if (data !== true) throw new Error("Usage event was not finalized (missing or already closed).");
}

export async function writeAuditLog(
  supabase: SupabaseClient,
  input: {
    eventType: string;
    targetUserId?: string | null;
    resourceType?: string | null;
    resourceId?: string | null;
    metadata?: Record<string, unknown>;
  },
): Promise<void> {
  const { error } = await supabase.rpc("write_platform_audit_log", {
    p_event_type: input.eventType,
    p_target_user_id: input.targetUserId ?? null,
    p_resource_type: input.resourceType ?? null,
    p_resource_id: input.resourceId ?? null,
    p_metadata: input.metadata ?? {},
  });
  if (error) throw new Error(`Audit write failed: ${error.message}`);
}
