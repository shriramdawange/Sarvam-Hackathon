import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';

import '../../../core/realtime/sync_provider.dart';
import '../../../core/supabase/supabase_bootstrap.dart';

enum TransactionKind { income, expense, transfer }

@immutable
class TransactionItem {
  const TransactionItem({
    required this.id,
    required this.kind,
    required this.amount,
    required this.date,
    required this.merchant,
    required this.description,
    required this.paymentMethod,
    required this.countsAsSpending,
    required this.isLoanLinked,
  });

  final String id;
  final TransactionKind kind;
  final double amount;
  final DateTime date;
  final String? merchant;
  final String? description;
  final String? paymentMethod;

  /// Loan movements and savings transfers are shown, but are never counted as income or spending.
  final bool countsAsSpending;
  final bool isLoanLinked;

  String get title {
    final text = (merchant?.trim().isNotEmpty ?? false)
        ? merchant!.trim()
        : (description?.trim().isNotEmpty ?? false)
            ? description!.trim()
            : 'Transaction';
    return text;
  }

  factory TransactionItem.fromMap(Map<String, dynamic> row) {
    final type = switch (row['type']) {
      'income' => TransactionKind.income,
      'transfer' => TransactionKind.transfer,
      _ => TransactionKind.expense,
    };
    final excluded = row['excluded_from_spending'] == true;
    return TransactionItem(
      id: row['id'] as String,
      kind: type,
      amount: (row['amount'] as num).toDouble(),
      date: DateTime.parse(row['transaction_date'] as String),
      merchant: row['merchant'] as String?,
      description: row['description'] as String?,
      paymentMethod: row['payment_method'] as String?,
      // Mirrors isConsumptionExpense in src/lib/finance.ts.
      countsAsSpending: type == TransactionKind.expense &&
          !excluded &&
          row['is_refund'] != true &&
          row['status'] != 'pending',
      isLoanLinked: row['loan_id'] != null,
    );
  }

  String get dateLabel => DateFormat('d MMM yyyy').format(date);
}

/// The signed-in user's recent transactions. Supabase Realtime pushes changes made on either platform.
/// RLS limits the rows to the current user.
final transactionsProvider = StreamProvider.autoDispose<List<TransactionItem>>((ref) {
  final uid = ref.watch(userIdProvider);
  if (uid == null) return const Stream<List<TransactionItem>>.empty();
  return supabase
      .from('transactions')
      .stream(primaryKey: ['id'])
      .eq('user_id', uid)
      .order('transaction_date', ascending: false)
      .limit(300)
      .map((rows) => rows.map(TransactionItem.fromMap).toList());
});
