import '../../../core/supabase/supabase_bootstrap.dart';
import 'transaction_item.dart';

class NewTransaction {
  const NewTransaction({
    required this.kind,
    required this.amount,
    required this.date,
    this.merchant,
    this.description,
    this.paymentMethod,
  });

  final TransactionKind kind;
  final double amount;
  final DateTime date;
  final String? merchant;
  final String? description;
  final String? paymentMethod;
}

/// Writes manual transactions directly to Supabase. The table's RLS policies check that user_id
/// is the signed-in user, so the database enforces ownership even if this client is changed.
class TransactionsRepository {
  const TransactionsRepository();

  Future<void> add(String userId, NewTransaction input) async {
    final now = DateTime.now().toUtc();
    await supabase.from('transactions').insert({
      'user_id': userId,
      'type': input.kind.name,
      'amount': double.parse(input.amount.toStringAsFixed(2)),
      'currency': 'INR',
      'transaction_date': _isoDate(input.date),
      'occurred_at': now.toIso8601String(),
      'merchant': _nullIfEmpty(input.merchant),
      'description': _nullIfEmpty(input.description),
      'payment_method': input.paymentMethod,
      'source': 'manual',
      'status': 'posted',
    });
  }

  Future<void> delete(String id) async {
    await supabase.from('transactions').delete().eq('id', id);
  }
}

String _isoDate(DateTime d) =>
    '${d.year.toString().padLeft(4, '0')}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';

String? _nullIfEmpty(String? value) {
  final trimmed = value?.trim();
  return (trimmed == null || trimmed.isEmpty) ? null : trimmed;
}
