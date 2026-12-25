import 'package:fl_chart/fl_chart.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';

import '../../../core/format/money.dart';
import '../../../core/network/api_client.dart';
import '../../../core/widgets/app_states.dart';
import '../data/summary.dart';

class HomeScreen extends ConsumerWidget {
  const HomeScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final summary = ref.watch(summaryProvider);

    return Scaffold(
      appBar: AppBar(title: const Text('Financial command center')),
      body: RefreshIndicator(
        onRefresh: () async {
          ref.invalidate(summaryProvider);
          try {
            await ref.read(summaryProvider.future);
          } catch (_) {
            // The error state below shows the failure, so nothing else is needed here.
          }
        },
        child: summary.when(
          loading: () => const Center(child: CircularProgressIndicator()),
          error: (error, _) => ListView(
            children: [
              SizedBox(
                height: 400,
                child: ErrorState(
                  message: error is AppException ? error.message : 'Could not load your dashboard.',
                  onRetry: () => ref.invalidate(summaryProvider),
                ),
              ),
            ],
          ),
          data: (data) => _Dashboard(summary: data),
        ),
      ),
    );
  }
}

class _Dashboard extends StatelessWidget {
  const _Dashboard({required this.summary});

  final Summary summary;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final muted = theme.colorScheme.onSurfaceVariant;

    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
      children: [
        Text(summary.periodLabel, style: theme.textTheme.labelLarge?.copyWith(color: muted)),
        const SizedBox(height: 8),
        if (summary.transactionCount == 0)
          const Padding(
            padding: EdgeInsets.only(bottom: 12),
            child: EmptyState(
              icon: Icons.receipt_long_outlined,
              title: 'No transactions yet',
              body: 'Add one from the Transactions tab. Figures appear here as soon as they are recorded.',
            ),
          ),
        Row(
          children: [
            Expanded(child: _StatTile(label: 'Income', value: formatInr(summary.totalIncome), color: Colors.green.shade700)),
            const SizedBox(width: 12),
            Expanded(child: _StatTile(label: 'Spending', value: formatInr(summary.totalExpenses), color: Colors.red.shade700)),
          ],
        ),
        const SizedBox(height: 12),
        Row(
          children: [
            Expanded(
              child: _StatTile(
                label: 'Net cash flow',
                value: formatInr(summary.netCashFlow),
                color: summary.netCashFlow >= 0 ? Colors.green.shade700 : Colors.red.shade700,
              ),
            ),
            const SizedBox(width: 12),
            Expanded(child: _StatTile(label: 'Savings rate', value: formatPercent(summary.savingsRate))),
          ],
        ),
        const SizedBox(height: 12),
        Row(
          children: [
            Expanded(child: _StatTile(label: 'Recorded balance', value: formatInr(summary.recordedBalance))),
            const SizedBox(width: 12),
            Expanded(child: _StatTile(label: 'Upcoming EMIs', value: formatInr(summary.upcomingEmis))),
          ],
        ),
        const SizedBox(height: 12),
        Row(
          children: [
            Expanded(child: _StatTile(label: 'Owed to you', value: formatInr(summary.totalOwedToYou))),
            const SizedBox(width: 12),
            Expanded(child: _StatTile(label: 'You owe', value: formatInr(summary.totalYouOwe))),
          ],
        ),
        const SizedBox(height: 16),
        if (summary.monthlySeries.isNotEmpty)
          _ChartCard(
            title: 'Income and spending',
            child: _IncomeExpenseChart(points: summary.monthlySeries),
          ),
        const SizedBox(height: 12),
        if (summary.expenseCategories.isNotEmpty)
          _ChartCard(
            title: 'Where it went',
            child: _CategoryChart(slices: summary.expenseCategories),
          ),
        const SizedBox(height: 12),
        if (summary.insights.isNotEmpty)
          _ChartCard(
            title: 'Insights',
            child: Column(
              children: [
                for (final insight in summary.insights) _InsightRow(insight: insight),
              ],
            ),
          ),
        const SizedBox(height: 12),
        Text(
          summary.coverageNote,
          style: theme.textTheme.bodySmall?.copyWith(color: muted),
        ),
      ],
    );
  }
}

class _StatTile extends StatelessWidget {
  const _StatTile({required this.label, required this.value, this.color});

  final String label;
  final String value;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(label, style: theme.textTheme.labelMedium),
            const SizedBox(height: 6),
            FittedBox(
              fit: BoxFit.scaleDown,
              alignment: Alignment.centerLeft,
              child: Text(
                value,
                style: theme.textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w600, color: color),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _ChartCard extends StatelessWidget {
  const _ChartCard({required this.title, required this.child});

  final String title;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    return SectionCard(title: title, child: child);
  }
}

class _IncomeExpenseChart extends StatelessWidget {
  const _IncomeExpenseChart({required this.points});

  final List<MonthPoint> points;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final income = theme.colorScheme.primary;
    final spend = theme.colorScheme.error;
    final maxY = points.fold<double>(
          0,
          (m, p) => [m, p.income, p.expenses].reduce((a, b) => a > b ? a : b),
        ) *
        1.15;

    return SizedBox(
      height: 220,
      child: BarChart(
        BarChartData(
          maxY: maxY <= 0 ? 1 : maxY,
          gridData: const FlGridData(show: false),
          borderData: FlBorderData(show: false),
          titlesData: FlTitlesData(
            topTitles: const AxisTitles(sideTitles: SideTitles(showTitles: false)),
            rightTitles: const AxisTitles(sideTitles: SideTitles(showTitles: false)),
            leftTitles: const AxisTitles(sideTitles: SideTitles(showTitles: false)),
            bottomTitles: AxisTitles(
              sideTitles: SideTitles(
                showTitles: true,
                reservedSize: 28,
                getTitlesWidget: (value, meta) {
                  final index = value.toInt();
                  if (index < 0 || index >= points.length) return const SizedBox.shrink();
                  return Padding(
                    padding: const EdgeInsets.only(top: 6),
                    child: Text(_monthShort(points[index].month), style: theme.textTheme.labelSmall),
                  );
                },
              ),
            ),
          ),
          barGroups: [
            for (var i = 0; i < points.length; i++)
              BarChartGroupData(
                x: i,
                barsSpace: 4,
                barRods: [
                  BarChartRodData(toY: points[i].income, color: income, width: 8, borderRadius: BorderRadius.circular(4)),
                  BarChartRodData(toY: points[i].expenses, color: spend, width: 8, borderRadius: BorderRadius.circular(4)),
                ],
              ),
          ],
        ),
      ),
    );
  }
}

class _CategoryChart extends StatelessWidget {
  const _CategoryChart({required this.slices});

  final List<CategorySlice> slices;

  @override
  Widget build(BuildContext context) {
    final total = slices.fold<double>(0, (sum, s) => sum + s.value);
    return Column(
      children: [
        SizedBox(
          height: 180,
          child: PieChart(
            PieChartData(
              sectionsSpace: 2,
              centerSpaceRadius: 40,
              sections: [
                for (final s in slices)
                  PieChartSectionData(
                    value: s.value <= 0 ? 0.0001 : s.value,
                    color: s.color,
                    radius: 44,
                    showTitle: false,
                  ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 12),
        for (final s in slices)
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 4),
            child: Row(
              children: [
                Container(width: 10, height: 10, decoration: BoxDecoration(color: s.color, shape: BoxShape.circle)),
                const SizedBox(width: 8),
                Expanded(child: Text(s.name)),
                Text(formatInr(s.value)),
                const SizedBox(width: 8),
                SizedBox(
                  width: 44,
                  child: Text(
                    total <= 0 ? '0%' : formatPercent(s.value / total * 100),
                    textAlign: TextAlign.right,
                    style: Theme.of(context).textTheme.labelMedium,
                  ),
                ),
              ],
            ),
          ),
      ],
    );
  }
}

class _InsightRow extends StatelessWidget {
  const _InsightRow({required this.insight});

  final Insight insight;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final icon = switch (insight.tone) {
      'positive' => Icons.trending_up,
      'warning' => Icons.warning_amber_rounded,
      _ => Icons.info_outline,
    };
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, size: 20, color: theme.colorScheme.primary),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(insight.title, style: theme.textTheme.titleSmall),
                const SizedBox(height: 2),
                Text(insight.body, style: theme.textTheme.bodySmall),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// Converts "2026-03" to "Mar".
String _monthShort(String yyyyMm) {
  final parts = yyyyMm.split('-');
  if (parts.length != 2) return yyyyMm;
  final month = int.tryParse(parts[1]);
  if (month == null || month < 1 || month > 12) return yyyyMm;
  // Default locale: intl only ships date data for en_US without initializeDateFormatting().
  return DateFormat.MMM().format(DateTime(2000, month));
}
