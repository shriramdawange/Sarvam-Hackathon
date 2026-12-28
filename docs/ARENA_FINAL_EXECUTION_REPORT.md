# DARK — Execution report (engineering checkpoint)

Status: **checkpoint, not sprint completion.** The security P0 work, the browser test suites, the rebrand,
Google sign-in, reconciliation tests, and deployment documentation are done and committed to
`arena/01ccdf55-sarvam-hackathon`. Blocked work (live Supabase, live Sarvam, Google and Vercel setup,
persistent RAG, Flutter and Android builds, demo data) is not done and is listed below. Nothing here
claims a deployment, a live integration, or RAG.

Each section below is one of the sixteen report sections. The exact wording of the directive's list was not
kept verbatim in the working notes, so titles follow the directive's phases. Reconcile them against the
directive before submission.

## 1. Executive summary

- Security P0 is done for everything that does not need credentials: server-side rate limits (enforced in
  Postgres), full account deletion via a server-only route, CSP and security headers, the `xlsx` replacement,
  and the PostCSS advisories.
- `npm audit`: **12 findings at baseline → 0 now.**
- Browser tests (Playwright, real Chromium) run in two modes that need no credentials: 22 and 26 passing,
  with the rest skipped by design. A real CSP bug was found and fixed by these tests.
- The live flows (registration, login, ledger, import, isolation, account deletion) are written but **not run**.
  They need your Supabase project and credentials.
- Sarvam, persistent RAG, Flutter, Android, deployment, and demo data are **not verified or not built**.

## 2. Scope and directive

Directive: turn the existing app into a secure, functional public demo, without rebuilding it. Priorities: P0
security, P1 quality (E2E and negative tests), P2 DARK functionality, P3 public demo with synthetic data. The
agent must not create a Supabase project, must not commit secrets, must not merge or deploy without approval, and
must not present mock responses as working AI.

## 3. Branch and pull request status

- Working branch: `arena/01ccdf55-sarvam-hackathon` (the only branch this session writes to). Not force-pushed, not
  merged, not overwritten.
- Remote heads were fetched and compared (earlier turn). The directive named `codex/dark-code-readiness` (PR #4).
  That branch is the most complete DARK application (209 commits, 178 files, 46 tests, CI, 19 pages). Its
  `npm audit` shows 12 findings, and its lint has 2 errors and 1 warning. Its `package.json` name is still
  `paisasense-ai`.
- Recommendation (awaiting your approval): integrate by creating a new branch from `codex/dark-code-readiness`
  and porting the security work from this branch onto it. Do not merge `origin/main`, which has no shared history
  with this branch. Do not merge blindly.
- No pull request was opened or changed in this session.

## 4. Architecture (current)

- Next.js 15.5.31 App Router, TypeScript, Tailwind, Supabase (Postgres, Auth, RLS, Realtime), Sarvam REST
  (server only), Flutter companion (source only).
- Middleware (`src/middleware.ts`): per-request CSP nonce, Supabase session refresh, redirect of unauthenticated
  users to `/login?next=`.
- Route Handlers: `/api/summary`, `/api/assistant`, `/api/documents`, `/api/stt`, `/api/tts`, `/api/account/delete`.
  Each authenticates the caller (cookie or Bearer token) and runs queries under that user's session.
- Service-role client: `src/lib/supabase/admin.ts`, used only by account deletion.

## 5. Milestones and commits

| SHA | Milestone |
| --- | --- |
| `d995d85` | Phase 1 audit and dependency upgrades (earlier turn) |
| `37c8ca5` | Server-side rate limits, account deletion, CSP, XLSX replacement |
| `00072a8` | PostCSS advisories resolved with an override (no Next 16 upgrade) |
| `56ac1a0` | Playwright suites; CSP nonce fix for prerendered pages |
| `5e8acde` | Rebrand to DARK; Google sign-in; reconciliation tests; deployment guide |

Files changed in this turn are listed in each commit (`git show --stat <sha>`).

## 6. Security: before and after

| Item | Before | After | Evidence |
| --- | --- | --- | --- |
| `npm audit` | 12 (3 critical, 5 high, 4 moderate) | **0** | `npm audit --json` |
| Rate limits | Defined in config, never enforced | Enforced in Postgres (`consume_rate_limit`), fail closed | 15/15 SQL checks (`supabase/tests/rate_limit_sql_check.py`); unit tests |
| Account deletion | Cleared rows, left the Auth user | Deletes the Auth user (service role, server only), cascades all rows | 19 unit tests (authorization, CSRF, limits); not run live |
| Cross-site deletion | Not guarded | Requires same-origin for cookie sessions and JSON body | unit tests; browser negative test (live suite) |
| CSP | None | Nonce-based, `strict-dynamic`, no inline scripts, `frame-ancestors 'none'` | browser tests, injected-script tests with a control |
| Other headers | Partial | Adds HSTS, COOP, CORP, Permissions-Policy tightened | `public-security.spec.ts` |
| `xlsx` | Prototype pollution and ReDoS, no fix | Replaced with `read-excel-file` 9.3.32 (0 advisories); parsed in the browser with 5 MB, 5,000-row, and 40-column limits; `.xls` no longer accepted | `xlsx.test.ts` (13 tests) |
| PostCSS | 4 advisories via `next` | Override to `^8.5.35` | `npm audit` |
| Service-role key | Not used | Server-only; a unit test fails if a Client Component imports the admin client | `boundaries.test.ts` |

Remaining security risks:
- RLS and cross-user isolation are verified only on a local Postgres with stub auth in an earlier turn. The live
  two-account isolation test is written, not run.
- `style-src 'unsafe-inline'` remains, because React and Radix set inline styles. This is a documented trade-off.
- Browser-side XLSX parsing means a zip bomb could exhaust one user's own tab. It cannot affect the server.
- The rate-limit function is `SECURITY DEFINER`. It derives the user from `auth.uid()` and is not callable by `anon`.

## 7. Unit and static checks

| Check | Command | Result |
| --- | --- | --- |
| Typecheck | `npx tsc --noEmit` | exit 0 |
| Lint | `npm run lint` | exit 0 |
| Unit tests | `npx vitest run` | **99/99** across 9 files (was 40 at `d995d85`) |
| Build | `npm run build` | exit 0 (25 routes) |
| Audit | `npm audit` | 0 findings |

## 8. Browser (Playwright) tests

Playwright 1.66.1 with a pinned Chromium 158 binary from the npm registry (`@sparticuz/chromium`), because the
Playwright CDN was blocked in this sandbox.

| Mode | Build environment | Result |
| --- | --- | --- |
| `unconfigured` | No Supabase values | **22 passed, 14 skipped** |
| `placeholder` | Supabase URL that is never called (no session exists) | **26 passed, 10 skipped** |
| `live` | Real project and `E2E_*` credentials | **Not run** (written; 10 tests in `live-flows.spec.ts`) |

Skipped tests are skipped by mode or by missing credentials. They are not counted as passing.

Negative and unauthorized-access tests that run now: protected pages redirect to sign-in, API routes refuse anonymous
callers, deletion refuses GET, form posts and anonymous callers, script injection is blocked and the control test
proves it would otherwise run, and error pages leak no stack trace.

The browser tests found one production-breaking CSP bug (the prerendered pages could not receive the nonce). It is
fixed by opting the root layout into per-request rendering.

## 9. Financial engine

- `src/lib/finance.test.ts` (19) and `src/lib/imports/engine.test.ts` (12) cover classification (earned income,
  loans, refunds, transfers, debt service) and import parsing.
- `src/lib/reconciliation.test.ts` (10, new): on a synthetic ledger, summary income and spending equal the sums of
  their rows; the category breakdown, the monthly cash flow, and the net figure reconcile with the summary; loan,
  transfer, and refund rows are excluded; the CSV fixture imports to the printed amounts.
- Verified: deterministic arithmetic in code. Not verified: persistence through a live Supabase project.

## 10. Persistent document RAG

**Not implemented.** Requires the Supabase project (pgvector, storage, tables) and Sarvam EmbeddingGemma. The
upload route only extracts text for review and stores nothing. Prompt-injection defence, citations, deletion,
reprocessing, and two-account isolation tests for RAG are not started.

## 11. Sarvam integrations

| Capability | Status |
| --- | --- |
| Chat (`sarvam-105b`), speech-to-text (`saaras:v4`), text-to-speech (`bulbul:v4-flash`), translation (`mayura:v1`), document vision | Code present, server-only. **Not verified:** no live calls were made. `api.sarvam.ai` and `docs.sarvam.ai` are unreachable from this sandbox. |
| Offline assistant | Labelled "Offline engine (not AI)". On a Sarvam error the UI shows "Sarvam unavailable · offline answer". |
| Voice Agents SDK (EN/HI/MR, interruption, approval for writes) | **Not implemented.** |
| Reports explained by Sarvam | Not implemented. Sarvam must never compute figures; the current figures come from deterministic code. |

## 12. Flutter companion and Android

- Source present in `mobile/` (renamed to `dark_mobile`, class `DarkApp`, org `ai.dark`).
- **Not compiled or tested.** The Flutter SDK is not installed in this sandbox. Only a syntax check on 25 files was
  run in an earlier turn. Android build: not attempted.

## 13. Deployment and configuration

- `docs/DEPLOYMENT.md` lists every variable, its scope, and whether it is secret. It gives steps for your own
  Supabase project (migration order, redirect allow-lists, RLS check), Google sign-in, Sarvam, and Vercel.
- **Not deployed.** Vercel is not configured. The `api.vercel.com` host is unreachable here.
- The agent did not create a Supabase project (an earlier attempt was blocked by the free-tier limit), and it did
  not use the other project it was shown.

## 14. Demo data

- Synthetic only. **Not yet written:** no seed script exists. The reconciliation tests use an in-memory synthetic
  ledger, and the CSV fixture uses made-up rows.

## 15. Known limitations and risks

- Live flows, Google sign-in, Sarvam, RAG, Flutter, Android, and deployment are unverified or not built (see 8, 10–13).
- Next.js 15.5 is in use. Next 16 was trialled in a scratch copy: it builds and passes all 89 unit tests at the time.
  It also needs an ESLint flat-config rewrite, six component refactors for the new React Hooks rules
  (`set-state-in-effect`), and the `middleware` to `proxy` rename. It is a separate upgrade.
- Pages are rendered per request, so HTML is not statically cached.
- The migration file name and its comments still say `paisasense`, deliberately, to keep applied migration history
  unchanged.
- Unknown routes for signed-out visitors redirect to sign-in, rather than returning a 404.
- The PDF import path is not wired into the import dialog.
- The `.xls` format is no longer accepted.
- Storage keys were renamed (`dark-theme`, `dark-transactions-`), which resets saved theme preference once.

## 16. Credentials, actions needed, and next steps

Needed from you (never paste these into chat or commit them):
1. Supabase project values: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and the server-only
   `SUPABASE_SERVICE_ROLE_KEY`, stored in the hosting secret store or `.env.local`.
2. Apply the four migrations in order (see `docs/DEPLOYMENT.md`). Enable Google sign-in if the demo needs it.
3. A dedicated synthetic test account and a second one for isolation, as `E2E_USER_*` variables, to run
   `npm run e2e:live`.
4. A Sarvam API key, stored as `SARVAM_API_KEY` (server only), so each capability can be verified with a real call.
5. Approval of the integration target (section 3) before any merge or push to other branches.

Next steps, in order, once the above is in place:
1. Run `npm run e2e:live` and record the results here. Fix what fails.
2. Verify Sarvam capabilities one at a time with real calls, and record each response's shape.
3. Verify RLS and cross-user isolation against the live project.
4. Build persistent RAG (pgvector, EmbeddingGemma, citations, deletion) only after step 2 passes.
5. Write the synthetic demo seed.
6. Install Flutter, run analyze and tests, and attempt the Android build.
7. Deploy to Vercel, then run the live E2E suite against the deployed URL.

Do not merge or deploy without your approval.
