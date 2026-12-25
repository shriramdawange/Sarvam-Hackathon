-- System categories shared by every user (user_id is null, is_system = true).
-- Names are relied upon by the import classifier (src/lib/imports/engine.ts)
-- and the finance engine (src/lib/finance.ts); rename with care.

insert into public.transaction_categories (user_id, name, kind, icon, color, is_system) values
  -- income
  (null, 'Salary',             'income',   'briefcase',       '#0e7c66', true),
  (null, 'Freelance',          'income',   'laptop',          '#1f8a70', true),
  (null, 'Business',           'income',   'store',           '#2a9d8f', true),
  (null, 'Investment Returns', 'income',   'trending-up',     '#3a86ff', true),
  (null, 'Interest Income',    'income',   'percent',         '#4361ee', true),
  (null, 'Rental Income',      'income',   'house',           '#7b5ea7', true),
  (null, 'Gift',               'income',   'gift',            '#e76f51', true),
  (null, 'Other Income',       'income',   'plus-circle',     '#6c757d', true),
  -- expense
  (null, 'Groceries',          'expense',  'shopping-basket', '#2a9d8f', true),
  (null, 'Food & Dining',      'expense',  'utensils',        '#f4a261', true),
  (null, 'Transport',          'expense',  'car',             '#457b9d', true),
  (null, 'Fuel',               'expense',  'fuel',            '#355070', true),
  (null, 'Rent',               'expense',  'house',           '#6d597a', true),
  (null, 'Utilities',          'expense',  'zap',             '#e9c46a', true),
  (null, 'Mobile Recharge',    'expense',  'smartphone',      '#8ecae6', true),
  (null, 'Internet',           'expense',  'wifi',            '#219ebc', true),
  (null, 'Subscriptions',      'expense',  'repeat',          '#b5838d', true),
  (null, 'Shopping',           'expense',  'shopping-bag',    '#e76f51', true),
  (null, 'Entertainment',      'expense',  'film',            '#f28482', true),
  (null, 'Healthcare',         'expense',  'heart-pulse',     '#e63946', true),
  (null, 'Insurance',          'expense',  'shield',          '#588157', true),
  (null, 'Education',          'expense',  'graduation-cap',  '#3a5a40', true),
  (null, 'Travel',             'expense',  'plane',           '#0077b6', true),
  (null, 'Personal Care',      'expense',  'sparkles',        '#d4a5a5', true),
  (null, 'Home Maintenance',   'expense',  'hammer',          '#a98467', true),
  (null, 'Taxes',              'expense',  'landmark',        '#495057', true),
  (null, 'Gifts & Donations',  'expense',  'hand-heart',      '#ef476f', true),
  (null, 'Loan Repayment',     'expense',  'hand-coins',      '#9d4edd', true),
  (null, 'Investment',         'expense',  'piggy-bank',      '#06d6a0', true),
  (null, 'Other',              'expense',  'circle-dot',      '#adb5bd', true),
  -- transfers (never income or expense)
  (null, 'Internal Transfer',  'transfer', 'arrow-left-right','#495057', true),
  (null, 'Savings Transfer',   'transfer', 'vault',           '#06d6a0', true),
  (null, 'Cash Withdrawal',    'transfer', 'banknote',        '#868e96', true)
on conflict do nothing;
