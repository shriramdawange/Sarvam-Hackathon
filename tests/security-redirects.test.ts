import { describe, expect, it } from "vitest";
import { safeRedirectPath } from "@/lib/security/redirects";

describe("safeRedirectPath", () => {
  it("allows a local route with query and hash", () => {
    expect(safeRedirectPath("/transactions?period=month#recent")).toBe("/transactions?period=month#recent");
  });

  it("uses the fallback for an external or protocol-relative destination", () => {
    expect(safeRedirectPath("https://example.com")).toBe("/overview");
    expect(safeRedirectPath("//example.com")).toBe("/overview");
  });

  it("rejects backslash-based redirect tricks and non-path values", () => {
    expect(safeRedirectPath("/\\\\example.com")).toBe("/overview");
    expect(safeRedirectPath("overview")).toBe("/overview");
    expect(safeRedirectPath(null)).toBe("/overview");
  });

  it("supports a caller-provided fallback", () => {
    expect(safeRedirectPath(undefined, "/login")).toBe("/login");
  });
});
