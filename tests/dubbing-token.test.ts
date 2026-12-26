import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("Content Studio status token signing", () => {
  it("requires a dedicated secret of at least 32 characters", async () => {
    vi.stubEnv("DARK_SIGNING_SECRET", "too-short");
    vi.resetModules();
    const token = await import("@/lib/sarvam/dubbing-token");
    expect(() => token.createDubbingStatusToken("user-1", "job_1234")).toThrow(/DARK_SIGNING_SECRET/);
  });

  it("binds the token to its user and job and rejects tampering", async () => {
    vi.stubEnv("DARK_SIGNING_SECRET", "test-only-secret-with-at-least-32-characters");
    vi.resetModules();
    const token = await import("@/lib/sarvam/dubbing-token");
    const signed = token.createDubbingStatusToken("user-1", "job_1234");
    expect(token.verifyDubbingStatusToken(signed)).toMatchObject({ userId: "user-1", jobId: "job_1234" });
    expect(token.verifyDubbingStatusToken(signed + "x")).toBeNull();
    expect(token.verifyDubbingStatusToken("invalid.token")).toBeNull();
  });
});
