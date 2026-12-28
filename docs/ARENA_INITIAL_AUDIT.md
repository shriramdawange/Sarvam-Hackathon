# Initial Audit — PaisaSense AI

Branch: `arena/01ccdf55-sarvam-hackathon` (base `main` at `5883bd3`, which includes PR #1).
Scope: repository intelligence (Phase 1). This document records evidence. It does not claim that any feature is verified in production.

## 1. Baseline results on this branch

| Check | Command | Result |
| --- | --- | --- |
| Typecheck | `npx tsc --noEmit` | Pass (exit 0) |
| Lint | `npm run lint` | Pass, no warnings |
| Unit tests | `npx vitest run` | Pass, 31 of 31 (2 files) |
| Production build | `npm run build` | Pass, 22 routes (last run on the same tree, `f0c21d5`) |
| Dependency audit | `npm audit` | **12 findings: 3 critical, 5 high, 4 moderate** |
| Flutter analyze / test | — | Not run. Flutter SDK unavailable in the sandbox |
| Playwright e2e | — | Not present. No e2e suite in the repository |

No failures were found in the existing checks. Nothing was changed to make them pass.

## 2. Routes discovered

**Pages (App Router)**

| Route | Type | Notes |
| --- | --- | --- |
| `/` | Public | Landing page with an illustrative preview, labelled as illustrative |
| `/login`, `/register`, `/forgot-password`, `/reset-password-confirm` | Public (auth) | Server actions, Supabase Auth |
| `/overview` | Protected | Command centre, computed from `getFinanceDataset` |
| `/transactions` | Protected | Paginated ledger (PAGE_SIZE 25) |
| `/income`, `/expenses` | Protected | `expenses` supports `?period=` |
| `/loans`, `/emis`, `/budgets`, `/goals` | Protected | `budgets` supports `?month=YYYY-MM` |
| `/analytics` | Protected | Supports `?period=` |
| `/assistant` | Protected | AI companion chat |
| `/literacy` | Protected | Static lessons |
| `/settings` | Protected | Profile, accounts, consents, export, import history, erase data |
| `/auth/callback` | Route handler | PKCE code exchange |

**API route handlers**

| Route | Auth | Purpose |
| --- | --- | --- |
| `POST /api/stt` | Cookie session (`getCurrentUser`) | Speech to text (Sarvam Saaras) |
| `POST /api/tts` | Cookie session | Text to speech (Sarvam Bulbul) |
| `GET /api/summary` | Cookie session or Bearer token | Finance summary for mobile clients |
| `POST /api/assistant` | Cookie session or Bearer token | Agent chat for mobile clients |
| `POST /api/documents` | Cookie session or Bearer token | PDF, PNG or JPEG text extraction (Sarvam Vision) |

**Server actions** (`src/lib/actions/*`): transactions, accounts, loans, plans, imports, assistant, settings, plus auth actions in `src/lib/auth/actions.ts`.

## 3. Features discovered

Implemented as code, with unit or database coverage noted:

- Transaction CRUD, with categories and accounts (server actions).
- Income and expense views, period switching, analytics.
- Loans and lending (principal, repayments, outstanding balance, principal/interest split).
- EMIs and recurring bills, with confirmation before delete.
- Budgets (consumption spend only) and savings goals (recorded contributions).
- Finance engine in `src/lib/finance.ts`: classification, summaries, cash flow, affordability, savings plan, insights. Covered by 14 tests.
- CSV, XLSX and pasted SMS or email import, with preview and duplicate detection. Covered by 12 parser tests.
- Settings: profile, accounts, consent records, CSV export, import history, deletion of finance data.
- AI companion: agent loop with read-only tools, approval-gated write proposals, deterministic offline fallback.
- Cross-platform sync: Realtime subscription in the web app and in the Flutter companion. Requires migration `20261225090200`.
- Flutter companion (`mobile/`): source only, five tabs. Not compiled.

## 4. Broken or incomplete functionality

Confirmed from code reading or tests:

1. **Account deletion is incomplete.** `deleteAllUserData` (`src/lib/actions/imports.ts`) deletes rows in user tables. It does not delete the Supabase Auth user, so the account still exists and can sign in. The service-role admin client was removed earlier, so this needs a server-side path with an admin credential.
2. **Rate limits are defined but never enforced.** `config.limits.aiPerHour` and `importPerHour` are read in `src/lib/config.ts` and used nowhere. The AI and import routes have no throttling.
3. **PDF import UI is missing.** `POST /api/documents` extracts text, but the import dialog accepts only CSV, XLSX and pasted text.
4. **Sarvam endpoints are unverified.** Paths and request fields were written from memory. The sandbox cannot reach `api.sarvam.ai` or `docs.sarvam.ai`, so no call has succeeded.
5. **Supabase integration is unverified against a live project.** Sign-in, RLS with real JWTs and Realtime have not run end to end. RLS was tested only on a local PostgreSQL with a stub `auth` schema.
6. **Flutter companion is unverified.** Only a parse check was run. Type errors and runtime behaviour are unknown.

Not yet exercised in a browser: every page's interactive elements, responsive layout, and loading and error states. These are listed as unverified, not as broken.

## 5. Missing functionality (against the DARK directive)

- Persistent RAG: no document storage bucket, no `pgvector`, no embeddings, no retrieval, no citations.
- Sarvam EmbeddingGemma 2, Prism, Sarvam Voice Agents SDK: not integrated.
- Advanced reports: no PDF export, no month-over-month report, no document-grounded summary.
- Playwright end-to-end tests and CI workflow.
- Production deployment, Google OAuth configuration and a public demo dataset.

## 6. Security weaknesses

| Severity | Finding | Location |
| --- | --- | --- |
| High | Account deletion leaves the auth user in place | `src/lib/actions/imports.ts` |
| High | No rate limiting on AI, speech or import endpoints | `src/lib/config.ts` (defined, not used) |
| High | `xlsx` (SheetJS) parses untrusted spreadsheets in the browser. The installed version has a prototype-pollution advisory and no npm fix | `src/components/import/import-dialog.tsx` |
| Medium | No Content-Security-Policy header | `next.config.mjs` (other security headers are set) |
| Medium | Auth callback `next` parameter is prefix-checked. Redirects stay on the same origin, so this is not an open redirect, but it should be validated more strictly | `src/app/auth/callback/route.ts` |
| Low | Speech routes (`/api/stt`, `/api/tts`) accept any signed-in user with no size or rate limit | `src/app/api/stt`, `src/app/api/tts` |

Checked and found acceptable:

- **No Sarvam or agent code reaches the client bundle.** Client components import only types from `src/lib/agent/engine` and `src/lib/imports/engine`. Type imports are erased at build time.
- **Only public Supabase values are read in browser code.** `src/lib/supabase/client.ts` reads `NEXT_PUBLIC_*` values only.
- **RLS, verified locally.** 16 tables, 22 policies. Fourteen checks passed: cross-user reads and writes are denied, cross-user references are rejected, `anon` has no access, and the signup trigger creates a profile. This ran on a local PostgreSQL, not on Supabase.
- **File size limit** on `/api/documents` (`MAX_IMPORT_FILE_MB`), and a MIME allow-list.
- **Logging.** No `console.*` calls in `src/`, so no obvious sensitive-data logging.

## 7. Dependency vulnerabilities (`npm audit`)

| Package | Scope | Severity | Issue | Fix available |
| --- | --- | --- | --- | --- |
| vitest | dev | critical | Arbitrary file read via UI server | 5.x (major) |
| vite | dev | critical | Path traversal in optimized deps | via vitest 5.x |
| tinypool | dev | critical | Prototype pollution gadget | via vitest 5.x |
| jsdom | dev | high | Via parse5 denial of service | 31.x (major) |
| next | runtime | high | PostCSS XSS in CSS stringify (bundled PostCSS) | 16.x (major) |
| postcss | dev/build | high | Arbitrary file read, information disclosure | via next 16.x |
| xlsx | runtime | high | Prototype pollution, ReDoS | **None on npm** |
| zod | runtime | high | Memory exhaustion on oversized constrained collections | 4.x (major) |
| (moderate) | — | — | four moderate advisories | see `npm audit` |

Fixes need major-version upgrades. Each one needs its own compatibility check. Blind upgrades are not acceptable, so every upgrade below is verified by typecheck, lint, tests and build before it is kept.

## 8. Implementation priorities

Ordered by risk to the product, then by effort:

1. **Dependency and security fixes (in progress):** upgrade `vitest`, `zod` and `next` where the upgrade passes all checks. Replace or sandbox `xlsx`, or limit its input size and run it server-side.
2. **Rate limiting** on AI, speech and import endpoints, with a Postgres counter table so it works across instances. Test it against the local PostgreSQL.
3. **Full account deletion** through a server-only admin path. Remove the auth user after data.
4. **Content-Security-Policy** header, tested in the browser.
5. **Browser verification of every route** with Playwright, including mobile and desktop viewports.
6. **Document RAG.** Requires Sarvam EmbeddingGemma 2 access and Supabase pgvector. Blocked until credentials and a Supabase project are available.
7. **Sarvam validation.** Each service needs a successful live call before it is claimed to work. Blocked until `SARVAM_API_KEY` is supplied and the sandbox can reach `api.sarvam.ai`.
8. **Deployment and public demo.** Blocked until a Supabase project, Google OAuth credentials and a Vercel project are connected.

## 9. Blockers observed in this sandbox

- `api.sarvam.ai`, `docs.sarvam.ai`, `supabase.com` and `api.vercel.com` are unreachable (HTTP 000). `registry.npmjs.org` is reachable.
- `SARVAM_API_KEY` and the Supabase public variables are not set.
- Flutter SDK is not installed, and its download host is blocked.
