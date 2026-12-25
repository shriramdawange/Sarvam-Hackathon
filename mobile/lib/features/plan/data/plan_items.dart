import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/realtime/sync_provider.dart';
import '../../../core/supabase/supabase_bootstrap.dart';

/// Loan row as shown on the Plan screen. Values come straight from the `loans` table.
class LoanItem {
  const LoanItem({
    required this.name,
    required this.isBorrowed,
    required this.principal,
    required this.outstanding,
    required this.status,
    required this.dueDate,
  });

  final String name;
  final bool isBorrowed;
  final double principal;
  final double outstanding;
  final String status;
  final DateTime? dueDate;

  factory LoanItem.fromMap(Map<String, dynamic> row) => LoanItem(
        name: row['counterparty_name'] as String? ?? 'Loan',
        isBorrowed: row['kind'] == 'borrowed',
        principal: (row['principal'] as num? ?? 0).toDouble(),
        outstanding: (row['outstanding'] as num? ?? 0).toDouble(),
        status: row['status'] as String? ?? 'active',
        dueDate: row['due_date'] == null ? null : DateTime.tryParse(row['due_date'] as String),
      );
}

/// EMI or recurring bill. Both tables share these fields.
class ObligationItem {
  const ObligationItem({
    required this.name,
    required this.amount,
    required this.frequency,
    required this.nextDue,
    required this.status,
    required this.autopay,
    required this.isEmi,
  });

  final String name;
  final double amount;
  final String frequency;
  final DateTime? nextDue;
  final String status;
  final bool autopay;
  final bool isEmi;

  factory ObligationItem.fromMap(Map<String, dynamic> row, {required bool isEmi}) => ObligationItem(
        name: row['name'] as String? ?? 'Payment',
        amount: (row['amount'] as num? ?? 0).toDouble(),
        frequency: row['frequency'] as String? ?? 'monthly',
        nextDue: row['next_due_date'] == null ? null : DateTime.tryParse(row['next_due_date'] as String),
        status: row['status'] as String? ?? 'active',
        autopay: row['autopay'] == true,
        isEmi: isEmi,
      );
}

final loansProvider = StreamProvider.autoDispose<List<LoanItem>>((ref) {
  final uid = ref.watch(userIdProvider);
  if (uid == null) return const Stream<List<LoanItem>>.empty();
  return supabase
      .from('loans')
      .stream(primaryKey: ['id'])
      .eq('user_id', uid)
      .order('created_at', ascending: false)
      .map((rows) => rows.map(LoanItem.fromMap).toList());
});

/// EMIs and recurring bills, merged. Emits whenever either table changes.
final obligationsProvider = StreamProvider.autoDispose<List<ObligationItem>>((ref) {
  final uid = ref.watch(userIdProvider);
  if (uid == null) return const Stream<List<ObligationItem>>.empty();

  final controller = StreamController<List<ObligationItem>>();
  var emis = <ObligationItem>[];
  var bills = <ObligationItem>[];

  void emit() {
    if (!controller.isClosed) controller.add([...emis, ...bills]);
  }

  final emiSub = supabase
      .from('emi_schedules')
      .stream(primaryKey: ['id'])
      .eq('user_id', uid)
      .listen(
        (rows) {
          emis = rows.map((r) => ObligationItem.fromMap(r, isEmi: true)).toList();
          emit();
        },
        onError: controller.addError,
      );

  final billSub = supabase
      .from('recurring_payments')
      .stream(primaryKey: ['id'])
      .eq('user_id', uid)
      .listen(
        (rows) {
          bills = rows.map((r) => ObligationItem.fromMap(r, isEmi: false)).toList();
          emit();
        },
        onError: controller.addError,
      );

  ref.onDispose(() {
    emiSub.cancel();
    billSub.cancel();
    controller.close();
  });

  return controller.stream;
});
