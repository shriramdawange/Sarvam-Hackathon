import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../supabase/supabase_bootstrap.dart';

/// The signed-in user's id, or null. Every user-scoped provider depends on this, so switching
/// accounts drops cached data from the previous user.
final userIdProvider = Provider<String?>((ref) {
  final auth = ref.watch(authStateProvider).valueOrNull;
  return auth?.session?.user.id ?? supabase.auth.currentUser?.id;
});

final authStateProvider = StreamProvider<AuthState>((ref) {
  return supabase.auth.onAuthStateChange;
});

/// Tables that the web app and the mobile app both write. They are published to Supabase Realtime
/// (see supabase/migrations/20261225090200_realtime_sync.sql). Realtime applies RLS, so this client only
/// receives events for rows it may read.
const syncedTables = <String>[
  'transactions',
  'financial_accounts',
  'loans',
  'loan_repayments',
  'emi_schedules',
  'recurring_payments',
  'budgets',
  'savings_goals',
  'goal_contributions',
];

/// Emits a counter each time a synced row changes, from either platform. Screens that compute
/// figures on the server watch this and refetch, so the mobile numbers match the web.
final syncTickProvider = StreamProvider<int>((ref) {
  final uid = ref.watch(userIdProvider);
  if (uid == null) return const Stream<int>.empty();

  final controller = StreamController<int>();
  var tick = 0;
  final client = supabase;
  final channel = client.channel('sync-$uid');

  for (final table in syncedTables) {
    channel.onPostgresChanges(
      event: PostgresChangeEvent.all,
      schema: 'public',
      table: table,
      filter: PostgresChangeFilter(
        type: PostgresChangeFilterType.eq,
        column: 'user_id',
        value: uid,
      ),
      callback: (_) {
        if (!controller.isClosed) controller.add(++tick);
      },
    );
  }
  channel.subscribe();

  ref.onDispose(() {
    client.removeChannel(channel);
    controller.close();
  });

  return controller.stream;
});
