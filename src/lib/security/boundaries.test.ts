import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

/**
 * Guards that keep privileged code on the server. These fail the build's test step if a
 * Client Component reaches the service-role client or the service key.
 */

const SRC = path.resolve(__dirname, "../..");

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(ts|tsx)$/.test(entry) && !/\.test\.(ts|tsx)$/.test(entry)) out.push(full);
  }
  return out;
}

const files = walk(SRC);
const clientFiles = files.filter((f) => /^["']use client["']/m.test(readFileSync(f, "utf8")));

describe("server-only boundaries", () => {
  it("finds client components to check", () => {
    expect(clientFiles.length).toBeGreaterThan(5);
  });

  it("no client component imports the service-role client", () => {
    const offenders = clientFiles.filter((f) => /supabase\/admin/.test(readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
  });

  it("the service key is only referenced by the admin module", () => {
    const offenders = files.filter(
      (f) => !f.endsWith(path.join("lib", "supabase", "admin.ts")) && /SUPABASE_SERVICE_ROLE_KEY/.test(readFileSync(f, "utf8")),
    );
    expect(offenders).toEqual([]);
  });

  it("no source file uses a NEXT_PUBLIC_ prefix for a secret", () => {
    const offenders = files.filter((f) => /NEXT_PUBLIC_[A-Z_]*(SERVICE|SECRET|API_KEY)/.test(readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
  });
});
