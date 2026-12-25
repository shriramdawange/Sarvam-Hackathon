# PaisaSense AI — Unified Personal Finance Intelligence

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

| Variable | Scope | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | public | Project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | public | Publishable (anon) key |
| `SARVAM_API_KEY` | **server only** | Enables Sarvam chat, speech and translation |
| `NEXT_PUBLIC_APP_URL` | public | Canonical origin for links |
| `NEXT_PUBLIC_AI_DEMO_MODE` | public | Allows the deterministic fallback engine when Sarvam is absent |

The app does not hold a service-role key. All data access runs under the signed-in user's session, so RLS
applies to every query. Missing `NEXT_PUBLIC_SUPABASE_*` values are reported by `missingPublicEnv()` in
`src/lib/config.ts`.

### 3. Run

```bash
npm run dev       # http://localhost:3000
npm run typecheck   # tsc --noEmit
npm run lint
npm run test        # vitest
npm run build
```

## Deployment (Vercel)

1. Import the repository in Vercel and set the root directory to the repository root.
2. Add every variable from `.env.example` for the Production and Preview environments. Mark
   `SARVAM_API_KEY` as sensitive.
3. Set `NEXT_PUBLIC_APP_URL` to the deployed origin and add the same origin's `/auth/callback` to the
   Supabase redirect allow-list.
4. Deploy. Every `/app` route is rendered per request, so no user data is cached at the edge.

## Security checklist

- [x] RLS enabled on all 16 tables (`enable row level security`), with policies that check `auth.uid()`.
- [x] Cross-table references (account, category, loan, goal, batch, conversation) verified inside RLS `with check` clauses.
- [x] `anon` role has no table privileges.
- [x] Sarvam key is read only by server modules (`src/lib/sarvam`, Route Handlers, server actions). The app has no service-role key.
- [x] Route Handlers that the Flutter app calls accept a Supabase access token as `Authorization: Bearer` and verify it with Supabase Auth. They run queries under that user's token, so RLS applies.
- [x] Middleware refreshes sessions and redirects unauthenticated users away from `/(app)` routes.
- [x] Server actions validate every input with zod and re-check the session before writing.
- [x] Audio is processed in memory and not persisted. Uploaded statements are parsed in memory; only the resulting rows are stored.
- [x] Users can export their CSV, withdraw consent, and erase all financial data from Settings.
- [ ] Rate limiting values are defined (`AI_RATE_LIMIT_PER_HOUR`, `IMPORT_RATE_LIMIT_PER_HOUR`) but need a shared store (for example Upstash or a Postgres counter table) before they are enforced in multi-instance production.

## Known limitations

- Pasted SMS and email text is parsed heuristically. Bank formats vary, so every row goes through a preview step.
- RBI's mandatory SMS-alert rule for electronic transactions above ₹500 takes effect on 1 January 2027. Not every
  transaction will produce an SMS, so statement import remains the reliable route.
- `POST /api/documents` extracts text from a PDF, PNG or JPEG with Sarvam document understanding (needs `SARVAM_API_KEY`). The import dialog does not accept PDF uploads yet. Extracted text needs a review step before it becomes transactions.
- Sarvam endpoint details come from the public API documentation at `docs.sarvam.ai`. Check them against the
  current docs before going live, especially request field names for speech and vision.

## Testing

```bash
npm run test
```

The finance engine and import parser are pure functions and are covered by unit tests in `src/**/*.test.ts`.

## Licence

Proprietary. All rights reserved unless a licence file is added.
