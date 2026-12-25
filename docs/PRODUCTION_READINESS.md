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

## Verification still required

The following are not claimed as complete by this code-only change:

- Install dependencies and run `npm run typecheck`, `npm run lint`, `npm test` and `npm run build`.
- Run database migration checks and RLS/role negative tests in an isolated test project.
- Verify Sarvam's usage response shape against the selected production model. If the provider omits token usage, the stored token fields remain zero; do not infer tokens from character counts.
- Review rate limiting across additional endpoints and add edge/WAF protection against distributed abuse. This quota is per authenticated user and does not replace infrastructure-level abuse protection.
- Complete UI visual regression and accessibility checks.
- Run `flutter analyze`, `flutter test` and Android release build on a machine with the Flutter SDK.
- Configure private infrastructure, backups, monitoring, alerts, domain, CI/CD and deployment protections in the separately chosen company accounts.

No Supabase project was changed, no Vercel project was created or changed, and no production deployment was made as part of this branch.
