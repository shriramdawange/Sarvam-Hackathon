<div align="center">

<img src="https://capsule-render.vercel.app/api?type=waving&color=0:171411,45:8B451F,100:EF8A52&height=230&section=header&text=DARK&fontSize=76&fontColor=FFFFFF&animation=fadeIn&fontAlignY=36&desc=YOUR%20MONEY%2C%20MADE%20CLEAR.&descAlignY=62&descSize=19" width="100%" alt="DARK — Your money, made clear" />

<br/>

[![Next.js](https://img.shields.io/badge/Next.js-15-black?style=for-the-badge&logo=nextdotjs)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-20232A?style=for-the-badge&logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript)](https://www.typescriptlang.org/)
[![Flutter](https://img.shields.io/badge/Mobile-Flutter-02569B?style=for-the-badge&logo=flutter)](https://flutter.dev/)
[![Supabase](https://img.shields.io/badge/Data-Supabase-3FCF8E?style=for-the-badge&logo=supabase)](https://supabase.com/)
[![Sarvam AI](https://img.shields.io/badge/AI-Sarvam-FF8B55?style=for-the-badge)](https://www.sarvam.ai/)

<br/>

### Understand your money. Decide smarter. Live better.

**DARK is a personal financial intelligence platform that brings income, expenses, accounts, borrowing, lending, EMIs, budgets and savings goals into one clear picture—then helps you understand your finances with explainable calculations and an AI companion.**

<br/>

[**Explore the product ↓**](#-what-is-dark) &nbsp; · &nbsp;
[**Architecture**](#-how-dark-works) &nbsp; · &nbsp;
[**Run locally**](#-run-dark-locally) &nbsp; · &nbsp;
[**Hackathon scorecard**](docs/SARVAM_HACKATHON_SCORECARD.md) &nbsp; · &nbsp;
[**RAG & Intelligence**](docs/RAG_AND_FINANCIAL_INTELLIGENCE.md) &nbsp; · &nbsp;
[**Public Launch Guide**](docs/PUBLIC_LAUNCH_GUIDE.md) &nbsp; · &nbsp;
[**UI/UX Checklist**](docs/UI_UX_RELEASE_CHECKLIST.md)

<br/>

<sub>Built for everyday financial clarity • INR-first • English, Hindi and Marathi workflows</sub>

</div>

---

## ✦ What is DARK?

Money is usually scattered across bank messages, spreadsheets, notes, loan reminders and mental calculations. DARK brings those records into one structured workspace.

It is designed around a simple idea:

> **The numbers should be calculated by reliable software. AI should help people understand them—not invent them.**

DARK combines a shared financial ledger, a deterministic finance engine, a responsive web experience, a Flutter companion and optional AI capabilities for explanation, voice, document reading and multilingual workflows.

## ✨ The experience

<table>
<tr>
<td width="50%" valign="top">

### 💰 One financial picture
Income, expenses, account balances, borrowing, lending, EMIs and recurring commitments in a unified view.

### 📊 Clear financial insights
Cash flow, spending patterns, category analysis, savings progress and upcoming obligations.

### 🎯 Budgets and goals
Set limits, track contributions, understand progress and see what remains to reach a target.

</td>
<td width="50%" valign="top">

### 🤝 AI financial companion
Ask questions about your recorded financial activity. Get explanations grounded in the data available in your account.

### 🎙️ Voice and languages
Use speech input, spoken responses, voice-note cleanup and translation workflows.

### 📄 Document and content tools
Preview statement imports, extract text from supported documents and create multilingual media workflows.

</td>
</tr>
</table>

## 🧭 Product modules

| Module | What it helps with | Web route |
| :--- | :--- | :--- |
| **Financial overview** | Balances, cash flow, income, expenses, goals and upcoming commitments | `/overview` |
| **Transactions** | Search, filter, create and review financial activity | `/transactions` |
| **Income & expenses** | Understand money received and money spent | `/income` · `/expenses` |
| **Loans & lending** | Track borrowed money, money lent, repayments and outstanding amounts | `/loans` |
| **EMIs & bills** | Review recurring obligations and due dates | `/emis` |
| **Budgets** | Set spending limits and monitor utilization | `/budgets` |
| **Savings goals** | Set targets and track contributions | `/goals` |
| **Analytics** | Explore trends and financial summaries | `/analytics` |
| **AI companion** | Ask questions and review proposed actions | `/assistant` |
| **Financial literacy** | Learn practical money concepts | `/literacy` |
| **Settings & privacy** | Manage profile, consent, exports and preferences | `/settings` |

## 🧠 What makes the finance engine different?

DARK does not treat every movement of money as income or spending. Its calculation layer encodes important financial distinctions:

| Financial event | How DARK treats it |
| :--- | :--- |
| Salary or other earned income | Income |
| Ordinary purchase or bill | Expense |
| Money borrowed | Liability—not earned income |
| Money lent to someone | Receivable—not ordinary spending |
| Transfer between your own accounts | Transfer—not new income or expense |
| Refund | Recovery—not new earnings |
| Loan principal repayment | Liability servicing, separated from consumption spending |

**Safe-to-Spend is a planning estimate.** It is not a live bank balance, a guarantee of affordability or a substitute for checking current balances and upcoming obligations.

## 🏗️ How DARK works

The platform separates user experience, authenticated data access, deterministic financial calculations and AI explanation.

```mermaid
flowchart TB
    U["👤 User"]
    subgraph CLIENTS["DARK applications"]
      W["🌐 Web app<br/>Next.js · React"]
      M["📱 Mobile app<br/>Flutter · Riverpod"]
    end
    subgraph SERVER["Application services"]
      A["Authenticated server actions<br/>and API routes"]
      F["Financial calculation engine<br/>classification · totals · insights"]
      AI["AI orchestration<br/>authorized tools · approval gates"]
    end
    DB[("Financial data<br/>PostgreSQL · Auth · RLS")]
    S["Sarvam AI services<br/>reasoning · voice · documents · translation"]
    U --> W
    U --> M
    W --> A
    M --> A
    A --> F
    A <--> DB
    AI --> F
    AI <--> S
    A --> AI
```

### AI execution flow

```text
User question
     │
     ▼
Understand intent and relevant context
     │
     ▼
Call only authorized financial tools
     │
     ▼
Run deterministic finance calculations
     │
     ▼
Return structured results to the assistant
     │
     ▼
Explain the result in clear language
     │
     ▼
Propose an action, when appropriate
     │
     ▼
User approval before consequential changes
```

The assistant is not given unrestricted SQL access. It should only work with the signed-in user's authorized records and the tools exposed by the application.

## 🇮🇳 Sarvam AI integration map

Sarvam capabilities are used where they add value to a real financial workflow—not just as disconnected API demonstrations.

| Capability | DARK experience | Implementation status |
| :--- | :--- | :--- |
| **Sarvam 105B** | Main financial assistant and explanation | Implemented in app |
| **Token Factory** | Independent second opinion | Implemented in app |
| **EmbeddingGemma 2** | Semantic ranking of text supplied to the search request | Implemented in app |
| **Sarvam Prism** | Review prioritization and missing-detail checks | Implemented in app |
| **Saaras** | Speech-to-text for voice questions | Existing app integration |
| **Bulbul** | Spoken assistant responses | Existing app integration |
| **Dictate** | Clean voice-note draft for user review | Implemented in app |
| **Mayura / Translate** | Translation workflows | Implemented in app |
| **Document AI** | Asynchronous extraction from supported documents | Implemented in app |
| **Content Studio** | Media dubbing workflow and export-status polling | Implemented in code; live provider validation required |
| **Voice Agents** | Dedicated real-time voice assistant | **Not live in app yet** |
| **Cowork** | Human-reviewed finance operations workspace | **Workspace blueprint only** |

<sub>“Implemented in app” describes the code path, not proof of live provider credentials, production availability or end-to-end validation. Voice Agents and Cowork are deliberately not presented as live application features.</sub>

For endpoints, provider details, data handling and the validation checklist, see [the detailed integration map](docs/SARVAM_INTEGRATIONS.md).

## 🔐 Privacy, safety and user control

Financial data deserves a higher standard of care.

- **Account isolation:** User-owned records are protected by database access policies and authenticated sessions.
- **Server-side secrets:** Provider and privileged credentials belong only in private server environments—not browser bundles or mobile builds.
- **No silent access:** DARK does not silently read SMS, email, bank apps or other personal accounts.
- **No payment execution:** DARK does not initiate transfers, payments or banking actions.
- **User-reviewed imports:** Imported rows are previewed and deduplicated before confirmation.
- **Human approval:** Consequential AI-proposed changes require explicit user approval.
- **Permission-based media:** Upload or process only documents, audio and media that you are authorized to share.
- **Responsible guidance:** DARK is educational financial software, not regulated investment, lending or credit advice.

## 📥 Data you can bring in

Current workflows include:

- Manual transaction entry.
- CSV and Excel statement imports.
- User-provided transaction-message text.
- User-provided email content.
- Supported PDF, PNG and JPEG document extraction.
- Voice input and voice-note drafts.

Imports are not treated as verified bank connections. Direct access to Google Pay, PhonePe or bank applications must not be assumed.

## 🧰 Technology

<div align="center">

| Layer | Technologies |
| :--- | :--- |
| **Web** | Next.js App Router · React 19 · TypeScript · Tailwind CSS |
| **Mobile** | Flutter · Dart · Riverpod · go_router |
| **Data & identity** | Supabase PostgreSQL · Auth · Row Level Security · Realtime |
| **Server** | Next.js Route Handlers · Server Actions · Zod |
| **Visualization** | Recharts · Lucide |
| **AI** | Sarvam reasoning · Saaras · Bulbul · Mayura · Document AI · Prism · Token Factory |

</div>

## 📂 Repository map

```text
Sarvam-Hackathon/
├── src/
│   ├── app/                     # Web pages, auth and API routes
│   │   ├── (app)/               # Authenticated product workspace
│   │   ├── (auth)/              # Sign-in and account flows
│   │   └── api/                 # Server-side API endpoints
│   ├── components/              # Product UI, charts, forms and assistant
│   ├── lib/
│   │   ├── actions/             # Authenticated server actions
│   │   ├── agent/               # Assistant orchestration and tools
│   │   ├── imports/             # Statement parsing and deduplication
│   │   ├── sarvam/              # Server-side provider client
│   │   ├── supabase/            # Data and auth clients
│   │   └── finance.ts           # Deterministic finance engine
│   └── types/                   # Domain types
├── mobile/
│   └── lib/                     # Flutter application
├── supabase/
│   └── migrations/              # Versioned database schema and policies
├── docs/
│   ├── SARVAM_INTEGRATIONS.md
│   ├── SARVAM_HACKATHON_SCORECARD.md
│   ├── SARVAM_VOICE_AGENT_BLUEPRINT.md
│   ├── SARVAM_COWORK_AGENT.md
│   └── PRODUCTION_READINESS.md
├── tests/                       # Focused regression and security tests
├── .github/workflows/           # CI and CodeQL
└── README.md
```

## 🚀 Run DARK locally

### Requirements

- Node.js **22 or later**
- npm
- A Supabase project for authenticated data and application workflows
- Flutter SDK only when running the mobile companion

### 1. Get the code

```bash
git clone https://github.com/shriramdawange/Sarvam-Hackathon.git
cd Sarvam-Hackathon
npm install
```

### 2. Configure a private local environment

```bash
cp .env.example .env.local
```

Fill in the required values in your private `.env.local` file. The exact variables and feature-specific settings are documented in [.env.example](.env.example).

Never commit this file. Never put a service-role key, provider secret or other privileged credential in a client-side variable.

### 3. Database setup is a separate operator step

DARK requires a compatible database schema and access policies. Review the versioned files under `supabase/migrations/` and apply them only to a project you own or are explicitly authorized to manage, using your normal database change process.

**This README does not link, modify or apply a database migration automatically.** The platform-readiness migration is code in the repository; it has not been applied to a live project as part of this code-only work.

### 4. Start the web application

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### 5. Run the engineering checks

```bash
npm run typecheck
npm run lint
npm run test
npm run build
```

### 6. Run the Flutter companion

```bash
cd mobile
flutter pub get
flutter analyze
flutter test
flutter run
```

Configure the mobile app's public client values and API origin using the build-time configuration documented in [mobile/README.md](mobile/README.md). Do not put server secrets in Flutter configuration.

## ⚙️ Environment variables

The repository provides [.env.example](.env.example) as the canonical variable list. Main configuration categories include:

| Category | Purpose |
| :--- | :--- |
| Public application URL | Auth callbacks and canonical links |
| Public database client values | Browser/mobile client connection |
| Server-only database credential | Privileged server-side usage metering and audit operations |
| Server-only AI provider credential | Sarvam API calls |
| Application signing secret | User-bound, time-limited media-status tokens |
| Rate-limit settings | Per-user usage and request caps |

Keep all private values in the relevant local or hosted secret manager. Do not paste secrets into issues, pull requests, screenshots or README files.

## 🧪 Quality, evidence and readiness

DARK has unit coverage for financial classification, security-sensitive token handling, media signatures and related application behavior. CI workflows cover type checking, linting, tests, production build and CodeQL analysis.

Use the [DARK Hackathon Scorecard](docs/SARVAM_HACKATHON_SCORECARD.md) for a reproducible 5–6 minute demo, evaluation dimensions, metrics and pre-demo checklist.

Read the [Production Readiness Notes](docs/PRODUCTION_READINESS.md) before any release. They document current implementation controls and unresolved release blockers. A successful CI run does not by itself prove production safety, live provider availability or deployment readiness.

## 🗺️ Roadmap

- [x] Unified personal-finance data model and core product modules.
- [x] Deterministic finance calculations shared by dashboard and assistant tools.
- [x] Web product and Flutter companion foundations.
- [x] Sarvam assistant, voice, translation, document and content workflows in code.
- [x] Usage metering, audit controls and additional security hardening in code.
- [ ] Complete isolated database migration, RLS and cross-user authorization tests.
- [ ] Validate every provider integration against the actual authorized Sarvam account.
- [ ] Complete Voice Agents SDK and secure real-time voice path.
- [ ] Provision and evaluate the separate Cowork workspace agent.
- [ ] Remediate all outstanding dependency advisories and re-run the full test suite.
- [ ] Complete Flutter analysis, automated tests and release-build verification.
- [ ] Complete accessibility, visual regression and end-to-end testing.
- [ ] Establish approved production infrastructure, monitoring, backups and deployment controls.

## 📚 Project documentation

| Document | What it contains |
| :--- | :--- |
| [Sarvam integration map](docs/SARVAM_INTEGRATIONS.md) | Product-by-product status, routes and validation |
| [Hackathon scorecard](docs/SARVAM_HACKATHON_SCORECARD.md) | Demo story, internal rubric and evidence metrics |
| [Voice Agents blueprint](docs/SARVAM_VOICE_AGENT_BLUEPRINT.md) | Planned agent and secure connection design |
| [Cowork blueprint](docs/SARVAM_COWORK_AGENT.md) | Finance Ops Copilot workspace plan |
| [Production readiness](docs/PRODUCTION_READINESS.md) | Security controls, release blockers and operator checklist |
| [Mobile app guide](mobile/README.md) | Flutter setup and app architecture |

---

<div align="center">

### DARK

**Your money. Your decisions. More clarity.**

<sub>Built with care for people who deserve to understand every rupee.</sub>

</div>
