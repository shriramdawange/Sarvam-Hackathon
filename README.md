# DARK — Unified Personal Finance Intelligence

A production-oriented personal finance platform for Indian households. It unifies income, expenses,
borrowing, lending, EMIs, recurring bills, budgets and savings goals into one financial picture, and
explains it through an AI companion powered by Sarvam AI.

- **Web app** (this directory): Next.js App Router, TypeScript, Tailwind CSS, shadcn-style UI, Recharts.
- **Mobile companion** (`mobile/`): Flutter, sharing the same Supabase project, auth and database. See [`mobile/README.md`](mobile/README.md).
- **Backend**: Supabase (Postgres, Auth, Row Level Security, Realtime). Sarvam AI is called only from server code.

## Principles

1. **Every figure comes from stored rows.** Dashboards, analytics and AI answers are computed from
   `transactions`, `loans`, `emi_schedules`, `budgets` and `savings_goals`. No demo numbers are shown as real.
2. **One schema, one calculation engine.** `src/lib/finance.ts` is the only place that classifies money.
   The AI tools call the same functions, so the chat and the dashboard can never disagree.
3. **Financial rules are enforced in code, not just in copy.**
   - Borrowed money is not income. Lent money is not an expense.
   - Internal transfers are neither income nor expense.
   - Refunds are recoveries, not earnings.
   - Loan principal and debt servicing are excluded from ordinary spending.
   - Savings-account transfers are not consumption.
4. **Security by default.** Row Level Security on every user table, with ownership checks on every foreign
   reference. Secrets (Supabase service role, Sarvam API key) exist only on the server. The browser and the
   Flutter app use the publishable key and the user's own session.
5. **No scraping, no silent access.** No UPI or bank scraping, no SMS or inbox reading, and no requests for
   banking passwords, OTPs or UPI PINs. Data arrives through manual entry, CSV/XLSX statements, and text
   that the user pastes or uploads.
6. **Educational, not advisory.** AI answers and lessons are framed as budgeting guidance. They are not
   regulated investment, tax, credit or legal advice.

## Feature map

| Module | Route | What it does |
| --- | --- | --- |
| Financial Command Center | `/overview` | Income, expenses, net cash flow, recorded balance, savings rate, fixed commitments, AI insights, charts, goals, dues |
| Transactions | `/transactions` | Searchable, filterable, paginated ledger; create, edit, delete |
| Income | `/income` | Income by source, monthly trend, recent income |
| Expenses | `/expenses` | Spend by category and payment method, largest items, period switcher |
| Loans & lending | `/loans` | Borrowings and receivables, repayments with principal/interest split, outstanding balance |
| EMIs & bills | `/emis` | Monthly EMI and recurring-bill commitments, upcoming and overdue dues |
| Budgets | `/budgets` | Monthly and yearly limits per category, usage against consumption spend |
| Goals | `/goals` | Targets, contributions, required monthly savings, at-risk detection |
| Analytics | `/analytics` | Trends, savings, mix, largest expenses |
| AI assistant | `/assistant` | Tool-calling companion; voice input (STT) and spoken answers (TTS); approval-gated actions |
| Financial literacy | `/literacy` | Short, practical lessons on borrowing, saving and protection |
| Settings | `/settings` | Profile, accounts, consent records, CSV export, import history, data erasure, sign-out |
| Imports | dialog on dashboard / ledger | CSV, XLSX, pasted SMS alerts, pasted email text; preview, duplicate detection, selective import |

## Mobile API

The Flutter companion calls these Route Handlers with the user's Supabase access token (`Authorization: Bearer`).
The server verifies the token with Supabase Auth and runs every query under that user's session, so RLS applies.

| Route | Purpose |
| --- | --- |
| `GET /api/summary?period=month` | Summary, monthly series, categories, insights, budget usage and goals, from the same finance engine as the web dashboard |
| `POST /api/assistant` | Companion chat with the same agent loop and tools. Write actions are returned as proposals and are never executed from the API |
| `POST /api/documents` | Text extraction from a PDF, PNG or JPEG using Sarvam document understanding. Nothing is written to the ledger |

Routes return `503` when Supabase is not configured and `401` without a valid session.

## AI companion

The assistant runs an agent loop (`src/lib/agent/engine.ts`):

1. **Observe**: the question and recent conversation history are loaded.
2. **Analyse**: Sarvam chat model (`sarvam-105b`) chooses read-only tools.
3. **Act**: up to three tool rounds. Tools (`src/lib/agent/tools.ts`) include financial summary,
   monthly cash flow, expenses by category, income sources, outstanding loans, upcoming EMIs, recurring
   payments, savings-goal progress, purchase affordability, and savings plans.
4. **Propose**: write actions (`create_budget_draft`, `create_savings_goal`) are never executed by the model.
   They appear as proposals that the user must approve in the UI.

When `SARVAM_API_KEY` is absent, or the Sarvam service errors, the assistant falls back to a deterministic
local engine (`src/lib/agent/local.ts`) that answers from the same dataset. The UI shows which engine
answered.

Sarvam endpoints used (server-side only, `src/lib/sarvam/client.ts`):

| Capability | Default model | Route |
| --- | --- | --- |
| Chat / reasoning / tool calling | `sarvam-105b` | `askAssistant` server action |
| Speech to text | `saaras:v4` | `POST /api/stt` |
| Text to speech | `bulbul:v4-flash` | `POST /api/tts` |
| Translation | `mayura:v1` | `translateText` helper |
| Document understanding | `sarvam-vision-v1` | `extractDocumentText` helper |

Voice routes require an authenticated session, return 503 when Sarvam is not configured, and never store audio.

## Import pipeline

`src/lib/imports/engine.ts` is a pure parsing module with no I/O:

- **CSV** with automatic delimiter detection and header aliasing (date, description, debit/credit, balance).
- **XLSX** first sheet via `xlsx`.
- **SMS and email text** parsed for amount, direction, date, method (UPI, card, net banking) and merchant.
- Each row gets a stable fingerprint. Duplicates are flagged against existing rows before anything is written.
- `previewImportRows` / `previewTextImport` show the result; `confirmImport` writes an `import_batches` record
  plus only the selected, non-duplicate rows.

## Repository layout

```
src/
  app/
    (auth)/            login, register, forgot/reset password
    (app)/             authenticated application pages (session guard in layout)
    api/stt, api/tts   authenticated speech routes (server-side Sarvam calls)
    auth/callback      PKCE code exchange
    page.tsx           public landing page
  components/          UI primitives (ui/), feature components, charts
  lib/
    actions/           server actions (transactions, accounts, loans, plans, imports, assistant, settings)
    agent/             tool registry, deterministic fallback, agent loop
    imports/engine.ts  statement and text parsing
    finance.ts         the financial calculation engine
    sarvam/client.ts   Sarvam REST client
    supabase/          browser, server and middleware clients
    validation.ts      zod schemas shared by forms and actions
  types/db.ts          domain model
supabase/migrations/   schema, RLS policies, system categories, realtime publication
mobile/                Flutter companion (source; see mobile/README.md)
```

## Getting started

Requirements: Node.js 20.11+ (22 LTS recommended), npm 10+, a Supabase project.

```bash
npm install
cp .env.example .env.local      # fill in the values described below
```

### 1. Create the database

Use one Supabase project for both web and mobile. Apply the migrations in order:

```bash
supabase link --project-ref <your-project-ref>
supabase db push
```

Migrations are `supabase/migrations/*.sql`. Apply them with the Supabase CLI, or paste them into the SQL
editor in order.

The migrations create the 16 tables, enable Row Level Security on all of them, add ownership checks on
foreign references, create a trigger that provisions a `profiles` row on sign-up, seed the 33 system
categories, and publish the user tables to Supabase Realtime for cross-platform sync.

Then enable email auth in *Authentication → Providers*. In *Authentication → URL configuration* add
`http://localhost:3000/auth/callback` (and your production URL) to the redirect allow-list.

### 2. Environment variables

Copy `.env.example` to `.env.local` and fill in the values. The full list, where each variable is set, and which
ones are secret are in **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)**.

In short: `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` are required. Without them the app shows
a setup screen that lists the missing names. `SUPABASE_SERVICE_ROLE_KEY` is server-only and is used only for account
deletion. `SARVAM_API_KEY` is server-only and enables Sarvam. Without it the assistant uses the offline engine, which is
labelled as not AI.

### 3. Run

```bash
npm run dev       # http://localhost:3000
npm run typecheck   # tsc --noEmit
npm run lint
npm run test        # vitest
npm run build
```

## Deployment (Vercel)

Follow **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)**. It covers Supabase setup, the migration order, the redirect
allow-lists, Google sign-in, Sarvam, and Vercel variables. Nothing in it is verified against a live deployment yet.

## Security checklist

- [x] RLS enabled on all 16 tables, with policies that check `auth.uid()`. (Verified on a local Postgres with stub auth. Not yet verified against a live Supabase project.)
- [x] `anon` role has no table privileges.
- [x] Server-side rate limits, enforced in Postgres (`consume_rate_limit`). They are shared across instances and fail closed. Verified with 15 SQL checks (`supabase/tests/rate_limit_sql_check.py`).
- [x] Account deletion removes the Supabase Auth user through a server-only route. Every user table cascades from `auth.users`. Requires an explicit confirmation, a JSON body, a same-origin request for cookie sessions (CSRF protection), and is rate limited. Covered by unit tests. Not yet run against a live project.
- [x] Content-Security-Policy with a per-request nonce, `strict-dynamic`, no inline scripts, `frame-ancestors 'none'`. Plus `X-Frame-Options`, HSTS, COOP, CORP, and `Permissions-Policy`. Verified in a browser, including injected-script tests.
- [x] No known vulnerabilities in `npm audit` (0 findings). The `xlsx` package was replaced, and the PostCSS advisories were resolved with an override that avoids a Next major upgrade.
- [x] Spreadsheet imports are parsed in the browser with limits (5 MB, 5,000 rows, 40 columns). Legacy `.xls` files are no longer accepted.
- [x] Sarvam and service-role keys are read only by server modules. A unit test fails if a Client Component imports the admin client or the service key is referenced outside its module.
- [x] Route Handlers accept a Supabase access token as `Authorization: Bearer` (Flutter) and verify it with Supabase Auth. Queries run under that user's session, so RLS applies.
- [x] Middleware refreshes sessions and redirects unauthenticated users away from application routes.
- [x] Server actions validate input with zod and check the session before writing.
- [x] Audio is processed in memory and not stored. Uploaded statements are parsed in memory; only the resulting rows are stored.
- [x] Users can export their CSV, withdraw consent, erase financial data, or delete their account from Settings.
- [ ] Prompt-injection defence for persistent document retrieval: not applicable yet, because persistent RAG is not implemented.

## Feature status

Each row says how far the feature has been verified. "Unverified" means the code exists but no end-to-end
evidence has been recorded.

| Area | Status | Evidence |
| --- | --- | --- |
| Ledger, categories, budgets, goals, EMI, loans | Implemented and unit-tested | `finance.test.ts`, `reconciliation.test.ts` |
| Dashboard totals reconcile with categories and monthly cash flow | Verified (unit) | `reconciliation.test.ts` |
| CSV statement import with dedupe preview | Implemented and tested (engine), UI verified in the live E2E suite (not run yet) | `engine.test.ts`, `live-flows.spec.ts` |
| XLSX import (browser, limited) | Implemented and tested (parser and fixture) | `xlsx.test.ts` |
| Security headers and CSP | Verified in a browser | `public-security.spec.ts` |
| Rate limits | Verified in SQL. Not yet exercised over HTTP against a live project | `rate_limit_sql_check.py` |
| Public pages, redirects, API refusals | Verified in a browser (no credentials) | `public-security.spec.ts` |
| Registration, login, dashboard, transactions, isolation, account deletion | Written. **Not executed** (needs your Supabase project) | `live-flows.spec.ts` |
| Google sign-in | Implemented. **Unverified** (needs Google and Supabase configuration) | `signInWithGoogle` and the placeholder E2E test (start only) |
| Sarvam chat, speech, translation, vision | Implemented. **Unverified** (no live calls made) | `src/lib/sarvam` |
| Offline assistant | Implemented and labelled "Offline engine (not AI)" | `src/lib/agent/local.ts` |
| Persistent document RAG (pgvector, embeddings, citations) | **Not implemented** | — |
| Document upload extraction | Implemented. Unverified. Output is text for review, not stored | `POST /api/documents` |
| Reports (PDF export, month-over-month, document-grounded) | **Not implemented** beyond CSV export and the cash-flow view | — |
| Flutter companion | Source present. **Not compiled or tested** (no Flutter SDK here) | `mobile/` |
| Demo data (synthetic) | **Not yet written** | — |
| Deployment on Vercel | **Not deployed** | — |

## Known limitations

- Pasted SMS and email text is parsed heuristically. Bank formats vary, so every row goes through a preview step.
- RBI's mandatory SMS-alert rule for electronic transactions above ₹500 takes effect on 1 January 2027. Not every
  transaction will produce an SMS, so statement import remains the reliable route.
- `POST /api/documents` extracts text from a PDF, PNG or JPEG with Sarvam document understanding (needs `SARVAM_API_KEY`).
  The import dialog does not accept PDF uploads yet. Extracted text needs review before it becomes transactions.
- Sarvam endpoint details come from the public API documentation at `docs.sarvam.ai`. They have not been verified
  against the live API. Check request field names for speech and vision before you rely on them.
- Next.js 15.5 is in use. Next 16 was trialled in a scratch copy: it builds and passes unit tests, but needs an
  ESLint flat-config rewrite, six component refactors for new React Hooks rules, and the `middleware` to `proxy`
  rename. It is a separate upgrade with its own browser verification.
- Pages are rendered per request so the CSP nonce can be applied. This removes static caching of HTML.

## Testing

```bash
npm run typecheck     # tsc --noEmit
npm run lint
npm run test          # vitest: unit tests (finance, import engine, XLSX parser, reconciliation, security)
npm run build
npm run e2e:unconfigured   # build with no Supabase values, then Playwright
npm run e2e                # placeholder mode: Supabase URL set to a host that is never called
npm run e2e:live           # real project; needs E2E_* credentials (see docs/DEPLOYMENT.md)
```

Playwright needs a Chromium binary. Run `npx playwright install chromium` on a machine that can reach the
Playwright CDN. If the CDN is blocked, point `PLAYWRIGHT_CHROMIUM_PATH` at a Chromium binary.

`supabase/tests/rate_limit_sql_check.py` checks the rate-limit SQL against a local Postgres (requires `pgserver` and
`psycopg`). It creates a stub `auth` schema, so never run it against a real project.

The live E2E suite (`tests/e2e/live-flows.spec.ts`) is skipped until its credentials are set. Its results are not
counted as passing until it has run.

## Licence

Proprietary. All rights reserved unless a licence file is added.
