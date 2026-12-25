import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:paisasense_mobile/features/home/data/summary.dart';

void main() {
  group('Summary.fromJson', () {
    test('reads the /api/summary shape used by the web dashboard', () {
      final json = <String, dynamic>{
        'period': {'kind': 'month', 'label': 'December 2026'},
        'summary': {
          'totalIncome': 85000,
          'totalExpenses': 52000.5,
          'netCashFlow': 32999.5,
          'savingsRate': 38.8,
          'recordedBalance': 120000,
          'totalOwedToYou': 5000,
          'totalYouOwe': 15000,
          'upcomingEmis': 9000,
          'upcomingBills': 1200,
          'transactionCount': 42,
          'monthlySeries': [
            {'month': '2026-12', 'income': 85000, 'expenses': 52000.5, 'savings': 32999.5},
          ],
          'coverage': {'sources': ['manual'], 'note': 'Based on your recorded transactions.'},
        },
        'expenseCategories': [
          {'categoryId': 'c1', 'name': 'Food', 'color': '#F97316', 'value': 12000, 'count': 9},
        ],
        'insights': [
          {'id': 'i1', 'title': 'Savings are healthy', 'body': 'You kept 39% of income.', 'tone': 'positive'},
        ],
        'budgets': [
          {
            'id': 'b1',
            'category': 'Food',
            'period': 'monthly',
            'year': 2026,
            'month': 12,
            'limit': 15000,
            'spent': 12000,
            'remaining': 3000,
            'utilization': 80,
            'over': false,
          },
        ],
        'goals': [
          {
            'id': 'g1',
            'name': 'Emergency fund',
            'targetAmount': 200000,
            'savedAmount': 50000,
            'remaining': 150000,
            'progress': 25,
            'monthsLeft': 10,
            'requiredMonthly': 15000,
            'onTrack': false,
          },
        ],
      };

      final s = Summary.fromJson(json);

      expect(s.periodLabel, 'December 2026');
      expect(s.totalIncome, 85000);
      expect(s.netCashFlow, closeTo(32999.5, 0.001));
      expect(s.transactionCount, 42);
      expect(s.monthlySeries.single.month, '2026-12');
      expect(s.expenseCategories.single.color, const Color(0xFFF97316));
      expect(s.insights.single.tone, 'positive');
      expect(s.budgets.single.utilization, 80);
      expect(s.goals.single.requiredMonthly, 15000);
      expect(s.goals.single.onTrack, isFalse);
    });

    test('tolerates an empty payload without throwing', () {
      final s = Summary.fromJson(const <String, dynamic>{});
      expect(s.totalIncome, 0);
      expect(s.budgets, isEmpty);
      expect(s.periodLabel, 'This month');
    });
  });

  group('parseHexColor', () {
    test('parses #RRGGBB and falls back for bad input', () {
      expect(parseHexColor('#0F766E'), const Color(0xFF0F766E));
      expect(parseHexColor('nonsense'), const Color(0xFF64748B));
      expect(parseHexColor(null), const Color(0xFF64748B));
    });
  });
}
