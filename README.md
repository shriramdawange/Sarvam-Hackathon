# DARK — Personal Financial Intelligence

**Understand your money. Decide smarter. Live better.**

DARK is a personal finance intelligence platform for everyday financial life. It brings recorded income, expenses, accounts, borrowing, lending, EMIs, recurring payments, budgets and savings goals together, then helps users understand those records through financial calculations and a Sarvam-powered AI companion.

## Applications

- **Web:** Next.js App Router, TypeScript, Tailwind CSS, Recharts.
- **Mobile:** Flutter application in `mobile/`, sharing the same Supabase project and financial data.
- **Backend:** Supabase PostgreSQL, Auth, Row Level Security and Realtime.
- **AI:** Sarvam AI, called only from server-side modules.

## Product principles

1. **Supabase is the financial source of truth.** Dashboard metrics and AI tool results derive from stored user records.
2. **One financial calculation engine.** `src/lib/finance.ts` owns financial classification and calculations. The UI and assistant use the same logic.
3. **Financial rules are encoded in software.**
   - Borrowed money is not income.
   - Lending is a receivable, not ordinary spending.
   - Internal transfers do not increase income or expenses.
   - Refunds are recoveries, not new earnings.
   - Loan principal servicing is separated from consumption spending.
4. **Safe by default.** Every user-owned table is protected with RLS; secrets remain server-side.
5. **No silent financial access.** No bank scraping, no silent SMS/inbox reading and no requests for passwords, OTPs or UPI PINs.
6. **AI supports decisions, not regulated advice.** Calculations are deterministic; the model explains results and can propose actions for user approval.

For a reproducible hackathon walkthrough, evidence rubric and metrics checklist, see the [DARK hackathon scorecard](docs/SARVAM_HACKATHON_SCORECARD.md).

## Sarvam integrations

DARK uses Sarvam for financial reasoning, Indian-language voice, document extraction, multilingual content and assisted review. See the [Sarvam integration map](docs/SARVAM_INTEGRATIONS.md) for actual routes, model names, privacy notes and validation steps.

- **Already in app:** Sarvam 105B, Token Factory (GLM-5.3 and EmbeddingGemma 2), Prism, Saaras, Bulbul, Dictate, Mayura/Translate, Document AI and Content Studio.
- **Provisioning still required:** Voice Agents needs a configured and committed Sarvam agent plus the browser SDK/WebSocket integration; see [docs/SARVAM_VOICE_AGENT_BLUEPRINT.md](docs/SARVAM_VOICE_AGENT_BLUEPRINT.md). Cowork is a separate Sarvam workspace product; its DARK Finance Ops Copilot blueprint is in [docs/SARVAM_COWORK_AGENT.md](docs/SARVAM_COWORK_AGENT.md).

Do not describe Voice Agents or Cowork as live in-app integrations until their setup and end-to-end tests are complete. Sarvam calls are server-side; review user consent and data handling before sending statements, audio, media or prompts to the provider.

## DARK experience

The authenticated app uses a reference-led warm fintech design:

- Warm light-gray canvas and rounded white surfaces.
- Orange emphasis for key earnings and positive action.
- Charcoal/ink for strong contrast and spending metrics.
- Compact vertical icon rail with horizontal pill navigation.
- Responsive mobile bottom navigation.
- Shared financial pages for activity, accounts, loans, EMIs, budgets, goals, reports and AI coaching.
- Dark mode retains the same semantic palette.

The overview dashboard displays actual records: recorded balance, income, spending, cash flow, account summaries, transactions, category analysis, goal progress, upcoming commitments and AI insights.

**Safe-to-Spend is a planning estimate, not a live bank balance or guarantee of affordability.** It must state its inputs and data limitations and should be checked against current account information and upcoming obligations.

## Feature map

| Module | Route | Purpose |
| --- | --- | --- |
| Financial overview | `/overview` | Balances, cash flow, income, spending, insights and goals |
| Transactions | `/transactions` | Searchable financial ledger and transaction entry |
| Income | `/income` | Income by source and period |
| Expenses | `/expenses` | Expense categories and trends |
| Loans & lending | `/loans` | Borrowed and lent money, repayments and balances |
| EMIs & bills | `/emis` | Recurring obligations and due dates |
| Budgets | `/budgets` | Spending limits and budget utilization |
| Goals | `/goals` | Savings targets and contributions |
| Analytics | `/analytics` | Trends and financial summaries |
| AI companion | `/assistant` | Sarvam-powered financial Q&A and action proposals |
| Financial literacy | `/literacy` | Practical money education |
| Settings | `/settings` | Profile, accounts, consent, export and privacy |

## Technical stack

### Web
- Next.js App Router
- React 19
- TypeScript
- Tailwind CSS
- Recharts
- Lucide React

### Mobile
- Flutter
- Dart
- Riverpod
- go_router
- Supabase Flutter SDK

### Backend and data
- Supabase PostgreSQL
- Supabase Auth
- Row Level Security
- Supabase Storage and Realtime
- Next.js Route Handlers and server actions
- Zod validation

### AI
- Sarvam chat/reasoning model
- Saaras speech-to-text
- Bulbul text-to-speech
- Mayura translation
- Sarvam Vision for supported document understanding

Model identifiers and request details are configurable. Verify them against the current Sarvam API documentation before production deployment.

## AI execution model

```text
User question
    ↓
Intent and context understanding
    ↓
Authorized financial tools
    ↓
Deterministic finance engine
    ↓
Structured results
    ↓
Sarvam explanation
    ↓
Recommendation or proposed action
    ↓
User approval for consequential writes
```

The AI cannot run unrestricted SQL, access arbitrary user records or execute financial actions without authorization.

## Data ingestion

MVP supported methods:
- Manual transaction entry.
- CSV and XLSX statements.
- User-provided transaction message text.
- User-provided email content.

Future data integrations must use supported, consent-based mechanisms. Direct access to Google Pay, PhonePe or bank applications must not be assumed. Any Account Aggregator integration must use an eligible regulated partner and follow applicable rules.

## Production readiness

See [docs/PRODUCTION_READINESS.md](docs/PRODUCTION_READINESS.md) for the code-level usage ledger, rate limits, admin access model, security notes and future rollout checklist. The migration described there is source code only and must be applied separately in an isolated, approved environment.

## Getting started

Requirements: Node.js 22+, npm 10+ and a Supabase project.

```bash
npm install
cp .env.example .env.local
```

Configure the environment variables listed in `.env.example`, then apply the Supabase migrations:

```bash
supabase link --project-ref <your-project-ref>
supabase db push
```

Run locally:

```bash
npm run dev
npm run typecheck
npm run lint
npm run test
npm run build
```

## Environment and secrets

- `NEXT_PUBLIC_SUPABASE_URL`: public Supabase project URL.
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: public publishable key.
- `SARVAM_API_KEY`: server-only Sarvam API key.
- `NEXT_PUBLIC_APP_URL`: deployed app URL.

Never commit `.env.local`, service-role keys, Sarvam secrets, bank credentials, OTPs or UPI PINs.

## Repository layout

```text
src/
  app/                 Next.js routes and API endpoints
  components/          Shared shell, dashboard, forms, charts and UI
  lib/
    actions/           Authenticated server actions
    agent/             Tool registry and agent loop
    finance.ts         Deterministic financial calculation engine
    imports/           CSV/XLSX/text import parsing
    sarvam/            Server-side Sarvam client
    supabase/          Browser/server Supabase clients
  types/               Financial domain types
supabase/
  migrations/          Database schema and RLS policies
mobile/                 Flutter companion
```

## Engineering rules

- Preserve one shared financial ledger for web and Flutter.
- Reuse existing finance engine functions.
- Never put secret keys in client components.
- Keep RLS enabled and test cross-user isolation.
- Keep amounts in safe integer minor units or appropriate decimal representations.
- Preview imports and handle duplicates before writing.
- Make the source and confidence of financial data visible.
- Do not present estimates as verified account information.

---

**DARK — Your money, made clear.**
