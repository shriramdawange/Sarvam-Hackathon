import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { config } from "@/lib/config";

/**
 * Server-side rate limiting backed by the consume_rate_limit() Postgres function
 * (supabase/migrations/20261228090000_rate_limits.sql).
 *
 * - Counters are shared across all server instances.
 * - The user is derived from the caller's JWT inside Postgres, never from request input.
 * - Fails closed: if the limiter cannot be reached, the request is refused.
 */

export interface RateLimitPolicy {
  bucket: string;
  limit: number;
  windowSeconds: number;
}

export const RATE_LIMITS = {
  assistant: { bucket: "ai.assistant", limit: config.limits.aiPerHour, windowSeconds: 3600 },
  agentWrite: { bucket: "ai.write", limit: config.limits.aiPerHour, windowSeconds: 3600 },
  speech: { bucket: "ai.speech", limit: config.limits.speechPerHour, windowSeconds: 3600 },
  documents: { bucket: "import.document", limit: config.limits.importPerHour, windowSeconds: 3600 },
  importPreview: { bucket: "import.preview", limit: config.limits.importPreviewPerHour, windowSeconds: 3600 },
  importWrite: { bucket: "import.write", limit: config.limits.importPerHour, windowSeconds: 3600 },
  accountDelete: { bucket: "account.delete", limit: 5, windowSeconds: 3600 },
} as const satisfies Record<string, RateLimitPolicy>;

export type RateLimitDecision =
  | { status: "allowed"; remaining: number }
  | { status: "limited"; retryAfterSeconds: number }
  | { status: "unavailable" };

export async function checkRateLimit(
  supabase: SupabaseClient,
  policy: RateLimitPolicy,
): Promise<RateLimitDecision> {
  const { data, error } = await supabase.rpc("consume_rate_limit", {
    p_bucket: policy.bucket,
    p_limit: policy.limit,
    p_window_seconds: policy.windowSeconds,
  });

  if (error || !Array.isArray(data) || data.length === 0) {
    return { status: "unavailable" };
  }

  const row = data[0] as { is_allowed: boolean; remaining_hits: number; retry_after: number };
  if (row.is_allowed) return { status: "allowed", remaining: Number(row.remaining_hits) };
  return { status: "limited", retryAfterSeconds: Math.max(Number(row.retry_after) || 1, 1) };
}

/** Route Handler response for a refused request. Returns null when the request may proceed. */
export function rateLimitRouteResponse(decision: RateLimitDecision): NextResponse | null {
  if (decision.status === "allowed") return null;
  if (decision.status === "unavailable") {
    return NextResponse.json(
      { error: "The service is temporarily unavailable. Please try again shortly." },
      { status: 503 },
    );
  }
  return NextResponse.json(
    { error: "You have reached the usage limit for now. Please try again later." },
    { status: 429, headers: { "Retry-After": String(decision.retryAfterSeconds) } },
  );
}

/** Server action result for a refused request. Returns null when the action may proceed. */
export function rateLimitActionError(decision: RateLimitDecision): { ok: false; error: string } | null {
  if (decision.status === "allowed") return null;
  if (decision.status === "unavailable") {
    return { ok: false, error: "The service is temporarily unavailable. Please try again shortly." };
  }
  const minutes = Math.ceil(decision.retryAfterSeconds / 60);
  return {
    ok: false,
    error: `You have reached the usage limit. Please try again in about ${minutes} minute${minutes === 1 ? "" : "s"}.`,
  };
}
