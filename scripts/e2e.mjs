#!/usr/bin/env node
// Builds the app for one E2E mode with an explicit environment, then runs Playwright.
//
//   node scripts/e2e.mjs unconfigured   no Supabase variables (setup screens)
//   node scripts/e2e.mjs placeholder    placeholder Supabase URL, never called (no session exists)
//   node scripts/e2e.mjs live           real Supabase values from the environment (requires E2E_* credentials)
//
// Empty values are set explicitly so a developer's .env.local cannot change what a mode tests.
import { spawnSync } from "node:child_process";

const mode = process.argv[2] ?? "unconfigured";
// The app URL must match the Playwright baseURL (port 3100) so redirect targets can be asserted.
const E2E_APP_URL = "http://127.0.0.1:3100";
const modes = {
  unconfigured: { NEXT_PUBLIC_SUPABASE_URL: "", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "", NEXT_PUBLIC_APP_URL: E2E_APP_URL },
  placeholder: {
    NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "placeholder-not-a-real-key",
    NEXT_PUBLIC_APP_URL: E2E_APP_URL,
  },
  live: {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "",
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL ?? E2E_APP_URL,
  },
};

if (!modes[mode]) {
  console.error(`Unknown mode "${mode}". Use one of: ${Object.keys(modes).join(", ")}`);
  process.exit(2);
}
if (mode === "live" && (!modes.live.NEXT_PUBLIC_SUPABASE_URL || !modes.live.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)) {
  console.error("live mode needs NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in the environment.");
  process.exit(2);
}

const env = { ...process.env, ...modes[mode], E2E_MODE: mode, SARVAM_API_KEY: "", NEXT_TELEMETRY_DISABLED: "1" };

function run(label, cmd, args) {
  console.log(`\n== ${label}: ${cmd} ${args.join(" ")}`);
  const r = spawnSync(cmd, args, { stdio: "inherit", env, shell: false });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

run(`build (${mode})`, "npx", ["next", "build"]);
run(`playwright (${mode})`, "npx", ["playwright", "test"]);
