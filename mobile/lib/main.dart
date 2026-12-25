import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'app/app.dart';
import 'core/config/env.dart';
import 'core/supabase/supabase_bootstrap.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();

  // Only the public Supabase URL and publishable key are read here. There is no service-role key
  // and no Sarvam key in this app. AI calls go through the Next.js API with the user's own token.
  if (!Env.isConfigured) {
    runApp(const _MissingConfigApp());
    return;
  }

  await initSupabase();
  runApp(const ProviderScope(child: PaisaSenseApp()));
}

class _MissingConfigApp extends StatelessWidget {
  const _MissingConfigApp();

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      debugShowCheckedModeBanner: false,
      home: Scaffold(
        body: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                'Configuration missing',
                style: TextStyle(fontSize: 22, fontWeight: FontWeight.w600),
              ),
              const SizedBox(height: 12),
              const Text(
                'Start the app with --dart-define values:\n'
                '  SUPABASE_URL\n'
                '  SUPABASE_PUBLISHABLE_KEY\n'
                '  API_BASE_URL',
              ),
              const SizedBox(height: 12),
              Text('Missing: ${Env.missingKeys().join(', ')}'),
            ],
          ),
        ),
      ),
    );
  }
}
