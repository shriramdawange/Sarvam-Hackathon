import { test, expect, type Browser, type Page } from "@playwright/test";
import path from "node:path";
import { MODE } from "./helpers";

/**
 * Live flows against a real Supabase project. They run only in `live` mode
 * (scripts/e2e.mjs live), with credentials from the environment. They are NOT executed
 * until those credentials exist. Nothing here is recorded as passing until it has run.
 *
 * Required environment (values are never written to the repo):
 *   NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY   (build time)
 *   E2E_USER_EMAIL, E2E_USER_PASSWORD        an existing, confirmed test user (synthetic)
 *   E2E_USER2_EMAIL, E2E_USER2_PASSWORD      a second test user for isolation checks
 *   E2E_ALLOW_DESTRUCTIVE=1                  enables the account-deletion test (creates and deletes a throwaway user)
 *   SUPABASE_SERVICE_ROLE_KEY                server-side only, needed by the deletion test
 */

test.skip(MODE !== "live", "live flows run only in live mode with real Supabase credentials");

const USER1 = { email: process.env.E2E_USER_EMAIL ?? "", password: process.env.E2E_USER_PASSWORD ?? "" };
const USER2 = { email: process.env.E2E_USER2_EMAIL ?? "", password: process.env.E2E_USER2_PASSWORD ?? "" };
const runId = `${Date.now()}`;
const marker = `E2E synthetic ${runId}`;

async function signIn(page: Page, user: { email: string; password: string }) {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill(user.password);
  await page.getByRole("button", { name: /Sign in/ }).click();
  await expect(page).toHaveURL(/\/overview/);
}

test.describe("registration and login", () => {
  test("registration accepts a new synthetic account", async ({ page }) => {
    await page.goto("/register");
    await page.getByLabel("Full name").fill("E2E Synthetic");
    await page.getByLabel("Email", { exact: true }).fill(`e2e-${runId}@example.com`);
    await page.getByLabel("Password", { exact: true }).fill("E2e-Synthetic-Pass-1");
    await page.getByRole("button", { name: /Create account/ }).click();
    await expect(page.getByText(/Account created|Check your inbox/i)).toBeVisible();
  });

  test("wrong password is refused without revealing whether the account exists", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email", { exact: true }).fill(USER1.email || "nobody@example.com");
    await page.getByLabel("Password", { exact: true }).fill("definitely-wrong-password");
    await page.getByRole("button", { name: /Sign in/ }).click();
    await expect(page).toHaveURL(/\/login/);
    await expect(page.locator("body")).not.toContainText(/user not found|no account/i);
  });

  test("valid credentials reach the dashboard", async ({ page }) => {
    test.skip(!USER1.email || !USER1.password, "E2E_USER_EMAIL / E2E_USER_PASSWORD not set");
    await signIn(page, USER1);
    await expect(page.getByRole("navigation").first()).toBeVisible();
  });
});

test.describe("ledger, imports and isolation", () => {
  test.beforeEach(() => {
    test.skip(!USER1.email || !USER1.password, "E2E_USER_EMAIL / E2E_USER_PASSWORD not set");
  });

  test("a transaction can be added and appears in the list", async ({ page }) => {
    await signIn(page, USER1);
    await page.goto("/transactions");
    await page.getByRole("button", { name: /Add transaction/ }).first().click();
    await page.getByLabel("Amount (₹)").fill("123");
    await page.getByLabel("Merchant / person").fill(marker);
    await page.getByRole("button", { name: "Add transaction" }).last().click();
    await expect(page.getByText(marker).first()).toBeVisible();
  });

  test("a CSV statement previews and imports synthetic rows", async ({ page }) => {
    await signIn(page, USER1);
    await page.goto("/transactions");
    await page.getByRole("button", { name: /Import/ }).first().click();
    await page
      .locator('input[type="file"][accept*="csv"]')
      .setInputFiles(path.resolve(__dirname, "../fixtures/statement-sample.csv"));
    await expect(page.getByText(/Electricity bill \(synthetic\)/).first()).toBeVisible();
  });

  test("the second account cannot see the first account's transaction", async ({ browser }: { browser: Browser }) => {
    test.skip(!USER2.email || !USER2.password, "E2E_USER2_EMAIL / E2E_USER2_PASSWORD not set");
    const context = await browser.newContext();
    const page = await context.newPage();
    try {
      await signIn(page, USER2);
      await page.goto("/transactions");
      await expect(page.getByText(marker)).toHaveCount(0);
    } finally {
      await context.close();
    }
  });

  test("a cross-site request cannot delete the signed-in account", async ({ page, request, baseURL }) => {
    await signIn(page, USER1);
    const cookies = await page.context().cookies();
    const res = await request.post("/api/account/delete", {
      data: { confirm: "DELETE MY ACCOUNT" },
      headers: { origin: "https://attacker.example.invalid", cookie: cookies.map((c) => `${c.name}=${c.value}`).join("; ") },
    });
    expect(res.status()).toBe(403);
    // The account still works afterwards.
    await page.goto("/overview");
    await expect(page).toHaveURL(/\/overview/);
    expect(baseURL).toBeTruthy();
  });
});

test.describe("account deletion", () => {
  test("a throwaway account can be deleted and cannot sign in afterwards", async ({ page }) => {
    test.skip(process.env.E2E_ALLOW_DESTRUCTIVE !== "1", "set E2E_ALLOW_DESTRUCTIVE=1 to run");
    test.skip(!process.env.SUPABASE_SERVICE_ROLE_KEY, "server needs SUPABASE_SERVICE_ROLE_KEY");
    const email = `e2e-delete-${runId}@example.com`;
    const password = "E2e-Delete-Pass-1";

    await page.goto("/register");
    await page.getByLabel("Full name").fill("E2E Delete");
    await page.getByLabel("Email", { exact: true }).fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: /Create account/ }).click();
    await expect(page.getByText(/Account created|Check your inbox/i)).toBeVisible();

    // Sign in requires a confirmed email. The project must allow sign-in for new test accounts.
    await signIn(page, { email, password });
    await page.goto("/settings");
    await page.getByRole("button", { name: /Delete my account/ }).click();
    await page.getByLabel(/Type "DELETE MY ACCOUNT"/).fill("DELETE MY ACCOUNT");
    await page.getByRole("button", { name: "Delete account", exact: true }).click();
    await expect(page).toHaveURL(/\/login\?deleted=1/);

    // The same credentials must no longer sign in. A failed sign-in stays on /login.
    await page.goto("/login");
    await page.getByLabel("Email", { exact: true }).fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: /Sign in/ }).click();
    await expect(page).toHaveURL(/\/login/);
  });
});
