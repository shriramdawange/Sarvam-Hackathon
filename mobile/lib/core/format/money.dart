import 'package:intl/intl.dart';

final NumberFormat _inr = NumberFormat.currency(locale: 'en_IN', symbol: '₹', decimalDigits: 0);
final NumberFormat _inrPrecise = NumberFormat.currency(locale: 'en_IN', symbol: '₹', decimalDigits: 2);

/// Formats an amount in Indian rupees, for example ₹1,25,000.
String formatInr(num value, {bool precise = false}) {
  return (precise ? _inrPrecise : _inr).format(value);
}

/// Formats a percentage such as 23.4 as "23%".
String formatPercent(num value) => '${value.round()}%';
