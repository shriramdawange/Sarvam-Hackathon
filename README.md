# DARK — Personal Financial Intelligence

**Your money. One clear picture. Better everyday decisions.**

DARK is a personal finance management and intelligence platform for individuals and households in India. It brings income, expenses, accounts, loans, money lent to others, EMIs, recurring bills, budgets and savings goals into one place. A Sarvam-powered assistant helps users understand their own recorded financial activity through grounded answers, deterministic calculations and approval-based actions.

> **Product identity:** DARK (the current product name; earlier repository history may contain PaisaSense AI or CHIRKUT).
> **Project type:** Full-stack web application + Flutter mobile companion + shared Supabase backend.
> **AI provider:** Sarvam AI, integrated through server-side code.

---

## 1. The problem DARK solves

Personal financial information is often spread across bank statements, UPI messages, cash notes, loan reminders, spreadsheets and separate apps. That makes it difficult to answer simple questions:

- How much did I earn and spend this month?
- How much money do I owe, and how much is owed to me?
- Which bills and EMIs are coming up?
- Am I staying within my budgets?
- Can I afford a planned purchase?
- How much should I save each month to reach a goal?

DARK provides a unified ledger and a single financial calculation engine so that dashboards and AI responses are based on the same underlying records.

### Product goals

1. Give users a clear view of their recorded financial position.
2. Make recording and importing transactions straightforward.
3. Separate real income and consumption spending from transfers, refunds and debt movements.
4. Help users plan budgets, savings and upcoming commitments.
5. Provide a conversational interface that explains financial records in clear language.
6. Protect private financial data through authenticated access, database-level Row Level Security (RLS), and explicit approval for consequential writes.

### What DARK is not

- It is not a bank and does not hold or move users' money.
- It does not claim to show live bank balances unless a supported integration is explicitly implemented.
- It does not scrape banking or UPI applications, silently read SMS/email, or request banking passwords, OTPs or UPI PINs.
- It does not provide regulated investment, tax, legal, credit or financial-advisory services.

---

## 2. Applications and system overview

| Layer | Technology | Responsibility |
| --- | --- | --- |
| Web client | Next.js App Router, React 19, TypeScript | Main responsive financial application |
| UI and charts | Tailwind CSS, reusable UI components, Recharts, Lucide React | Layout, forms, visualizations and navigation |
| Mobile client | Flutter, Dart, Riverpod, go_router | Android-oriented companion experience |
| Authentication | Supabase Auth | Sign-up, sign-in, session management and token verification |
| Database | Supabase PostgreSQL | Shared source of truth for financial records |
| Database security | PostgreSQL Row Level Security | Enforce per-user access at the database boundary |
| Synchronization | Supabase Realtime | Notify clients when relevant records change |
| Server layer | Next.js Server Actions and Route Handlers | Validated, authenticated operations |
| Validation | Zod | Validate user input before writes |
| AI provider | Sarvam AI | Chat, speech, translation and supported document understanding |
| Tests | Vitest and Testing Library | Unit and component-level verification |

### High-level architecture

```mermaid
flowchart TB
    U[User] --> W[Next.js Web App]
    U --> M[Flutter Mobile App]
    W --> A[Next.js Server Actions and Route Handlers]
    M -->|Supabase session / Bearer token| A
    W -->|Authenticated session| A
    A --> V[Zod Validation and Authorization]
    V --> DB[(Supabase PostgreSQL)]
    DB --> RLS[Row Level Security]
    RLS --> DATA[User-scoped Financial Data]
    DATA --> FE[Shared Finance Engine]
    A --> AG[Controlled AI Agent]
    AG --> TOOLS[Whitelisted Financial Tools]
    TOOLS --> FE
    AG --> SARVAM[Sarvam AI API]
    DB --> RT[Supabase Realtime]
    RT --> W
    RT --> M
```

**Important design rule:** the browser and Flutter client use public Supabase configuration and the signed-in user's session. The Sarvam API key is read only on the server. No service-role key or Sarvam secret belongs in a browser bundle or mobile binary.

---

## 3. Main product modules

| Module | Route | Purpose |
| --- | --- | --- |
| Financial overview | `/overview` | Recorded balance, income, spending, cash flow, goals and insights |
| Transactions | `/transactions` | Searchable financial ledger and transaction entry |
| Income | `/income` | Earned income grouped by source and period |
| Expenses | `/expenses` | Spending by category, payment method and time |
| Loans and lending | `/loans` | Borrowed money, money lent, repayments and outstanding amounts |
| EMIs and bills | `/emis` | Installment obligations, recurring payments and due dates |
| Budgets | `/budgets` | Category limits and budget utilization |
| Savings goals | `/goals` | Targets, contributions and progress |
| Analytics | `/analytics` | Cash-flow trends and financial summaries |
| AI companion | `/assistant` | Financial Q&A, tool results and action proposals |
| Financial literacy | `/literacy` | Practical learning about budgeting, saving and financial protection |
| Settings | `/settings` | Profile, accounts, consent, export and privacy controls |

The web app uses a warm, reference-led fintech visual system with a responsive layout. The mobile app uses Material 3 and a five-section bottom navigation: Home, Transactions, Plan, AI Assistant and Profile.

---

## 4. Financial domain rules

Financial software must classify money correctly. DARK keeps these rules in the deterministic finance layer rather than relying on an AI model to calculate totals.

| Money movement | Correct treatment |
| --- | --- |
| Salary, business revenue or other earned money | Income |
| Normal purchase or household payment | Expense |
| Money received as a loan | Borrowing / liability, not income |
| Money given as a loan | Lending / receivable, not ordinary expense |
| Repayment received from a borrower | Recovery of a receivable |
| Repayment made to a lender | Debt servicing, with principal and interest handled separately |
| Transfer between a user's own accounts | Internal transfer, not income or expense |
| Refund for an earlier purchase | Recovery, not new income |
| Transfer into savings | Allocation of money, not consumption spending |

### One calculation engine

`src/lib/finance.ts` owns financial classification and calculations. Dashboards, summaries, analytics and AI tools should call the same functions.

Examples of calculations exposed by the application include:

- Consolidated financial summary.
- Monthly cash flow.
- Expenses grouped by category.
- Income grouped by source.
- Loan and receivable metrics.
- Upcoming EMI metrics.
- Savings-goal progress.
- Purchase affordability scenarios.
- Savings plans.
- Financial insights and spending observations.

**Safe-to-Spend is an estimate for planning.** It is not a live bank balance or a guarantee that a purchase is affordable. Any display of this estimate should explain its inputs and limitations.

---

## 5. AI companion: how Sarvam is used

The assistant combines a language model with deterministic application tools. Sarvam interprets questions and explains results; application code retrieves authorized data and performs arithmetic.

### Agent workflow

```mermaid
flowchart TD
    Q[User asks a question] --> AUTH[Verify signed-in user]
    AUTH --> LOAD[Load only that user's financial dataset]
    LOAD --> MODEL[Sarvam interprets intent]
    MODEL --> CHOOSE{Does the question need a tool?}
    CHOOSE -->|No| ANSWER[Generate grounded explanation]
    CHOOSE -->|Yes| READ[Call an allow-listed read tool]
    READ --> ENGINE[Run deterministic finance calculation]
    ENGINE --> RESULT[Return structured result to agent]
    RESULT --> MORE{More information needed?}
    MORE -->|Yes, within bounded rounds| MODEL
    MORE -->|No| ANSWER
    ANSWER --> USER[Show answer and tool summary]
    MODEL --> WRITE{Is a write action proposed?}
    WRITE -->|Yes| APPROVAL[Show proposal for user approval]
    APPROVAL -->|Approved| SERVER[Validate and execute server action]
    APPROVAL -->|Rejected| STOP[Do not write anything]
```

The current controlled agent loop is implemented in:

- `src/lib/agent/engine.ts` — conversation loop, bounded tool rounds, response state and fallback behavior.
- `src/lib/agent/tools.ts` — allow-listed financial tools and tool schemas.
- `src/lib/agent/local.ts` — deterministic fallback responder.
- `src/lib/actions/assistant.ts` — authenticated assistant server actions and approval-gated writes.
- `src/lib/sarvam/client.ts` — server-side Sarvam API client.

### Tool access

Read tools include financial summary, monthly cash flow, category expenses, income sources, outstanding loans, upcoming EMIs, recurring payments, savings-goal progress, purchase affordability, savings-plan generation, transfer/refund totals and deterministic insights.

Mutating tool proposals currently include:

- `create_budget_draft`
- `create_savings_goal`

The model can propose these actions, but it must not execute them directly. The UI must obtain an explicit user approval, and the server action must validate and authorize the operation before writing.

### Sarvam capabilities in the codebase

| Capability | Config variable | Default model setting | Purpose |
| --- | --- | --- | --- |
| Chat and reasoning | `SARVAM_CHAT_MODEL` | `sarvam-105b` | Conversational answers and tool selection |
| Speech to text | `SARVAM_STT_MODEL` | `saaras:v4` | Convert user speech into text |
| Text to speech | `SARVAM_TTS_MODEL` | `bulbul:v4-flash` | Speak assistant responses |
| Translation | `SARVAM_TRANSLATE_MODEL` | `mayura:v1` | Translate text between supported languages |
| Vision/document understanding | `SARVAM_VISION_MODEL` | `sarvam-vision-v1` | Extract information from supported documents |

The defaults above are repository configuration values, not a guarantee that a model identifier or endpoint will remain current. Confirm supported models, request fields, limits and pricing against the official Sarvam documentation before a release.

### Failure behavior

When Sarvam is not configured or a request fails, the application can fall back to the deterministic local responder. The fallback uses the same financial dataset and calculation rules. The UI should distinguish Sarvam mode, local mode and errors rather than presenting a fallback answer as a successful Sarvam response.

---

## 6. Data imports and ingestion

The product supports user-initiated data entry. Imported financial records must be reviewed before being written to the ledger.

### Current ingestion paths

1. Manual transaction entry.
2. CSV statement import.
3. XLSX statement import.
4. User-pasted transaction alert text.
5. User-provided email content.

### Import pipeline

```mermaid
flowchart TD
    INPUT[User selects a file or pastes text] --> PARSE[Parse and normalize rows]
    PARSE --> MAP[Map dates, descriptions, amounts and debit/credit]
    MAP --> FINGERPRINT[Create stable row fingerprints]
    FINGERPRINT --> DEDUPE[Compare with existing records]
    DEDUPE --> PREVIEW[Show import preview and duplicate warnings]
    PREVIEW --> SELECT[User selects rows to import]
    SELECT --> VALIDATE[Validate selected rows]
    VALIDATE --> WRITE[Write import batch and selected transactions]
    WRITE --> DONE[Refresh ledger and dashboard]
```

Main implementation: `src/lib/imports/engine.ts` for parsing and preview logic, and `src/lib/actions/imports.ts` for authenticated persistence.

A parsing result is not automatically a verified bank transaction. Users should be able to inspect date, description, amount and direction before import. Duplicate detection reduces accidental double entry but should not replace user review.

PDF/document understanding exists as a server route, but the current import interface may not expose PDF upload as a complete end-to-end flow. Treat that as a capability requiring a UI and verification pass, not as a finished import workflow.

---

## 7. Backend, database and security

Supabase is the shared data source for web and mobile.

### Backend responsibilities

- **PostgreSQL:** store profiles and user financial records.
- **Auth:** provide user identity and access tokens.
- **RLS:** restrict reads and writes to records the authenticated user owns.
- **Realtime:** notify clients when subscribed records change.
- **Server Actions:** handle web operations after validation and authorization.
- **Route Handlers:** expose selected server capabilities to the Flutter companion.

The repository migrations define the schema, access policies, system categories and Realtime setup. Apply migrations in timestamp order.

### Security principles

- Enable and preserve RLS on every user-owned table.
- Check ownership not only on the primary row, but also on referenced accounts, categories, loans, goals, import batches and conversations.
- Use the authenticated user's context for queries.
- Never expose service-role credentials or Sarvam credentials to clients.
- Validate all user input at the server boundary.
- Keep AI tools allow-listed; do not give the model arbitrary SQL access.
- Require explicit approval for consequential writes.
- Do not store raw audio unless the product explicitly adds a consented feature requiring it.
- Keep financial exports and data-erasure actions scoped to the requesting user.

### Data flow for an authenticated operation

1. The user signs in through Supabase Auth.
2. The client sends a request with its current authenticated session.
3. The server verifies the user and validates the input.
4. The database operation runs under the user-scoped context.
5. RLS applies the ownership policies.
6. The server returns only the authorized result.
7. Realtime subscribers refresh affected screens when relevant rows change.

---

## 8. Flutter mobile companion

The `mobile/` directory contains the Flutter application source. It shares the same Supabase project and financial records as the web app.

### Mobile stack

- Flutter and Dart.
- Material 3.
- Riverpod for state management.
- go_router for navigation.
- supabase_flutter for authentication and database access.
- Dio for authenticated HTTP requests.
- fl_chart for chart rendering.
- intl for formatting.

### Navigation

| Section | Responsibility |
| --- | --- |
| Home | Financial summary, chart and insight overview |
| Transactions | User-scoped ledger and transaction entry |
| Plan | Budgets, goals and financial commitments |
| AI Assistant | Conversation through the server API |
| Profile | User profile and sign-out |

### Mobile-to-server API

| Method and route | Purpose |
| --- | --- |
| `GET /api/summary?period=month` | Financial summary from the shared finance engine |
| `POST /api/assistant` | AI conversation and read-only tool results |
| `POST /api/documents` | Supported document text extraction |

The mobile client sends the user's Supabase access token as a Bearer token where required. The server verifies the token and performs user-scoped operations. The mobile app must contain only public Supabase configuration and the API origin—never a Sarvam key or service-role key.

See [mobile/README.md](mobile/README.md) for detailed setup and implementation notes.

---

## 9. Repository structure

The repository is organized by application layer and product feature. The following is a guide to the main source areas; individual filenames can change as the project evolves.

```text
.
├── src/
│   ├── app/
│   │   ├── (auth)/                 # Login, registration and password flows
│   │   ├── (app)/                  # Authenticated product pages
│   │   ├── api/                    # Route Handlers for mobile/server capabilities
│   │   └── auth/                   # Authentication callback
│   ├── components/
│   │   ├── ui/                     # Reusable UI primitives
│   │   ├── dashboard/              # Overview and dashboard widgets
│   │   ├── transactions/           # Ledger and transaction UI
│   │   └── ...                     # Feature-specific components
│   ├── lib/
│   │   ├── actions/                # Authenticated server actions
│   │   ├── agent/                  # Agent loop, tools and local fallback
│   │   ├── imports/                # Parsing, preview and deduplication
│   │   ├── sarvam/                 # Sarvam API integration (server-side)
│   │   ├── supabase/               # Browser/server Supabase clients
│   │   ├── finance.ts              # Shared deterministic finance engine
│   │   ├── data.ts                 # Financial dataset loading
│   │   ├── config.ts               # Central environment configuration
│   │   └── validation.ts           # Input validation schemas
│   └── types/                      # Shared domain/database TypeScript types
├── mobile/
│   ├── lib/
│   │   ├── app/                    # Flutter app, router and theme
│   │   ├── core/                   # Config, network, Supabase, Realtime and widgets
│   │   └── features/               # Auth, home, transactions, plan and assistant
│   └── test/                       # Mobile contract tests
├── supabase/
│   └── migrations/                 # Ordered SQL schema and policy migrations
├── .env.example                    # Environment variable template
├── package.json                    # Scripts and dependencies
└── README.md                       # Project documentation
```

---

## 10. Setup and local development

### Prerequisites

- Node.js 20.11 or newer (Node 22 LTS is a sensible development choice).
- npm 10 or newer.
- A Supabase project.
- Supabase CLI for applying database migrations.
- Flutter 3.27 or newer and Android SDK for mobile development.
- A Sarvam API subscription/key for live AI capabilities. The local deterministic fallback can be used without a Sarvam key when configured.

### Web setup

Clone the repository and install dependencies:

```bash
git clone https://github.com/shriramdawange/Sarvam-Hackathon.git
cd Sarvam-Hackathon
npm install
```

Create a local environment file:

```bash
cp .env.example .env.local
```

Fill in the required values. Do not paste secrets into source code or commit the local file.

### Supabase setup

1. Create or select a Supabase project.
2. Add the project URL and publishable key to `.env.local`.
3. Link the CLI to the project.
4. Apply the ordered migrations.

```bash
supabase login
supabase link --project-ref <your-project-ref>
supabase db push
```

If the CLI is not being used, migrations can be applied through the Supabase SQL editor in timestamp order. Review each migration and its target project before applying it.

### Run the web application

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Quality checks

```bash
npm run typecheck
npm run lint
npm run test
npm run build
```

Run checks after changes and fix regressions before merging. See the current `package.json` for the authoritative script list.

### Flutter setup

```bash
cd mobile
flutter pub get
flutter analyze
flutter test
```

The mobile README describes how to generate platform runner files, provide public values using `--dart-define-from-file`, run the app and build an APK. Flutter verification must be run on a machine with Flutter and Android tooling available.

---

## 11. Environment configuration

The committed `.env.example` is the authoritative template. Common settings include:

| Variable | Exposure | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Public | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public | Publishable client key |
| `NEXT_PUBLIC_APP_URL` | Public | Canonical app origin |
| `NEXT_PUBLIC_APP_NAME` | Public | Display name |
| `NEXT_PUBLIC_AUTH_REDIRECT_URL` | Public | Authentication redirect target |
| `SARVAM_API_KEY` | **Server only** | Authenticates Sarvam API requests |
| `SARVAM_BASE_URL` | Server config | Sarvam API base URL |
| `SARVAM_CHAT_MODEL` | Server config | Chat/reasoning model setting |
| `SARVAM_STT_MODEL` | Server config | Speech-to-text model setting |
| `SARVAM_TTS_MODEL` | Server config | Text-to-speech model setting |
| `SARVAM_TRANSLATE_MODEL` | Server config | Translation model setting |
| `SARVAM_VISION_MODEL` | Server config | Vision/document model setting |
| `SARVAM_TIMEOUT_MS` | Server config | Request timeout |
| `NEXT_PUBLIC_AI_DEMO_MODE` | Public flag | Local/fallback behavior |
| `AI_RATE_LIMIT_PER_HOUR` | Server config | Intended AI rate limit |
| `IMPORT_RATE_LIMIT_PER_HOUR` | Server config | Intended import rate limit |
| `MAX_IMPORT_FILE_MB` | Server config | Import-size limit |

Rate-limit configuration values do not prove that distributed enforcement is active. Confirm the actual implementation before relying on them in production.

### Secret handling

Never commit:

- `.env.local` or any environment file with real values.
- Supabase service-role keys.
- Sarvam API keys.
- Database passwords or connection strings.
- Bank credentials, OTPs or UPI PINs.
- Private customer financial data.

Rotate any secret that is accidentally exposed.

---

## 12. Testing and verification

The repository includes Vitest tests for important deterministic logic. The finance engine and import parser are especially important because their output affects every dashboard and AI answer.

Recommended validation sequence:

1. `npm run typecheck` — verify TypeScript types.
2. `npm run lint` — check lint rules.
3. `npm run test` — run unit tests.
4. `npm run build` — verify the production web build.
5. `flutter analyze` — analyze Flutter source.
6. `flutter test` — run mobile tests.
7. `flutter build apk --release` — verify Android release packaging.

Also test behavior, not just compilation:

- A user cannot read or modify another user's data.
- Borrowing does not inflate earned income.
- Lending does not inflate ordinary spending.
- Transfers do not change income or expenses.
- Refunds do not appear as new earnings.
- EMI and loan principal are treated consistently.
- Duplicate imports are flagged before writing.
- Invalid and oversized imports are rejected safely.
- Sarvam failures fall back clearly and do not invent figures.
- AI write proposals do nothing until the user approves them.
- Web and mobile show consistent records after Realtime updates.

Do not claim a check passed unless it was actually run on the current code revision.

---

## 13. Deployment overview

The web application is designed for deployment on a Next.js-compatible host such as Vercel.

1. Import the GitHub repository.
2. Keep the project root at the repository root unless the build configuration changes.
3. Configure the environment variables for the target environment.
4. Set `NEXT_PUBLIC_APP_URL` to the deployed origin.
5. Add the deployed authentication callback URL to Supabase's allowed redirect URLs.
6. Confirm database migrations and RLS policies are applied to the correct Supabase project.
7. Deploy and verify sign-in, dashboard queries, imports and AI routes.

Mark `SARVAM_API_KEY` as a sensitive server-side variable. Never add it to a `NEXT_PUBLIC_*` variable.

---

## 14. Known limits and items to verify

This README describes the repository architecture and intended behavior. It does not imply that every integration has been independently verified in a production environment.

Before a hackathon demo or release, verify:

- The exact Sarvam model IDs, endpoints, request/response schemas and account limits against current official documentation.
- That the deployed environment has the correct Supabase URL and publishable key.
- That all migrations are applied in order and RLS isolation tests pass.
- That the rate limits are actually enforced with a shared store if the app is deployed across multiple instances.
- That document extraction is connected to a complete user review/import flow before presenting it as a finished feature.
- That Flutter has been analyzed, tested and built using an installed Flutter SDK.
- That financial examples and demo data are clearly marked and never confused with real user records.

---

## 15. Contribution and change rules

- Keep financial calculations in `src/lib/finance.ts`; do not reproduce formulas independently in components or AI prompts.
- Keep all Sarvam calls in server-only modules.
- Keep the AI tool registry small, explicit and permission-aware.
- Validate at every server write boundary.
- Preserve user isolation and test cross-user access.
- Keep web and Flutter contracts synchronized.
- Add regression tests for changes to financial classification and imports.
- Update this README when architecture, routes, environment variables or setup steps change.

## Licence

This project is currently marked **Proprietary**. Do not assume it is open source or redistribute it without permission.

---

**DARK — Your financial life, made clearer.**
