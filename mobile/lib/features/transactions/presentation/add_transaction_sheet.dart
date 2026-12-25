import 'package:flutter/material.dart';

import '../data/transaction_item.dart';
import '../data/transactions_repository.dart';

/// Bottom sheet that collects one manual transaction. Returns a [NewTransaction] when saved.
class AddTransactionSheet extends StatefulWidget {
  const AddTransactionSheet({super.key});

  @override
  State<AddTransactionSheet> createState() => _AddTransactionSheetState();
}

class _AddTransactionSheetState extends State<AddTransactionSheet> {
  final _formKey = GlobalKey<FormState>();
  final _amount = TextEditingController();
  final _merchant = TextEditingController();
  final _note = TextEditingController();

  TransactionKind _kind = TransactionKind.expense;
  DateTime _date = DateTime.now();
  String _method = 'upi';

  static const _methods = <String, String>{
    'upi': 'UPI',
    'card': 'Card',
    'cash': 'Cash',
    'netbanking': 'Net banking',
    'bank_transfer': 'Bank transfer',
    'other': 'Other',
  };

  @override
  void dispose() {
    _amount.dispose();
    _merchant.dispose();
    _note.dispose();
    super.dispose();
  }

  Future<void> _pickDate() async {
    final now = DateTime.now();
    final picked = await showDatePicker(
      context: context,
      initialDate: _date,
      firstDate: DateTime(now.year - 5),
      lastDate: DateTime(now.year + 1),
    );
    if (picked != null) setState(() => _date = picked);
  }

  void _save() {
    if (!(_formKey.currentState?.validate() ?? false)) return;
    Navigator.pop(
      context,
      NewTransaction(
        kind: _kind,
        amount: double.parse(_amount.text.trim()),
        date: _date,
        merchant: _merchant.text,
        description: _note.text,
        paymentMethod: _kind == TransactionKind.transfer ? null : _method,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final bottom = MediaQuery.viewInsetsOf(context).bottom;
    final label = switch (_kind) {
      TransactionKind.income => 'Income',
      TransactionKind.expense => 'Expense',
      TransactionKind.transfer => 'Transfer',
    };

    return Padding(
      padding: EdgeInsets.fromLTRB(20, 4, 20, 20 + bottom),
      child: Form(
        key: _formKey,
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text('Add $label', style: Theme.of(context).textTheme.titleLarge),
              const SizedBox(height: 16),
              SegmentedButton<TransactionKind>(
                segments: const [
                  ButtonSegment(value: TransactionKind.expense, label: Text('Expense')),
                  ButtonSegment(value: TransactionKind.income, label: Text('Income')),
                  ButtonSegment(value: TransactionKind.transfer, label: Text('Transfer')),
                ],
                selected: {_kind},
                onSelectionChanged: (s) => setState(() => _kind = s.first),
              ),
              const SizedBox(height: 16),
              TextFormField(
                controller: _amount,
                keyboardType: const TextInputType.numberWithOptions(decimal: true),
                decoration: const InputDecoration(labelText: 'Amount (₹)', prefixText: '₹ '),
                validator: (v) {
                  final value = double.tryParse((v ?? '').trim());
                  if (value == null) return 'Enter an amount';
                  if (value <= 0) return 'Amount must be more than zero';
                  if (value > 1000000000) return 'Amount is too large';
                  return null;
                },
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _merchant,
                textCapitalization: TextCapitalization.words,
                decoration: InputDecoration(
                  labelText: _kind == TransactionKind.income ? 'Source' : 'Merchant or payee',
                ),
                maxLength: 120,
              ),
              const SizedBox(height: 4),
              TextFormField(
                controller: _note,
                decoration: const InputDecoration(labelText: 'Note (optional)'),
                maxLength: 240,
              ),
              const SizedBox(height: 4),
              if (_kind != TransactionKind.transfer)
                DropdownButtonFormField<String>(
                  value: _method,
                  decoration: const InputDecoration(labelText: 'Payment method'),
                  items: [
                    for (final e in _methods.entries) DropdownMenuItem(value: e.key, child: Text(e.value)),
                  ],
                  onChanged: (v) => setState(() => _method = v ?? 'upi'),
                ),
              const SizedBox(height: 12),
              OutlinedButton.icon(
                onPressed: _pickDate,
                icon: const Icon(Icons.calendar_today_outlined, size: 18),
                label: Text(
                  '${_date.day.toString().padLeft(2, '0')}/${_date.month.toString().padLeft(2, '0')}/${_date.year}',
                ),
              ),
              const SizedBox(height: 20),
              FilledButton(onPressed: _save, child: const Text('Save')),
            ],
          ),
        ),
      ),
    );
  }
}
