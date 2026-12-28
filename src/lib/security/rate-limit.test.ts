import { describe, it, expect, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  checkRateLimit,
  rateLimitActionError,
  rateLimitRouteResponse,
  RATE_LIMITS,
  type RateLimitDecision,
} from "@/lib/security/rate-limit";

function fakeClient(result: { data?: unknown; error?: { message: string } | null }) {
  const rpc = vi.fn().mockResolvedValue({ data: null, error: null, ...result });
  return { client: { rpc } as unknown as SupabaseClient, rpc };
}

describe("checkRateLimit", () => {
  it("calls the server-side function with the policy", async () => {
    const { client, rpc } = fakeClient({ data: [{ is_allowed: true, remaining_hits: 9, retry_after: 0 }] });
    await checkRateLimit(client, RATE_LIMITS.assistant);
    expect(rpc).toHaveBeenCalledWith("consume_rate_limit", {
      p_bucket: "ai.assistant",
      p_limit: RATE_LIMITS.assistant.limit,
      p_window_seconds: 3600,
    });
  });

  it("allows requests inside the limit", async () => {
    const { client } = fakeClient({ data: [{ is_allowed: true, remaining_hits: 4, retry_after: 0 }] });
    expect(await checkRateLimit(client, RATE_LIMITS.speech)).toEqual({ status: "allowed", remaining: 4 });
  });

  it("refuses requests over the limit with a retry hint", async () => {
    const { client } = fakeClient({ data: [{ is_allowed: false, remaining_hits: 0, retry_after: 42 }] });
    expect(await checkRateLimit(client, RATE_LIMITS.speech)).toEqual({ status: "limited", retryAfterSeconds: 42 });
  });

  it("fails closed when the limiter errors", async () => {
    const { client } = fakeClient({ data: null, error: { message: "db down" } });
    expect(await checkRateLimit(client, RATE_LIMITS.speech)).toEqual({ status: "unavailable" });
  });

  it("fails closed on an empty response", async () => {
    const { client } = fakeClient({ data: [] });
    expect(await checkRateLimit(client, RATE_LIMITS.speech)).toEqual({ status: "unavailable" });
  });
});

describe("rateLimitRouteResponse", () => {
  it("returns null when allowed", () => {
    expect(rateLimitRouteResponse({ status: "allowed", remaining: 1 })).toBeNull();
  });

  it("returns 429 with Retry-After when limited", async () => {
    const res = rateLimitRouteResponse({ status: "limited", retryAfterSeconds: 30 })!;
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("30");
  });

  it("returns 503 when the limiter is unavailable", () => {
    expect(rateLimitRouteResponse({ status: "unavailable" })!.status).toBe(503);
  });
});

describe("rateLimitActionError", () => {
  it("returns a readable message in minutes for server actions", () => {
    const decision: RateLimitDecision = { status: "limited", retryAfterSeconds: 130 };
    expect(rateLimitActionError(decision)).toEqual({
      ok: false,
      error: "You have reached the usage limit. Please try again in about 3 minutes.",
    });
  });

  it("returns null when allowed", () => {
    expect(rateLimitActionError({ status: "allowed", remaining: 3 })).toBeNull();
  });
});
