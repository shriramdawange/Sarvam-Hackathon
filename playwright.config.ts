import { defineConfig, devices } from "@playwright/test";

/**
 * E2E configuration. The app must be built with the matching environment first; see
 * scripts/e2e.mjs, which builds and runs each mode with its own explicit environment.
 *
 * E2E_MODE:
 *   unconfigured  build has no Supabase variables; the app shows its setup screens.
 *   placeholder   build has a placeholder Supabase URL that is never called (no session exists),
 *                 so route guards and redirects are exercised without any credentials.
 *   live          build uses the real Supabase project from E2E_* credentials (not yet run).
 *
 * PLAYWRIGHT_CHROMIUM_PATH optionally points at a Chromium binary (used where the Playwright CDN is blocked).
 */
const port = Number(process.env.E2E_PORT ?? 3100);
const chromiumPath = process.env.PLAYWRIGHT_CHROMIUM_PATH;

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"]],
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    launchOptions: chromiumPath
      ? { executablePath: chromiumPath, args: process.env.PLAYWRIGHT_CHROMIUM_ARGS?.split(" ") ?? [] }
      : {},
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `npx next start -H 0.0.0.0 -p ${port}`,
    url: `http://127.0.0.1:${port}`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
