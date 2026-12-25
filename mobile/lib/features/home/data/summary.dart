import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_client.dart';
import '../../../core/realtime/sync_provider.dart';

/// Parsed response of `GET /api/summary`. The figures come from the same finance engine as the web
/// dashboard (src/lib/finance.ts), so both apps always show the same numbers.
class Summary {
  const Summary({
    required this.periodLabel,
    required this.totalIncome,
    required this.totalExpenses,
    required this.netCashFlow,
    required this.savingsRate,
    required this.recordedBalance,
    required this.totalOwedToYou,
    required this.totalYouOwe,
    required this.upcomingEmis,
    required this.upcomingBills,
    required this.transactionCount,
    required this.monthlySeries,
    required this.expenseCategories,
    required this.insights,
    required this.budgets,
    required this.goals,
    required this.coverageNote,
  });

  final String periodLabel;
  final double totalIncome;
  final double totalExpenses;
  final double netCashFlow;
  final double savingsRate;
  final double recordedBalance;
  final double totalOwedToYou;
  final double totalYouOwe;
  final double upcomingEmis;
  final double upcomingBills;
  final int transactionCount;
  final List<MonthPoint> monthlySeries;
  final List<CategorySlice> expenseCategories;
  final List<Insight> insights;
  final List<BudgetUsage> budgets;
  final List<GoalProgress> goals;
  final String coverageNote;

  factory Summary.fromJson(Map<String, dynamic> json) {
    final period = _map(json['period']);
    final summary = _map(json['summary']);
    final coverage = _map(summary['coverage']);

    return Summary(
      periodLabel: (period['label'] as String?) ?? 'This month',
      totalIncome: _num(summary['totalIncome']),
      totalExpenses: _num(summary['totalExpenses']),
      netCashFlow: _num(summary['netCashFlow']),
      savingsRate: _num(summary['savingsRate']),
      recordedBalance: _num(summary['recordedBalance']),
      totalOwedToYou: _num(summary['totalOwedToYou']),
      totalYouOwe: _num(summary['totalYouOwe']),
      upcomingEmis: _num(summary['upcomingEmis']),
      upcomingBills: _num(summary['upcomingBills']),
      transactionCount: _num(summary['transactionCount']).round(),
      monthlySeries: _list(summary['monthlySeries'])
          .map((e) => MonthPoint(
                month: (e['month'] as String?) ?? '',
                income: _num(e['income']),
                expenses: _num(e['expenses']),
              ))
          .toList(),
      expenseCategories: _list(json['expenseCategories'])
          .map((e) => CategorySlice(
                name: (e['name'] as String?) ?? 'Other',
                value: _num(e['value']),
                color: parseHexColor(e['color'] as String?),
              ))
          .toList(),
      insights: _list(json['insights'])
          .map((e) => Insight(
                title: (e['title'] as String?) ?? '',
                body: (e['body'] as String?) ?? '',
                tone: (e['tone'] as String?) ?? 'neutral',
              ))
          .toList(),
      budgets: _list(json['budgets'])
          .map((e) => BudgetUsage(
                category: (e['category'] as String?) ?? 'All consumption',
                limit: _num(e['limit']),
                spent: _num(e['spent']),
                remaining: _num(e['remaining']),
                utilization: _num(e['utilization']),
                over: e['over'] == true,
              ))
          .toList(),
      goals: _list(json['goals'])
          .map((e) => GoalProgress(
                name: (e['name'] as String?) ?? 'Goal',
                targetAmount: _num(e['targetAmount']),
                savedAmount: _num(e['savedAmount']),
                progress: _num(e['progress']),
                requiredMonthly: _num(e['requiredMonthly']),
                onTrack: e['onTrack'] == true,
              ))
          .toList(),
      coverageNote: (coverage['note'] as String?) ?? '',
    );
  }
}

class MonthPoint {
  const MonthPoint({required this.month, required this.income, required this.expenses});
  final String month;
  final double income;
  final double expenses;
}

class CategorySlice {
  const CategorySlice({required this.name, required this.value, required this.color});
  final String name;
  final double value;
  final Color color;
}

class Insight {
  const Insight({required this.title, required this.body, required this.tone});
  final String title;
  final String body;
  final String tone;
}

class BudgetUsage {
  const BudgetUsage({
    required this.category,
    required this.limit,
    required this.spent,
    required this.remaining,
    required this.utilization,
    required this.over,
  });
  final String category;
  final double limit;
  final double spent;
  final double remaining;
  final double utilization;
  final bool over;
}

class GoalProgress {
  const GoalProgress({
    required this.name,
    required this.targetAmount,
    required this.savedAmount,
    required this.progress,
    required this.requiredMonthly,
    required this.onTrack,
  });
  final String name;
  final double targetAmount;
  final double savedAmount;
  final double progress;
  final double requiredMonthly;
  final bool onTrack;
}

Map<String, dynamic> _map(Object? value) =>
    value is Map<String, dynamic> ? value : const <String, dynamic>{};

List<Map<String, dynamic>> _list(Object? value) {
  if (value is! List) return const [];
  return value.whereType<Map<String, dynamic>>().toList();
}

double _num(Object? value) => value is num ? value.toDouble() : 0;

Color parseHexColor(String? hex) {
  final cleaned = (hex ?? '').replaceFirst('#', '');
  if (cleaned.length != 6) return const Color(0xFF64748B);
  final parsed = int.tryParse(cleaned, radix: 16);
  return parsed == null ? const Color(0xFF64748B) : Color(0xFF000000 | parsed);
}

/// Loads the summary for the current month and refreshes when any synced row changes.
final summaryProvider = FutureProvider.autoDispose<Summary>((ref) async {
  ref.watch(syncTickProvider);
  ref.watch(userIdProvider);
  final dio = ref.watch(dioProvider);
  try {
    final response = await dio.get<Map<String, dynamic>>(
      '/api/summary',
      queryParameters: {'period': 'month'},
    );
    return Summary.fromJson(response.data ?? const <String, dynamic>{});
  } catch (error) {
    throw toAppException(error);
  }
});
