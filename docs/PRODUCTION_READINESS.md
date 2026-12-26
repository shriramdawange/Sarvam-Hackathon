# DARK production-readiness implementation notes

This document describes code committed on `codex/dark-code-readiness`. It is an implementation guide, not evidence of a live production deployment.

## Code added

- Server-only Supabase admin client for metering and audit procedures. It reads `SUPABASE_SERVICE_ROLE_KEY` only on the server. Never add that variable to a `NEXT_PUBLIC_*` key, mobile build, source file or public repository secret.
- Versioned platform-readiness migration:
  `supabase/migrations/20261225100000_platform_readiness.sql`.
- Per-user, per-action hourly request reservations for assistant, document extraction, speech, and import workflows. Reservations are serialized in PostgreSQL, with hard upper bounds of 60 AI requests/hour and 20 import requests/hour.
- Sarvam chat token capture when the provider includes usage data in its response. Input/output token counts, model, provider, outcome and latency are recorded. Local fallback and non-chat operations record request/latency/metadata, but do not claim unavailable provider token counts.
- Platform audit events for authentication activity, assistant activity, import operations, conversation deletion and approved budget/goal actions.
- A server-guarded `/admin` workspace for users whose verified Supabase Auth `app_metadata.role` is `super_admin`. It displays minimal profile information, recent usage and audit data. It does not expose customer financial records.
- Local-path validation for post-auth redirects, password checks, server-side mobile Bearer authentication for STT/TTS and document upload signature checks.

## Additional security controls

- Content Studio status tokens are signed with a dedicated `DARK_SIGNING_SECRET`, separate from the Sarvam provider API key. The secret must contain at least 32 characters. Configure it in the private server environment; do not reuse the Sarvam API key.
- Dubbing status tokens are size-bounded, user-bound, job-ID validated and expire within two hours.
- Dubbing uploads check declared media type against basic container signatures and reject oversized requests before parsing multipart content when Content-Length is available.
- Dubbing status polling is separately metered and rate-limited to a maximum of 240 requests per user per hour; the UI polls every 15 seconds.
- GitHub Dependabot is configured for weekly npm and Actions updates. A scheduled CodeQL workflow scans TypeScript/JavaScript on pushes, pull requests and weekly schedule.

## Sarvam product integration work

The current code branch adds application-level routes and UI for:
- Sarvam 105B as the main assistant model, with deterministic finance tools.
- Token Factory GLM-5.3 as a second-opinion route and EmbeddingGemma 2 for semantic ranking of user-supplied text. The embedding API follows the required query and document prefixes and records provider input tokens when returned.
- Sarvam Prism to triage ambiguity and missing information; it is not used for fraud, credit or investment decisions.
- Dictate to prepare a cleaned voice-note draft; it does not create a transaction.
- Mayura text translation through the Content Studio workspace.
- Document AI through the asynchronous parse, status and results job lifecycle.
- Content Studio dubbing through create/upload/start/status/export calls. Voice cloning requires explicit user permission confirmation.
- Existing Saaras and Bulbul features remain available through their transcription and text-to-speech routes.

The Voice Agents SDK is not yet wired into the app: it needs a committed agent version in the Sarvam workspace and a secure WebSocket-capable backend proxy. Cowork is a separate Sarvam workspace product; a DARK Finance Ops Copilot configuration brief is available in `docs/SARVAM_COWORK_AGENT.md`. These are deliberately not described as live application integrations.

See `docs/SARVAM_INTEGRATIONS.md`, `docs/SARVAM_VOICE_AGENT_BLUEPRINT.md` and `docs/SARVAM_COWORK_AGENT.md` for implementation scope and setup steps.

## Required private environment

Configure these values only in the intended server runtime when the company chooses its hosting accounts:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
SUPABASE_SERVICE_ROLE_KEY=
SARVAM_API_KEY=
NEXT_PUBLIC_APP_URL=
NEXT_PUBLIC_APP_NAME=DARK
AI_RATE_LIMIT_PER_HOUR=60
IMPORT_RATE_LIMIT_PER_HOUR=20
MAX_IMPORT_FILE_MB=10
DUBBING_STATUS_RATE_LIMIT_PER_HOUR=240
DARK_SIGNING_SECRET= # unique random secret, at least 32 characters
```

`SUPABASE_SERVICE_ROLE_KEY` is privileged. It must never be exposed to the browser or Flutter app. The existing Supabase publishable key remains the only Supabase key embedded in client applications.

## Database rollout — future operator action

The migration above is committed as code only. It has **not** been applied to any Supabase project.

Before enabling the metered AI, speech, document, or import routes in a new environment:

1. Review the migration against the target PostgreSQL/Supabase version.
2. Apply it through the approved database migration workflow.
3. Run database advisors and verify RLS, grants, function signatures and service-role-only execution.
4. Confirm `ai_usage_events` reservations and finalization work for a test account, and that authenticated clients cannot directly insert/update/delete usage or audit rows.
5. Confirm quota responses return HTTP 429 and a `Retry-After` value after the configured per-action cap.

Until the migration and server-only service key are both configured, metered routes intentionally fail closed with a configuration/usage-controls error rather than silently bypassing limits.

## Enabling a super-admin — future trusted operator action

The app has no self-service super-admin promotion feature. The role must be provisioned through a trusted Supabase Auth administrative process that sets:

```json
{ "role": "super_admin" }
```

in the user's **app_metadata**. Do not set authorization roles in user-editable `user_metadata`. Existing access tokens may need to be refreshed or the user may need to sign in again before the new claim appears. Keep the number of super-admin accounts small and protect the administrative account with strong authentication.

## CI verification and unresolved release blockers

The pre-integration baseline CI passed on an earlier branch commit using Node 22 and placeholder environment values (38 tests across 4 files; typecheck, lint and build passed). That baseline predates the Sarvam integration changes in this PR and **does not validate the latest code**.

The last completed full DARK Web CI run passed dependency installation, the audit-report step, typecheck, lint, unit tests and production build. The latest commits add more token/media security tests and CodeQL/Dependabot configuration; the newly triggered CI and CodeQL runs must complete on the current head before this expanded change is fully verified. Do not treat queued or in-progress runs as a pass.

The same CI run reported **12 npm audit advisories: 4 moderate, 5 high and 3 critical**. Affected dependency families include Vitest/Vite, jsdom/parse5, Next/PostCSS, Zod and SheetJS `xlsx`. npm reported no automatic fix for the current `xlsx` package. Several proposed fixes are major-version upgrades, so they require a dedicated compatibility and regression pass; the audit has not been waived. Treat dependency remediation as a production release blocker.

The new media-signature and signed-token tests extend the earlier 38-test baseline; the exact expanded test count is reported only after the latest CI run completes.

The following are not claimed as complete by this code-only change:
- Run database migration checks and RLS/role negative tests in an isolated test project.
- Verify Sarvam's usage response shape against the selected production model. If the provider omits token usage, the stored token fields remain zero; do not infer tokens from character counts.
- Remediate the 12 npm audit advisories, including the critical/high findings, and repeat the full CI suite. Do not ship a production build while unresolved critical/high advisories remain.
- Review rate limiting across additional endpoints and add edge/WAF protection against distributed abuse. This quota is per authenticated user and does not replace infrastructure-level abuse protection.
- Complete UI visual regression and accessibility checks.
- Run `flutter analyze`, `flutter test` and Android release build on a machine with the Flutter SDK.
- Configure private infrastructure, backups, monitoring, alerts, domain, CI/CD and deployment protections in the separately chosen company accounts.

No Supabase project was changed, no Vercel project was created or changed, and no production deployment was made as part of this branch.
