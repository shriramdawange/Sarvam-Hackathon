# DARK — Public Launch Guide (Separate Google, Supabase & Vercel Accounts)

This is a manual operator runbook for publishing DARK using a new Google account, a new Supabase account and a new Vercel account. The GitHub repository is already public:

https://github.com/shriramdawange/Sarvam-Hackathon

**Important current status:** PR #4 (`codex/dark-code-readiness`) is a draft and is not merged into `main`. Its latest recorded Web CI failed at TypeScript typecheck. Do not deploy that branch as production until the failure is fixed and the full release gate passes. This guide describes the intended launch process; it does not claim that any cloud resource has been created.

## 0. Account and ownership preparation

1. Sign in to the dedicated Google account that will own the OAuth application and domain-related services.
2. Create/sign in to the dedicated Supabase account and verify its email.
3. Create/sign in to the dedicated Vercel account.
4. Ensure the GitHub account has admin access to `shriramdawange/Sarvam-Hackathon`.
5. Enable two-factor authentication on all accounts.
6. Store recovery codes in an approved password manager. Never place them in GitHub, source code, chat, screenshots or environment files committed to the repository.
7. Decide who owns billing, domain renewal, incident response and account recovery before launch.

Use separate credentials for development and production. Do not reuse an old Supabase service-role key, Sarvam key, signing secret or OAuth client secret.

## 1. Prepare GitHub before cloud setup

1. Open the repository and inspect the open pull requests.
2. Review PR #4 and all changed files.
3. Fix every required check; do not merge while CI is failing.
4. Resolve npm audit findings, prioritising critical/high advisories. The readiness branch previously reported 12 advisories (4 moderate, 5 high, 3 critical), including SheetJS `xlsx`; rerun `npm audit` on the exact release commit.
5. Verify `npm run typecheck`, `npm run lint`, `npm test` and `npm run build`.
6. Run Flutter checks separately: `flutter analyze`, `flutter test`, and a signed/release Android build.
7. Merge the reviewed changes into `main) only after all required checks and human review pass.
8. In repository Settings → Branches, protect `main): require pull requests, required CI checks, block force pushes and restrict deletion.
9. Confirm repository Actions permissions are least-privilege and secrets are not printed in logs.

## 2. Create the production Supabase project

1. Sign in to the new Supabase account.
2. Create a new organisation if needed, then create a project named `dark-production`.
3. Select the production region close to the expected users and record it in the operations notes.
4. Set a unique, strong database password and store it securely.
5. Wait for the project to finish provisioning.
6. Open Project Settings → API (or API Keys, depending on dashboard version) and copy:
   - Project URL.
   - Publishable key for browser/mobile clients.
   - Service-role/secret key for server-only operations.
7. Put these values in the password manager first. Do not commit them.

### 2.1 Apply database migrations

Review every SQL file in `supabase/migrations/` in filename order. The migration `20261225100000_platform_readiness.sql` is code in the readiness branch and was not applied to a live project during prior work.

Recommended rollout:
1. Create a disposable Supabase staging project first.
2. Apply the migrations in order using the Supabase CLI linked to the staging project, or the SQL editor after reviewing each migration.
3. Confirm all migrations complete without errors.
4. Run database security advisors.
5. Verify RLS is enabled for every user-owned table.
6. Test with two separate users: User A must never read, modify or retrieve User B's rows, documents, report snapshots or vectors.
7. Verify usage reservation/finalization RPCs are callable only by the server role.
8. Verify the authenticated client cannot insert/update/delete usage events or audit logs directly.
9. Verify account signup, sign-in, sign-out, password reset and session refresh.
10. Repeat the approved migration process in production only after staging passes.

Never run an unreviewed destructive migration against production. Take and verify a backup before production schema changes.

### 2.2 Configure Google OAuth (optional sign-in provider)

If Google sign-in is enabled:
1. Open Google Cloud Console using the dedicated Google account.
2. Create a project named `DARK Production Auth`.
3. Configure the OAuth consent screen / Google Auth Platform branding and audience. Use the correct organisation and publishing mode for the intended users.
4. Create an OAuth Client ID with application type **Web application**.
5. In Supabase Dashboard → Authentication → Providers → Google, enable Google and copy the callback URL shown by Supabase.
6. In Google Cloud Console, add that exact Supabase callback URL to **Authorised redirect URIs**.
7. Copy the Google Client ID and Client Secret into the Supabase Google provider settings.
8. Save and test sign-in with a non-admin test user.
9. In Supabase Authentication → URL Configuration, set the Site URL to the final Vercel production URL initially; add the exact production and preview callback/redirect URLs required by the app.
10. After connecting a custom domain, update the Site URL and redirect allowlist to the final HTTPS domain.

Do not guess callback URLs. Copy the exact values shown in the current Supabase and Google dashboards. Do not expose the Google client secret to the browser.

## 3. Configure the Sarvam AI account

1. Sign in to the Sarvam account that owns the hackathon API access.
2. Create or select the intended application/API key.
3. Verify the account has access and credits for the specific models used by the code.
4. Keep the API key server-side only.
5. Test each route against the actual account and model versions: chat, embeddings, Prism, Saaras, Bulbul, Dictate, Mayura, Document AI and Content Studio.
6. Record actual provider latency, usage, failures and model names. Do not report guessed token counts.
7. Create and commit the DARK Voice Agent in the Sarvam Voice Agents workspace before attempting the SDK integration. Environment IDs alone do not create an agent.
8. Configure Cowork separately in the Sarvam workspace; it is not a public runtime API integration in this repository.

## 4. Create the Vercel project in the new account

1. Sign in to the dedicated Vercel account.
2. Choose **Add New → Project**.
3. Connect the GitHub account that owns the public repository.
4. Import `shriramdawange/Sarvam-Hackathon`.
5. Select `main) as the production branch.
6. Framework preset should be Next.js. Confirm the repository root is the project root (the directory containing `package.json`).
7. Use Node.js 22 or the repository's declared supported runtime.
8. Add the environment variables below for the correct environments. Start with Preview/Staging; only add Production values after staging passes.
9. Deploy staging and inspect the build logs. Do not ignore typecheck, lint or build failures.
10. After smoke tests, promote the verified commit to Production.

### 4.1 Environment variables

Use the repository's `.env.example` as the source of truth. Configure values in Vercel → Project → Settings → Environment Variables.

| Variable | Scope | Value |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Public config | New Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public config | New Supabase publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | Server only | New Supabase service-role key |
| `SARVAM_API_KEY` | Server only | Sarvam API key |
| `NEXT_PUBLIC_APP_URL` | Public config | Exact deployed app URL |
| `NEXT_PUBLIC_APP_NAME` | Public config | `DARK` |
| `NEXT_PUBLIC_AUTH_REDIRECT_URL` | Public config | Approved HTTPS login/callback destination |
| `DARK_SIGNING_SECRET` | Server only | Unique random secret, at least 32 characters |
| `SARVAM_CHAT_MODEL` | Server config | Model available to the Sarvam account |
| `SARVAM_TOKEN_FACTORY_MODEL` | Server config | `glm5.3` if enabled for the account |
| `SARVAM_STT_MODEL` | Server config | `saaras:v4` if enabled |
| `SARVAM_TTS_MODEL` | Server config | `bulbul:v4-flash` if enabled |
| `SARVAM_TRANSLATE_MODEL` | Server config | `mayura:v1` if enabled |
| `SARVAM_VISION_MODEL` | Server config | Supported Document AI/Vision model |
| `SARVAM_TIMEOUT_MS` | Server config | `30000` initial timeout |
| `AI_RATE_LIMIT_PER_HOUR` | Server config | `60` (server policy cap applies) |
| `IMPORT_RATE_LIMIT_PER_HOUR` | Server config | `20` |
| `DUBBING_STATUS_RATE_LIMIT_PER_HOUR` | Server config | `240` |
| `MAX_IMPORT_FILE_MB` | Server config | `10` |

Optional Voice Agents identifiers:
- `SARVAM_VOICE_ORG_ID`
- `SARVAM_VOICE_WORKSPACE_ID`
- `SARVAM_VOICE_APP_ID`

These are identifiers, not secrets. Set them only after the agent has been created and committed. They do not enable a working browser voice session by themselves.

**Never prefix private keys with `NEXT_PUBLIC_`.** Never add the service-role key, Sarvam key, Google client secret or signing secret to Flutter build-time configuration.

After changing environment variables, trigger a fresh deployment so the build/runtime receives the new values.

## 5. Configure authentication URLs

1. Copy the exact Vercel production URL, such as the generated `.vercel.app` hostname.
2. In Supabase Authentication → URL Configuration, set Site URL to that URL.
3. Add only the exact redirect URLs required by the app (production, local development and explicitly needed preview URLs).
4. Test email/password and Google OAuth flows.
5. Confirm password reset returns to the expected DARK page.
6. Once the custom domain is active, replace the Site URL and allowlist entries with the final HTTPS domain.
7. Do not use broad wildcard redirects unless the security review explicitly approves them.

## 6. Custom domain and HTTPS

1. Add the chosen domain in Vercel Project → Settings → Domains.
2. Follow the exact DNS records Vercel displays at the domain registrar.
3. Wait for DNS verification and HTTPS certificate provisioning.
4. Set `NEXT_PUBLIC_APP_URL` to the final canonical HTTPS origin.
5. Update Supabase Site URL and redirect allowlist.
6. Redeploy and retest authentication and deep links.

Do not copy generic DNS records from an old deployment; use the records shown for the new Vercel project.

## 7. Production smoke-test checklist

Use synthetic records only.

- [ ] Landing page loads on desktop and mobile.
- [ ] Registration, login, logout and password reset work.
- [ ] User A and User B cannot access one another's records.
- [ ] Overview totals match hand-calculated fixtures.
- [ ] Transfers, borrowing, lending and refunds are classified correctly.
- [ ] Transaction create/edit/delete and filters work.
- [ ] CSV/XLSX preview, duplicate detection and explicit import confirmation work.
- [ ] Budgets, goals, loans, EMIs and bills save and refresh correctly.
- [ ] Assistant answers only from authorised records and refuses credential requests.
- [ ] AI-proposed writes remain pending until explicit approval.
- [ ] Saaras microphone permission, transcription and failure states work.
- [ ] Bulbul playback works and can be stopped.
- [ ] Document extraction rejects invalid signatures and oversized uploads.
- [ ] Translation and Prism routes handle provider failures gracefully.
- [ ] Content Studio upload, polling and expiring export links work.
- [ ] Usage limits return controlled errors and are recorded.
- [ ] No secrets appear in browser bundles, logs, mobile assets or public repository.
- [ ] Keyboard navigation, focus, reduced-motion preferences and contrast are checked.
- [ ] Backups and restore procedure are tested.
- [ ] Error monitoring, uptime monitoring and billing alerts are enabled.

## 8. Release, rollback and operations

- Deploy an immutable commit SHA, not an unreviewed moving branch.
- Keep the previous known-good Vercel deployment available for rollback.
- Do not roll back application code across incompatible database migrations without a tested compatibility plan.
- Take a backup before schema changes and verify restore capability.
- Monitor Vercel function errors, Supabase database/auth errors, Sarvam failures, usage, latency and spend.
- Set billing and usage alerts in all provider dashboards.
- Rotate credentials immediately if they appear in logs, commits or screenshots.
- Maintain a documented incident owner and support contact.

## 9. Final launch record

Record these values in the team's private operations document (never in this public guide):

- Git release commit SHA:
- Vercel project name and production URL:
- Supabase project reference and region:
- Google Cloud project and OAuth client display name:
- Sarvam workspace / model availability:
- Migration versions applied:
- Backup timestamp and restore-test result:
- CI run links:
- Security review owner and date:
- Rollback deployment reference:

## 10. Known blockers before launch

- PR #4 is draft and not merged into `main`.
- The latest recorded PR #4 Web CI failed at TypeScript typecheck in `src/components/assistant/assistant-chat.tsx`; fix and rerun the full workflow.
- Previous audit reported 12 npm advisories (4 moderate, 5 high, 3 critical); re-run the audit on the final commit and resolve release-blocking findings.
- Live Sarvam provider validation is still required.
- Persistent document RAG and citations are not implemented by the existing ephemeral semantic-search endpoint.
- Voice Agents requires a committed agent and secure WebSocket-capable backend integration.
- Flutter analysis, tests and release build require validation with the Flutter SDK.
- Production Supabase, Google OAuth and Vercel resources have not been created by this guide.

**Launch only after every blocker is either resolved or explicitly accepted by the responsible technical/security owner.**
