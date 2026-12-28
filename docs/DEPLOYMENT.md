# DARK — Deployment and configuration

This guide lists every variable, where it is set, and the steps for Supabase, Google sign-in,
Sarvam AI, and Vercel. **No secret belongs in the repository, in a commit, in an issue, or in chat.**
Set secrets only in the hosting provider's secret store, or in `.env.local` on your own machine
(git-ignored).

## 1. Environment variables

| Variable | Where | Secret? | Used by |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Browser and server | No | Supabase clients. Build-time value. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Browser and server | No (public by design) | Supabase clients. Build-time value. |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server only** | **Yes** | Account deletion only (`/api/account/delete`). Bypasses RLS. Never prefix with `NEXT_PUBLIC_`. |
| `NEXT_PUBLIC_APP_URL` | Browser and server | No | Redirect URLs for sign-up, reset, and Google sign-in. Must equal the deployed origin. |
| `NEXT_PUBLIC_APP_NAME` | Browser and server | No | Display name (default `DARK`). |
| `NEXT_PUBLIC_AUTH_REDIRECT_URL` | Browser and server | No | Legacy redirect value. Kept for compatibility. |
| `SARVAM_API_KEY` | **Server only** | **Yes** | All Sarvam calls. Empty means offline mode, which is labelled as not AI. |
| `SARVAM_BASE_URL` | Server | No | Default `https://api.sarvam.ai`. |
| `SARVAM_CHAT_MODEL`, `SARVAM_STT_MODEL`, `SARVAM_TTS_MODEL`, `SARVAM_TRANSLATE_MODEL`, `SARVAM_VISION_MODEL` | Server | No | Model identifiers. Confirm each against the current Sarvam documentation. |
| `SARVAM_TIMEOUT_MS` | Server | No | Request timeout. |
| `AI_RATE_LIMIT_PER_HOUR` | Server | No | Assistant and agent-write limit per user per hour (default 60). |
| `IMPORT_RATE_LIMIT_PER_HOUR` | Server | No | Document and import-write limit per user per hour (default 20). |
| `IMPORT_PREVIEW_RATE_LIMIT_PER_HOUR` | Server | No | Import-preview limit (default 100). |
| `SPEECH_RATE_LIMIT_PER_HOUR` | Server | No | Speech-to-text and text-to-speech limit (default 120). |
| `MAX_IMPORT_FILE_MB` | Browser and server | No | Upload size limit (default 10). |

Account deletion is fixed at 5 attempts per user per hour and is not configurable.

Rate limits are enforced in Postgres (`public.consume_rate_limit`), so they hold across serverless
instances. They fail closed: if the limiter cannot be reached, the request is refused.

## 2. Supabase (your own project)

The agent did not create a Supabase project. Create one in your account.

1. **Create the project** in the Supabase dashboard. Choose a region close to your users.
2. **Copy the API values** from *Project Settings → API*:
   - Project URL → `NEXT_PUBLIC_SUPABASE_URL`
   - Publishable key → `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - Service role key → `SUPABASE_SERVICE_ROLE_KEY` (server secret; never paste it into chat or a file in the repo)
3. **Apply the migrations in this order** (SQL editor, or `supabase db push` after `supabase link`):
   1. `supabase/migrations/20261225090000_paisasense_schema.sql` (16 tables, RLS policies). The file name
      keeps its original name on purpose, because renaming an applied migration can confuse the CLI.
   2. `supabase/migrations/20261225090100_seed_system_categories.sql` (33 system categories)
   3. `supabase/migrations/20261225090200_realtime_sync.sql` (Realtime publication)
   4. `supabase/migrations/20261228090000_rate_limits.sql` (rate-limit counters and `consume_rate_limit`)
4. **Authentication → URL configuration**
   - Site URL: your production origin, for example `https://dark.example.com`.
   - Redirect URLs (allow-list): `https://<your-origin>/auth/callback`, `https://<your-origin>/reset-password-confirm`,
     and for local work `http://localhost:3000/auth/callback` and `http://localhost:3000/reset-password-confirm`.
5. **Authentication → Providers → Email**: enable. Decide whether confirmation is required. The live
   E2E suite assumes it is, and registration only shows a "check your inbox" message.
6. **Verify the RLS model** after applying the migrations. Each user table must have
   `relrowsecurity = true`, and the `anon` role must have no table privileges. The local check
   `supabase/tests/rate_limit_sql_check.py` covers the rate-limit function only. The full RLS and
   cross-user suite has not been run against a live project yet.

## 3. Google sign-in

The button "Continue with Google" calls Supabase's Google provider. It works only after the steps below.

1. **Google Cloud Console → APIs & Services → Credentials → Create OAuth client ID** (type: Web application).
   - Authorized JavaScript origins: your app origin, for example `https://dark.example.com`.
   - Authorized redirect URI: `https://<project-ref>.supabase.co/auth/v1/callback`
     (copy the exact value from *Supabase → Authentication → Providers → Google*).
2. **Supabase → Authentication → Providers → Google**: enable it, then paste the Client ID and
   Client Secret from Google. Enter them only in the Supabase dashboard.
3. Confirm that the app's `NEXT_PUBLIC_APP_URL` matches the origin in step 1.
4. Test it with a Google account you control. The live E2E test for this path is not yet written.

Until these steps are done, a Google sign-in attempt returns to the login page with a notice.

## 4. Sarvam AI

1. Create an account and an API key in the Sarvam dashboard. Put the key only in `SARVAM_API_KEY`.
2. Confirm the model names and request fields against the current documentation. The app uses the REST
   API directly and sets the models from the variables above.
3. Verify each capability with a real call before you claim it works. The app has no smoke-test script
   yet. Until a call succeeds and is recorded, treat the feature as **unverified**.
4. Without `SARVAM_API_KEY`, the assistant answers with the offline engine. Its messages are labelled
   "Offline engine (not AI)". They are never presented as Sarvam output.

## 5. Vercel

1. **Import** the GitHub repository. Framework preset: Next.js. Root directory: the repository root.
   Node.js version: 22.x.
2. **Environment variables**: add every variable in section 1 for *Production* and *Preview*.
   Mark `SUPABASE_SERVICE_ROLE_KEY` and `SARVAM_API_KEY` as **Sensitive**.
   `NEXT_PUBLIC_*` values are compiled into the build. Changing them requires a redeploy.
3. **Build command**: `npm run build`. Output: default.
4. **Domain**: add your domain, then set `NEXT_PUBLIC_APP_URL` to that origin and add the matching
   redirect URLs in Supabase (section 2, step 4).
5. **Security headers**: set in `next.config.mjs`. The Content-Security-Policy is set per request in
   `src/middleware.ts`. After deployment, check the headers with
   `curl -sI https://<your-origin>/login` and confirm `content-security-policy`,
   `strict-dynamic`, `x-frame-options`, and `strict-transport-security` are present.
6. **Live tests (optional, recommended before a demo)**: run `npm run e2e:live` from a machine that holds the
   E2E credentials in its environment. Use a dedicated synthetic test account. Never run destructive tests
   against a real user's account.

## 6. Demo data

The public demo must use **synthetic data only**. Create the demo accounts yourself with made-up names and
amounts. A seeding script is **not yet written**, so demo data is currently unavailable.

## 7. What is verified and what is not

See the feature status table in the README and the final execution report
(`docs/ARENA_FINAL_EXECUTION_REPORT.md`). Nothing in this guide is verified against a live project unless the
report says so.
