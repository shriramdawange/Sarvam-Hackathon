/// Build-time configuration, passed with `--dart-define` or `--dart-define-from-file`.
///
/// Only public values belong here. The Supabase publishable key is safe in a client app because
/// Row Level Security decides what each signed-in user can read and write. Do NOT add a service-role
/// key, a Sarvam API key, or any other server secret to this file.
class Env {
  Env._();

  static const String supabaseUrl = String.fromEnvironment('SUPABASE_URL');
  static const String supabasePublishableKey = String.fromEnvironment('SUPABASE_PUBLISHABLE_KEY');

  /// Origin of the Next.js web app that hosts `/api/summary` and `/api/assistant`,
  /// for example `https://paisasense.example.com` or `http://10.0.2.2:3000` on the Android emulator.
  static const String apiBaseUrl = String.fromEnvironment('API_BASE_URL');

  static bool get isConfigured =>
      supabaseUrl.isNotEmpty && supabasePublishableKey.isNotEmpty && apiBaseUrl.isNotEmpty;

  static List<String> missingKeys() {
    final missing = <String>[];
    if (supabaseUrl.isEmpty) missing.add('SUPABASE_URL');
    if (supabasePublishableKey.isEmpty) missing.add('SUPABASE_PUBLISHABLE_KEY');
    if (apiBaseUrl.isEmpty) missing.add('API_BASE_URL');
    return missing;
  }
}
