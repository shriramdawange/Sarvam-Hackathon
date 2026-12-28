import { describe, it, expect, vi } from "vitest";
import {
  ACCOUNT_DELETE_CONFIRMATION,
  handleAccountDeletion,
  isSameOriginRequest,
  type AccountDeletionDeps,
  type AuthenticatedCaller,
} from "@/lib/account/delete-account";

const ORIGIN = "https://dark.example.com";

function request(opts: { body?: unknown; origin?: string | null; contentType?: string; method?: string } = {}) {
  const headers = new Headers();
  if (opts.contentType !== "none") headers.set("content-type", opts.contentType ?? "application/json");
  if (opts.origin !== null) headers.set("origin", opts.origin ?? ORIGIN);
  const method = opts.method ?? "POST";
  const body =
    method === "GET" ? undefined : JSON.stringify(opts.body === undefined ? { confirm: ACCOUNT_DELETE_CONFIRMATION } : opts.body);
  return new Request(`${ORIGIN}/api/account/delete`, { method, headers, body });
}

function deps(overrides: Partial<AccountDeletionDeps<unknown>> = {}, caller: Partial<AuthenticatedCaller> | null = {}) {
  const resolved: AuthenticatedCaller | null =
    caller === null ? null : { user: { id: "user-1" }, via: "cookie", client: {}, ...caller };
  const d: AccountDeletionDeps<unknown> = {
    getCaller: vi.fn().mockResolvedValue(resolved),
    checkRateLimit: vi.fn().mockResolvedValue({ status: "allowed", remaining: 4 }),
    deleteAuthUser: vi.fn().mockResolvedValue({ ok: true }),
    endLocalSession: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
  return d;
}

describe("handleAccountDeletion authorization", () => {
  it("rejects unauthenticated callers and deletes nothing", async () => {
    const d = deps({}, null);
    const res = await handleAccountDeletion(request(), d);
    expect(res.status).toBe(401);
    expect(d.deleteAuthUser).not.toHaveBeenCalled();
  });

  it("rejects GET and other methods", async () => {
    const d = deps();
    const res = await handleAccountDeletion(request({ method: "GET" }), d);
    expect(res.status).toBe(405);
    expect(res.headers.get("Allow")).toBe("POST");
    expect(d.deleteAuthUser).not.toHaveBeenCalled();
  });

  it("requires a JSON body (blocks simple cross-site form posts)", async () => {
    const d = deps();
    const res = await handleAccountDeletion(request({ contentType: "text/plain" }), d);
    expect(res.status).toBe(415);
    expect(d.deleteAuthUser).not.toHaveBeenCalled();
  });

  it("refuses cookie-authenticated requests from another origin (CSRF)", async () => {
    const d = deps();
    const res = await handleAccountDeletion(request({ origin: "https://evil.example" }), d);
    expect(res.status).toBe(403);
    expect(d.deleteAuthUser).not.toHaveBeenCalled();
  });

  it("refuses cookie-authenticated requests with no Origin header", async () => {
    const d = deps();
    const res = await handleAccountDeletion(request({ origin: null }), d);
    expect(res.status).toBe(403);
    expect(d.deleteAuthUser).not.toHaveBeenCalled();
  });

  it("allows bearer-authenticated mobile requests without an Origin header", async () => {
    const d = deps({}, { via: "bearer" });
    const res = await handleAccountDeletion(request({ origin: null }), d);
    expect(res.status).toBe(200);
    expect(d.deleteAuthUser).toHaveBeenCalledWith("user-1");
  });

  it("requires the explicit confirmation phrase", async () => {
    const d = deps();
    const res = await handleAccountDeletion(request({ body: { confirm: "delete" } }), d);
    expect(res.status).toBe(400);
    expect(d.deleteAuthUser).not.toHaveBeenCalled();
  });

  it("rejects malformed JSON", async () => {
    const d = deps();
    const bad = new Request(`${ORIGIN}/api/account/delete`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: ORIGIN },
      body: "{not json",
    });
    const res = await handleAccountDeletion(bad, d);
    expect(res.status).toBe(400);
  });
});

describe("handleAccountDeletion limits and outcomes", () => {
  it("is rate limited before any deletion", async () => {
    const d = deps({ checkRateLimit: vi.fn().mockResolvedValue({ status: "limited", retryAfterSeconds: 90 }) });
    const res = await handleAccountDeletion(request(), d);
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("90");
    expect(d.deleteAuthUser).not.toHaveBeenCalled();
  });

  it("fails closed when the limiter is unavailable", async () => {
    const d = deps({ checkRateLimit: vi.fn().mockResolvedValue({ status: "unavailable" }) });
    const res = await handleAccountDeletion(request(), d);
    expect(res.status).toBe(503);
    expect(d.deleteAuthUser).not.toHaveBeenCalled();
  });

  it("reports a clear error when the service-role key is not configured", async () => {
    const d = deps({ deleteAuthUser: vi.fn().mockResolvedValue({ ok: false, reason: "not_configured" }) });
    const res = await handleAccountDeletion(request(), d);
    expect(res.status).toBe(503);
    expect((await res.json()).error).toMatch(/not configured/);
    expect(d.endLocalSession).not.toHaveBeenCalled();
  });

  it("does not leak provider details when deletion fails", async () => {
    const d = deps({ deleteAuthUser: vi.fn().mockResolvedValue({ ok: false, reason: "failed" }) });
    const res = await handleAccountDeletion(request(), d);
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.error).toMatch(/failed/);
    expect(JSON.stringify(body)).not.toContain("user-1");
    expect(d.endLocalSession).not.toHaveBeenCalled();
  });

  it("deletes only the authenticated caller and ends the local session", async () => {
    const d = deps();
    const res = await handleAccountDeletion(request(), d);
    expect(res.status).toBe(200);
    expect(d.deleteAuthUser).toHaveBeenCalledTimes(1);
    expect(d.deleteAuthUser).toHaveBeenCalledWith("user-1");
    expect(d.endLocalSession).toHaveBeenCalledTimes(1);
    expect(await res.json()).toEqual({ ok: true });
  });
});

describe("isSameOriginRequest", () => {
  it("matches only the exact request origin", () => {
    expect(isSameOriginRequest(request())).toBe(true);
    expect(isSameOriginRequest(request({ origin: "https://dark.example.com.evil.net" }))).toBe(false);
    expect(isSameOriginRequest(request({ origin: "http://dark.example.com" }))).toBe(false);
    expect(isSameOriginRequest(request({ origin: "null" }))).toBe(false);
  });
});
