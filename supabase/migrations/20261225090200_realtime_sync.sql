-- Cross-platform sync: publish user tables to Supabase Realtime so the web dashboard
-- and the Flutter companion refresh when either one changes data.
-- Realtime applies Row Level Security, so each client only receives its own rows.

do $$
declare
  t text;
begin
  foreach t in array array[
    'transactions',
    'financial_accounts',
    'loans',
    'loan_repayments',
    'emi_schedules',
    'recurring_payments',
    'budgets',
    'savings_goals',
    'goal_contributions',
    'profiles'
  ]
  loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception
      when duplicate_object then null;
    end;
  end loop;
end $$;
