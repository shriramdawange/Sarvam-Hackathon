import { describe, it, expect } from "vitest";
import { buildContentSecurityPolicy, generateNonce } from "@/lib/security/csp";

const base = { nonce: "abc123==", supabaseUrl: "https://demo.supabase.co", isDevelopment: false };

function directive(csp: string, name: string) {
  return csp.split("; ").find((d) => d.startsWith(`${name} `)) ?? "";
}

describe("buildContentSecurityPolicy", () => {
  it("allows scripts only with the request nonce", () => {
    const script = directive(buildContentSecurityPolicy(base), "script-src");
    expect(script).toContain("'nonce-abc123=='");
    expect(script).toContain("'strict-dynamic'");
    expect(script).not.toContain("'unsafe-inline'");
    expect(script).not.toContain("'unsafe-eval'");
  });

  it("never allows inline or eval scripts in production", () => {
    const csp = buildContentSecurityPolicy(base);
    expect(directive(csp, "script-src")).not.toMatch(/unsafe/);
  });

  it("restricts connections to self and the Supabase origin (HTTP and WebSocket)", () => {
    const connect = directive(buildContentSecurityPolicy(base), "connect-src");
    expect(connect).toContain("https://demo.supabase.co");
    expect(connect).toContain("wss://demo.supabase.co");
    expect(connect).not.toContain("*");
  });

  it("does not allow other origins to frame the app or receive objects", () => {
    const csp = buildContentSecurityPolicy(base);
    expect(directive(csp, "frame-ancestors")).toBe("frame-ancestors 'none'");
    expect(directive(csp, "object-src")).toBe("object-src 'none'");
    expect(directive(csp, "base-uri")).toBe("base-uri 'self'");
    expect(directive(csp, "form-action")).toBe("form-action 'self'");
  });

  it("upgrades insecure requests in production only", () => {
    expect(buildContentSecurityPolicy(base)).toContain("upgrade-insecure-requests");
    expect(buildContentSecurityPolicy({ ...base, isDevelopment: true })).not.toContain("upgrade-insecure-requests");
  });

  it("relaxes only what the Next.js dev server needs", () => {
    const dev = buildContentSecurityPolicy({ ...base, isDevelopment: true });
    expect(directive(dev, "script-src")).toContain("'unsafe-eval'");
    expect(directive(dev, "connect-src")).toContain("ws:");
    expect(directive(buildContentSecurityPolicy(base), "connect-src")).not.toContain("ws:");
  });

  it("omits Supabase origins when the URL is not configured", () => {
    const connect = directive(buildContentSecurityPolicy({ ...base, supabaseUrl: "" }), "connect-src");
    expect(connect).toBe("connect-src 'self'");
  });

  it("produces a different nonce on each call", () => {
    const a = generateNonce();
    const b = generateNonce();
    expect(a).not.toBe(b);
    expect(a).toMatch(/^[A-Za-z0-9+/]+=*$/);
  });
});
