import 'package:supabase_flutter/supabase_flutter.dart';

import '../config/env.dart';

/// Initialises the Supabase client. The same project, auth users and tables as the web app.
/// Sessions persist in secure device storage, so a user signed in on the web is signed in here
/// once they use the same account.
Future<void> initSupabase() async {
  await Supabase.initialize(
    url: Env.supabaseUrl,
    anonKey: Env.supabasePublishableKey,
    authOptions: const FlutterAuthClientOptions(
      authFlowType: AuthFlowType.pkce,
    ),
  );
}

SupabaseClient get supabase => Supabase.instance.client;
