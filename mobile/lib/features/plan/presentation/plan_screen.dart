import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';

import '../../../core/format/money.dart';
import '../../../core/network/api_client.dart';
import '../../../core/widgets/app_states.dart';
import '../../home/data/summary.dart';
import '../data/plan_items.dart';

/// Budgets and goals come from the server finance engine, so they match the web app exactly.
/// Loans and EMIs are read directly from the user's rows under RLS.
class PlanScreen extends ConsumerWidget {
  const PlanScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final summary = ref.watch(summaryProvider);
    final loans = ref.watch(loansProvider);
    final obligations = ref.watch(obligationsProvider);

    return Scaffold(
      appBar: AppBar(title: const Text('Plan')),
      body: RefreshIndicator(
        onRefresh: () async {
          ref.invalidate(summaryProvider);
        },
        child: ListView(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
          children: [
            _BudgetsSection(summary: summary),
            const SizedBox(height: 12),
            _GoalsSection(summary: summary),
            const SizedBox(height: 12),
            _LoansSection(loans: loans),
            const SizedBox(height: 12),
            _ObligationsSection(obligations: obligations),
            const SizedBox(height: 12),
            Text(
              'Create and edit budgets, goals, loans and EMIs on the web app. Changes sync here automatically.',
              style: Theme.of(context).textTheme.bodySmall,
            ),
          ],
        ),
      ),
    );
  }
}

class _BudgetsSection extends StatelessWidget {
  const _BudgetsSection({required this.summary});

  final AsyncValue<Summary> summary;

  @override
  Widget build(BuildContext context) {
    return SectionCard(
      title: 'Budgets this month',
      child: summary.when(
        loading: () => const Padding(
          padding: EdgeInsets.symmetric(vertical: 16),
          child: Center(child: CircularProgressIndicator()),
        ),
        error: (error, _) => Text(error is AppException ? error.message : 'Could not load budgets.'),
        data: (data) {
          if (data.budgets.isEmpty) {
            return const Text('No budgets yet. Set a monthly limit on the web app.');
          }
          return Column(
            children: [for (final b in data.budgets) _BudgetRow(budget: b)],
          );
        },
      ),
    );
  }
}

class _BudgetRow extends StatelessWidget {
  const _BudgetRow({required this.budget});

  final BudgetUsage budget;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final ratio = (budget.utilization / 100).clamp(0.0, 1.0).toDouble();
    final color = budget.over ? theme.colorScheme.error : theme.colorScheme.primary;
    return Padding(
      padding: const EdgeInsets.only(bottom: 14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(child: Text(budget.category, style: theme.textTheme.titleSmall)),
              Text(
                '${formatInr(budget.spent)} of ${formatInr(budget.limit)}',
                style: theme.textTheme.bodySmall,
              ),
            ],
          ),
          const SizedBox(height: 6),
          LinearProgressIndicator(value: ratio, color: color),
          const SizedBox(height: 4),
          Text(
            budget.over
                ? 'Over by ${formatInr(-budget.remaining)}'
                : '${formatInr(budget.remaining)} left',
            style: theme.textTheme.labelSmall?.copyWith(color: budget.over ? color : null),
          ),
        ],
      ),
    );
  }
}

class _GoalsSection extends StatelessWidget {
  const _GoalsSection({required this.summary});

  final AsyncValue<Summary> summary;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return SectionCard(
      title: 'Savings goals',
      child: summary.when(
        loading: () => const Padding(
          padding: EdgeInsets.symmetric(vertical: 16),
          child: Center(child: CircularProgressIndicator()),
        ),
        error: (error, _) => Text(error is AppException ? error.message : 'Could not load goals.'),
        data: (data) {
          if (data.goals.isEmpty) {
            return const Text('No active goals. Create one on the web app.');
          }
          return Column(
            children: [
              for (final g in data.goals)
                Padding(
                  padding: const EdgeInsets.only(bottom: 14),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Expanded(child: Text(g.name, style: theme.textTheme.titleSmall)),
                          Text(formatPercent(g.progress)),
                        ],
                      ),
                      const SizedBox(height: 6),
                      LinearProgressIndicator(
                        value: (g.progress / 100).clamp(0.0, 1.0).toDouble(),
                                      ),
                      const SizedBox(height: 4),
                      Text(
                        '${formatInr(g.savedAmount)} of ${formatInr(g.targetAmount)} · '
                        '${g.onTrack ? 'on track' : 'needs ${formatInr(g.requiredMonthly)} a month'}',
                        style: theme.textTheme.labelSmall,
                      ),
                    ],
                  ),
                ),
            ],
          );
        },
      ),
    );
  }
}

class _LoansSection extends StatelessWidget {
  const _LoansSection({required this.loans});

  final AsyncValue<List<LoanItem>> loans;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return SectionCard(
      title: 'Loans and lending',
      child: loans.when(
        loading: () => const Padding(
          padding: EdgeInsets.symmetric(vertical: 16),
          child: Center(child: CircularProgressIndicator()),
        ),
        error: (error, stack) => const Text('Could not load loans.'),
        data: (items) {
          final active = items.where((l) => l.status == 'active').toList();
          if (active.isEmpty) return const Text('No active loans.');
          return Column(
            children: [
              for (final l in active)
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  dense: true,
                  leading: Icon(
                    l.isBorrowed ? Icons.call_received : Icons.call_made,
                    color: l.isBorrowed ? theme.colorScheme.error : theme.colorScheme.primary,
                  ),
                  title: Text(l.name),
                  subtitle: Text(
                    '${l.isBorrowed ? 'You owe' : 'Owed to you'}'
                    '${l.dueDate == null ? '' : ' · due ${DateFormat('d MMM yyyy').format(l.dueDate!)}'}',
                  ),
                  trailing: Text(formatInr(l.outstanding), style: theme.textTheme.titleSmall),
                ),
            ],
          );
        },
      ),
    );
  }
}

class _ObligationsSection extends StatelessWidget {
  const _ObligationsSection({required this.obligations});

  final AsyncValue<List<ObligationItem>> obligations;

  @override
  Widget build(BuildContext context) {
    return SectionCard(
      title: 'EMIs and bills',
      child: obligations.when(
        loading: () => const Padding(
          padding: EdgeInsets.symmetric(vertical: 16),
          child: Center(child: CircularProgressIndicator()),
        ),
        error: (error, stack) => const Text('Could not load EMIs and bills.'),
        data: (items) {
          final active = items.where((o) => o.status == 'active').toList()
            ..sort((a, b) => (a.nextDue ?? DateTime(2100)).compareTo(b.nextDue ?? DateTime(2100)));
          if (active.isEmpty) return const Text('No active EMIs or recurring bills.');
          return Column(
            children: [
              for (final o in active)
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  dense: true,
                  leading: Icon(o.isEmi ? Icons.account_balance_outlined : Icons.autorenew),
                  title: Text(o.name),
                  subtitle: Text(
                    '${o.frequency}'
                    '${o.nextDue == null ? '' : ' · next ${DateFormat('d MMM').format(o.nextDue!)}'}'
                    '${o.autopay ? ' · autopay' : ''}',
                  ),
                  trailing: Text(formatInr(o.amount)),
                ),
            ],
          );
        },
      ),
    );
  }
}
