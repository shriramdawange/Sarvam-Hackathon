import { test, expect, type Page } from "@playwright/test";
import { MODE } from "./helpers";

/**
 * Runs without any credentials. Covers headers, CSP, public pages, unauthenticated access, and
 * API authorization. These are negative tests: they check that protected things stay protected.
 */

test.describe("security headers and CSP", () => {
  test("HTML responses carry the hardened header set", async ({ request }) => {
    const res = await request.get("/login");
    expect(res.status()).toBe(200);
    const h = res.headers();
    expect(h["x-frame-options"]).toBe("DENY");
    expect(h["x-content-type-options"]).toBe("nosniff");
    expect(h["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(h["strict-transport-security"]).toContain("max-age=");
    expect(h["cross-origin-opener-policy"]).toBe("same-origin");
    expect(h["permissions-policy"]).toContain("camera=()");
    expect(h["x-powered-by"]).toBeUndefined();
  });

  test("CSP forbids inline scripts without the nonce and blocks framing", async ({ request }) => {
    const res = await request.get("/login");
    const csp = res.headers()["content-security-policy"] ?? "";
    expect(csp).toContain("default-src 'self'");
    expect(csp).toMatch(/script-src [^;]*'nonce-[A-Za-z0-9+/=]+'/);
    expect(csp).toMatch(/script-src [^;]*'strict-dynamic'/);
    expect(csp).not.toMatch(/script-src [^;]*'unsafe-inline'/);
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
  });

  test("every page load gets a fresh nonce", async ({ request }) => {
    const a = (await request.get("/login")).headers()["content-security-policy"];
    const b = (await request.get("/login")).headers()["content-security-policy"];
    const nonce = (s: string) => /'nonce-([^']+)'/.exec(s)?.[1];
    expect(nonce(a)).toBeTruthy();
    expect(nonce(a)).not.toBe(nonce(b));
  });

  test("the browser loads the page with no CSP violations", async ({ page }) => {
    const violations: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error" && /Content Security Policy|violates the following/i.test(msg.text())) {
        violations.push(msg.text());
      }
    });
    await page.goto("/login");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.waitForLoadState("networkidle");
    expect(violations).toEqual([]);
  });
});

test.describe("script injection is blocked by CSP", () => {
  // Model: attacker-controlled markup reaches the HTML response (stored or reflected XSS).
  // We inject a script tag into the real HTML and keep the server's CSP header. The browser must
  // refuse to run it because it carries no nonce.
  async function injectIntoHtml(page: Page, snippet: string, stripCsp = false) {
    await page.route("**/login", async (route) => {
      const response = await route.fetch();
      const body = (await response.text()).replace("<body>", `<body>${snippet}`);
      const headers = { ...response.headers() };
      if (stripCsp) delete headers["content-security-policy"];
      await route.fulfill({ response, body, headers });
    });
  }

  test("an injected inline script does not run", async ({ page }) => {
    await injectIntoHtml(page, "<script>window.__injected = true;</script>");
    await page.goto("/login");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { __injected?: boolean }).__injected)).toBeUndefined();
  });

  test("an injected external script is not fetched", async ({ page }) => {
    const attackerHost = "attacker.example.invalid";
    const answered: string[] = [];
    const blockedByCsp: string[] = [];
    const cspConsole: string[] = [];
    page.on("response", (res) => {
      if (res.url().includes(attackerHost)) answered.push(res.url());
    });
    page.on("requestfailed", (req) => {
      if (req.url().includes(attackerHost) && /BLOCKED_BY_CSP|ERR_BLOCKED/i.test(req.failure()?.errorText ?? "")) {
        blockedByCsp.push(req.url());
      }
    });
    page.on("console", (msg) => {
      if (/Content Security Policy|violates the following/i.test(msg.text())) cspConsole.push(msg.text());
    });
    await injectIntoHtml(page, `<script src="https://${attackerHost}/x.js"></script>`);
    await page.goto("/login");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.waitForTimeout(500);
    // Nothing from the attacker host may be answered, and the browser must report a CSP refusal.
    expect(answered).toEqual([]);
    expect(blockedByCsp.length + cspConsole.length).toBeGreaterThan(0);
  });

  test("control: with the CSP header removed the same injection does run", async ({ page }) => {
    // Proves the injection test above is meaningful: if the script can run, the test would catch it.
    await injectIntoHtml(page, "<script>window.__injected = true;</script>", true);
    await page.goto("/login");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { __injected?: boolean }).__injected)).toBe(true);
  });
});

test.describe("public pages", () => {
  test("landing page renders and links to sign in and sign up", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator('a[href="/login"]').first()).toBeVisible();
    await expect(page.locator('a[href="/register"]').first()).toBeVisible();
  });

  test("login and register pages render their forms or the setup screen", async ({ page }) => {
    await page.goto("/login");
    if (MODE === "unconfigured") {
      await expect(page.getByRole("heading", { name: "Connect Supabase to continue" })).toBeVisible();
    } else {
      await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
      await expect(page.getByLabel("Email")).toBeVisible();
      await expect(page.getByLabel("Password", { exact: true })).toBeVisible();
    }
  });

  test("the setup screen lists variable names only, never values", async ({ page }) => {
    test.skip(MODE !== "unconfigured", "only meaningful without Supabase configuration");
    await page.goto("/login");
    await expect(page.locator("code", { hasText: "NEXT_PUBLIC_SUPABASE_URL" })).toBeVisible();
    const text = await page.locator("body").innerText();
    expect(text).not.toMatch(/eyJ[A-Za-z0-9_-]{10,}/); // no JWT-looking values
  });
});

test.describe("Google sign-in start", () => {
  test("the button starts OAuth at the Supabase authorize endpoint with this app's callback", async ({ page }) => {
    test.skip(MODE !== "placeholder", "needs a configured Supabase URL (no request leaves the browser)");
    await page.goto("/login");
    // Supabase builds the authorize URL locally; the browser then navigates to it. The placeholder
    // host refuses the connection, so we only assert the outgoing request.
    const navigation = page.waitForRequest((req) => req.url().includes("/auth/v1/authorize"), { timeout: 15_000 });
    await page.getByRole("button", { name: "Continue with Google" }).click();
    const req = await navigation;
    const url = new URL(req.url());
    expect(url.searchParams.get("provider")).toBe("google");
    expect(url.searchParams.get("redirect_to")).toBe("http://127.0.0.1:3100/auth/callback?next=%2Foverview");
  });
});

test.describe("unauthenticated access is refused", () => {
  const protectedPaths = ["/overview", "/transactions", "/loans", "/settings", "/assistant"];

  for (const path of protectedPaths) {
    test(`${path} does not render app data without a session`, async ({ page }) => {
      test.skip(MODE === "unconfigured", "unconfigured builds show the setup screen instead");
      const response = await page.goto(path);
      // Middleware redirects to /login, carrying the original path in ?next=.
      await expect(page).toHaveURL(/\/login/);
      expect(new URL(page.url()).searchParams.get("next")).toBe(path);
      expect(response?.status()).toBeLessThan(500);
    });
  }

  test("protected pages show the setup screen when Supabase is not configured", async ({ page }) => {
    test.skip(MODE !== "unconfigured", "only meaningful without Supabase configuration");
    await page.goto("/overview");
    await expect(page.getByRole("heading", { name: "Connect Supabase to continue" })).toBeVisible();
  });
});

test.describe("API authorization (no session)", () => {

  // Refusal codes accepted for anonymous callers: 401 (no session) or 503 (not configured).
  const refused = MODE === "unconfigured" ? [401, 503] : [401];

  for (const path of ["/api/assistant", "/api/documents", "/api/stt", "/api/tts"]) {
    test(`POST ${path} rejects anonymous callers`, async ({ request }) => {
      const res = await request.post(path, { data: {}, headers: { "content-type": "application/json" } });
      expect(refused).toContain(res.status());
      expect(await res.text()).not.toMatch(/stack|at .*\.ts:/);
    });
  }

  test("GET /api/summary rejects anonymous callers", async ({ request }) => {
    const res = await request.get("/api/summary");
    expect(refused).toContain(res.status());
  });

  test("POST /api/summary is not an allowed method", async ({ request }) => {
    const res = await request.post("/api/summary", { data: {}, headers: { "content-type": "application/json" } });
    expect(res.status()).toBe(405);
  });

  test("account deletion rejects anonymous callers and deletes nothing", async ({ request, baseURL }) => {
    const res = await request.post("/api/account/delete", {
      data: { confirm: "DELETE MY ACCOUNT" },
      headers: { origin: baseURL! },
    });
    expect(refused).toContain(res.status());
    expect(res.status()).not.toBe(200);
  });

  test("account deletion is POST-only", async ({ request }) => {
    const res = await request.get("/api/account/delete");
    expect(res.status()).toBe(405);
  });

  test("account deletion refuses non-JSON bodies (simple cross-site form posts)", async ({ request }) => {
    const res = await request.post("/api/account/delete", {
      data: "confirm=DELETE+MY+ACCOUNT",
      headers: { "content-type": "application/x-www-form-urlencoded" },
    });
    expect([401, 415, 503]).toContain(res.status());
    expect(res.status()).not.toBe(200);
  });

  test("an unknown API route does not exist", async ({ request }) => {
    const res = await request.get("/api/does-not-exist");
    expect(res.status()).toBe(404);
  });
});

test.describe("error pages do not leak internals", () => {
  test("unknown page is a 404 or a sign-in redirect, never a stack trace", async ({ page }) => {
    const res = await page.goto("/this-page-does-not-exist-xyz");
    // Unknown paths are behind the auth middleware when Supabase is configured, so an anonymous
    // visitor is sent to sign-in rather than told the page exists or not.
    if (MODE === "unconfigured") expect(res?.status()).toBe(404);
    else await expect(page).toHaveURL(/\/login/);
    const text = await page.locator("body").innerText();
    expect(text).not.toMatch(/at .*\(.*:\d+:\d+\)/);
  });
});
