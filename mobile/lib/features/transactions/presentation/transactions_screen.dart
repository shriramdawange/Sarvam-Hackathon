import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/format/money.dart';
import '../../../core/realtime/sync_provider.dart';
import '../../../core/widgets/app_states.dart';
import '../data/transaction_item.dart';
import '../data/transactions_repository.dart';
import 'add_transaction_sheet.dart';

final _transactionsRepositoryProvider =
    Provider<TransactionsRepository>((ref) => const TransactionsRepository());

class TransactionsScreen extends ConsumerWidget {
  const TransactionsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final transactions = ref.watch(transactionsProvider);
    final userId = ref.watch(userIdProvider);

    return Scaffold(
      appBar: AppBar(title: const Text('Transactions')),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: userId == null ? null : () => _openAddSheet(context, ref, userId),
        icon: const Icon(Icons.add),
        label: const Text('Add'),
      ),
      body: transactions.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (error, _) => ErrorState(
          message: 'Could not load transactions. Check your connection.',
          onRetry: () => ref.invalidate(transactionsProvider),
        ),
        data: (items) {
          if (items.isEmpty) {
            return const EmptyState(
              icon: Icons.receipt_long_outlined,
              title: 'No transactions yet',
              body: 'Tap Add to record your first income or expense. Entries made on the web appear here too.',
            );
          }
          return ListView.separated(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 96),
            itemCount: items.length,
            separatorBuilder: (context, index) => const SizedBox(height: 8),
            itemBuilder: (context, index) => _TransactionTile(
              item: items[index],
              onDelete: items[index].isLoanLinked
                  ? null
                  : () => _confirmDelete(context, ref, items[index]),
            ),
          );
        },
      ),
    );
  }

  Future<void> _openAddSheet(BuildContext context, WidgetRef ref, String userId) async {
    final input = await showModalBottomSheet<NewTransaction>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (_) => const AddTransactionSheet(),
    );
    if (input == null) return;
    try {
      await ref.read(_transactionsRepositoryProvider).add(userId, input);
      ref.invalidate(transactionsProvider);
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Transaction saved')));
      }
    } catch (_) {
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Could not save. Please try again.')),
        );
      }
    }
  }

  Future<void> _confirmDelete(BuildContext context, WidgetRef ref, TransactionItem item) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Delete transaction?'),
        content: Text('${item.title} · ${formatInr(item.amount, precise: true)} on ${item.dateLabel}'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Delete')),
        ],
      ),
    );
    if (ok != true) return;
    try {
      await ref.read(_transactionsRepositoryProvider).delete(item.id);
    } catch (_) {
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Could not delete.')));
      }
    }
  }
}

class _TransactionTile extends StatelessWidget {
  const _TransactionTile({required this.item, this.onDelete});

  final TransactionItem item;
  final VoidCallback? onDelete;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final (sign, color, icon) = switch (item.kind) {
      TransactionKind.income => ('+', Colors.green.shade700, Icons.arrow_downward),
      TransactionKind.expense => ('−', Colors.red.shade700, Icons.arrow_upward),
      TransactionKind.transfer => ('', theme.colorScheme.onSurfaceVariant, Icons.swap_horiz),
    };

    final notes = <String>[
      if (item.isLoanLinked) 'Loan',
      if (!item.countsAsSpending && item.kind == TransactionKind.expense && !item.isLoanLinked) 'Not spending',
      if (item.paymentMethod != null) item.paymentMethod!.replaceAll('_', ' '),
    ];

    return Card(
      child: ListTile(
        leading: CircleAvatar(
          backgroundColor: color.withValues(alpha: 0.12),
          child: Icon(icon, color: color, size: 20),
        ),
        title: Text(item.title, maxLines: 1, overflow: TextOverflow.ellipsis),
        subtitle: Text('${item.dateLabel}${notes.isEmpty ? '' : ' · ${notes.join(' · ')}'}'),
        trailing: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              '$sign${formatInr(item.amount, precise: true)}',
              style: theme.textTheme.titleSmall?.copyWith(color: color, fontWeight: FontWeight.w600),
            ),
            if (onDelete != null)
              IconButton(
                tooltip: 'Delete',
                icon: const Icon(Icons.delete_outline),
                onPressed: onDelete,
              ),
          ],
        ),
      ),
    );
  }
}
