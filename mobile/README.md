# PaisaSense AI — Mobile companion (Flutter)

The mobile app is a companion to the PaisaSense web app. It uses the same Supabase project, the same
accounts, the same tables and the same finance engine. Sign-in works both ways: an account created on
the web signs in here, and the reverse. Changes made on one platform appear on the other through Supabase
Realtime.

Stack: Flutter (Material 3), Riverpod, go_router, `supabase_flutter`, dio, fl_chart, intl.

## Architecture

```
Flutter app ──(Supabase Auth, RLS-scoped queries, Realtime)──► Supabase project  ◄── Web app (Next.js)
     │                                                              ▲
     └──(Bearer access token)──► /api/summary, /api/assistant ──────┘
                                  (Next.js, verifies token, runs finance engine and Sarvam calls)
```

- **No secrets in the app.** The only values compiled in are the public Supabase URL, the publishable key
  and the web API origin. There is no service-role key and no Sarvam key. Sarvam is called only from the
  Next.js server.
- **Security is enforced in the database.** Every table has Row Level Security scoped to `auth.uid()`.
  The app's queries run under the user's session, so a bug in the client cannot read another user's rows.
- **One calculation engine.** Dashboard and budget figures come from `GET /api/summary`, which uses
  `src/lib/finance.ts` on the server. The app does not re-implement the financial rules.
- **Realtime sync.** `lib/core/realtime/sync_provider.dart` subscribes to the synced tables, filtered to the
  current user. When a row changes on either platform, the dependent providers refetch or re-stream.

## Folder layout (feature-first)

```
lib/
  main.dart                       bootstrap; configuration check; ProviderScope
  app/                            MaterialApp.router, go_router (auth redirect, 5-tab shell), theme
  core/
    config/env.dart               --dart-define values (public only)
    supabase/                     Supabase initialisation and client accessor
    network/api_client.dart       dio client that attaches the access token; error mapping
    realtime/sync_provider.dart   user id provider and cross-platform change stream
    format/money.dart             INR formatting
    widgets/app_states.dart       error, empty and section components
  features/
    auth/                         sign in, sign up, sign out (Supabase Auth)
    home/                         command centre: summary, charts, insights (from /api/summary)
    transactions/                 live ledger, add and delete manual entries (RLS)
    plan/                         budgets and goals (from /api/summary); loans, EMIs, bills (RLS)
    assistant/                    AI companion chat (POST /api/assistant)
    profile/                      profile, sign out, pointer to web-only settings
    shell/                        bottom navigation: Home, Transactions, Plan, AI Assistant, Profile
test/
  summary_parse_test.dart         parses the /api/summary contract
```

## Set-up

Requirements: Flutter 3.27 or newer (Dart 3.5 or newer), the Android SDK for Android builds, and a
running PaisaSense web app that uses the same Supabase project.

1. **Generate the platform folders.** This repository holds the Dart source. The Android runner is created
   by the Flutter tool:

   ```bash
   cd mobile
   flutter create --platforms=android --project-name paisasense_mobile --org ai.paisasense .
   ```

   `flutter create` leaves existing files alone. If it adds `test/widget_test.dart`, delete it, because it
   targets a template app and does not match this project.

2. **Allow internet access in release builds.** Flutter's template only adds `INTERNET` to the debug and
   profile manifests. Add it to `android/app/src/main/AndroidManifest.xml`:

   ```xml
   <uses-permission android:name="android.permission.INTERNET" />
   ```

3. **Provide configuration.** Copy `env.example.json` to `env.local.json` (git-ignored) and fill it in:

   ```json
   {
     "SUPABASE_URL": "https://<project-ref>.supabase.co",
     "SUPABASE_PUBLISHABLE_KEY": "<publishable key>",
     "API_BASE_URL": "https://<web app origin>"
   }
   ```

   On the Android emulator, the host machine is `10.0.2.2`, so a local web app is
   `API_BASE_URL=http://10.0.2.2:3000`. Cleartext HTTP is for local development only. Production must use HTTPS.

4. **Fetch packages and run:**

   ```bash
   flutter pub get
   flutter run --dart-define-from-file=env.local.json
   ```

5. **Build an APK:**

   ```bash
   flutter build apk --release --dart-define-from-file=env.local.json
   ```

6. **Test and analyse:**

   ```bash
   flutter analyze
   flutter test
   ```

## Database and sync prerequisites

Apply the Supabase migrations from the repository root (`supabase/migrations`), in order. The
`20261225090200_realtime_sync.sql` migration adds the user tables to the `supabase_realtime` publication.
Without it, the app still works but does not update live. Each screen then shows data as of its last load.

## Verification status

This repository was prepared in a sandbox without the Flutter SDK, and its download host was unreachable.
The following has been checked, and the following has not:

- **Checked:** every `.dart` file parses without syntax errors (tree-sitter Dart grammar). The
  `/api/summary` JSON contract is mirrored in `Summary.fromJson` and covered by `test/summary_parse_test.dart`.
- **Not yet checked:** type checking (`flutter analyze`), unit tests (`flutter test`), and the Android build
  (`flutter build apk`). Run these on a machine with Flutter installed before relying on the app.

## Security notes

- Do not add service-role keys, Sarvam keys or other server secrets to `--dart-define` values, `pubspec.yaml`
  or any Dart file. Anything compiled into an app can be extracted.
- The app never asks for banking credentials, OTPs or UPI PINs, and it does not read SMS or email.
- Sign-out clears the Supabase session. All user-scoped providers depend on `userIdProvider`, so data from one
  account is dropped when the account changes.
