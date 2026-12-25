-- =============================================================================
-- PaisaSense AI — core schema
-- One Supabase project, one schema. Every user-owned row carries user_id and is
-- protected by Row Level Security. Money is stored as NUMERIC(14,2); the
-- finance engine (src/lib/finance.ts) is the only place that interprets it.
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;

-- -----------------------------------------------------------------------------
-- Generic helpers
-- -----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- Profiles (1:1 with auth.users)
-- -----------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  email text,
  currency text not null default 'INR' check (currency in ('INR','USD','EUR','GBP','AED','SGD','MYR')),
  locale text not null default 'en' check (locale in ('en','hi','mr')),
  monthly_budget numeric(14,2) check (monthly_budget is null or monthly_budget >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_set_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name, currency)
  values (
    new.id,
    new.email,
    nullif(new.raw_user_meta_data ->> 'full_name', ''),
    'INR'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- -----------------------------------------------------------------------------
-- Import batches (referenced by transactions, so created first)
-- -----------------------------------------------------------------------------
create table public.import_batches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  source_type text not null check (source_type in ('manual','csv','xlsx','sms','email','pdf','api','receipt')),
  file_name text,
  row_count integer not null default 0 check (row_count >= 0),
  inserted_count integer not null default 0 check (inserted_count >= 0),
  duplicate_count integer not null default 0 check (duplicate_count >= 0),
  skipped_count integer not null default 0 check (skipped_count >= 0),
  status text not null default 'preview' check (status in ('preview','imported','failed')),
  errors jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create index import_batches_user_idx on public.import_batches (user_id, created_at desc);

-- -----------------------------------------------------------------------------
-- Accounts & categories
-- -----------------------------------------------------------------------------
create table public.financial_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  type text not null check (type in ('bank','cash','wallet','credit_card','investment','loan','other')),
  institution text,
  account_number_last4 text check (account_number_last4 is null or account_number_last4 ~ '^[0-9]{4}$'),
  balance numeric(14,2) not null default 0,
  currency text not null default 'INR',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index financial_accounts_user_idx on public.financial_accounts (user_id);
create trigger financial_accounts_set_updated_at before update on public.financial_accounts
  for each row execute function public.set_updated_at();

create table public.transaction_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  kind text not null check (kind in ('income','expense','transfer')),
  icon text,
  color text check (color is null or color ~ '^#[0-9A-Fa-f]{6}$'),
  is_system boolean not null default false,
  created_at timestamptz not null default now(),
  constraint transaction_categories_system_owner check (is_system = (user_id is null))
);
create unique index transaction_categories_system_unique
  on public.transaction_categories (lower(name), kind) where user_id is null;
create unique index transaction_categories_user_unique
  on public.transaction_categories (user_id, lower(name), kind) where user_id is not null;

-- -----------------------------------------------------------------------------
-- Loans & lending
-- -----------------------------------------------------------------------------
create table public.loans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('borrowed','lent')),
  counterparty_name text not null check (char_length(counterparty_name) between 1 and 120),
  counterparty_contact text,
  principal numeric(14,2) not null check (principal >= 0),
  interest_rate numeric(7,3) not null default 0 check (interest_rate >= 0 and interest_rate <= 100),
  interest_type text not null default 'none' check (interest_type in ('none','simple','compound')),
  outstanding numeric(14,2) not null default 0 check (outstanding >= 0),
  borrowed_date date not null default current_date,
  due_date date,
  status text not null default 'active' check (status in ('active','settled','defaulted','cancelled')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index loans_user_idx on public.loans (user_id, status);
create trigger loans_set_updated_at before update on public.loans
  for each row execute function public.set_updated_at();

create table public.loan_repayments (
  id uuid primary key default gen_random_uuid(),
  loan_id uuid not null references public.loans (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  amount numeric(14,2) not null check (amount > 0),
  principal_portion numeric(14,2) check (principal_portion is null or principal_portion >= 0),
  interest_portion numeric(14,2) check (interest_portion is null or interest_portion >= 0),
  paid_date date not null default current_date,
  payment_method text check (payment_method is null or payment_method in ('upi','cash','card','netbanking','wallet','bank_transfer','cheque','other')),
  notes text,
  created_at timestamptz not null default now()
);
create index loan_repayments_loan_idx on public.loan_repayments (loan_id, paid_date);

-- -----------------------------------------------------------------------------
-- Transactions (the single source of truth for every financial figure)
-- -----------------------------------------------------------------------------
create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  account_id uuid references public.financial_accounts (id) on delete set null,
  category_id uuid references public.transaction_categories (id) on delete set null,
  type text not null check (type in ('income','expense','transfer')),
  amount numeric(14,2) not null check (amount > 0),
  currency text not null default 'INR',
  transaction_date date not null,
  occurred_at timestamptz,
  payment_method text check (payment_method is null or payment_method in ('upi','cash','card','netbanking','wallet','bank_transfer','cheque','other')),
  merchant text,
  description text,
  notes text,
  source text not null default 'manual' check (source in ('manual','csv','xlsx','sms','email','pdf','api','receipt')),
  fingerprint text,
  import_batch_id uuid references public.import_batches (id) on delete set null,
  loan_id uuid references public.loans (id) on delete set null,
  excluded_from_spending boolean not null default false,
  is_refund boolean not null default false,
  is_recurring boolean not null default false,
  status text not null default 'posted' check (status in ('posted','pending')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index transactions_user_date_idx on public.transactions (user_id, transaction_date desc);
create index transactions_user_type_idx on public.transactions (user_id, type, transaction_date desc);
create index transactions_user_fingerprint_idx on public.transactions (user_id, fingerprint);
create index transactions_category_idx on public.transactions (category_id);
create index transactions_account_idx on public.transactions (account_id);
create trigger transactions_set_updated_at before update on public.transactions
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Obligations: EMIs, recurring payments
-- -----------------------------------------------------------------------------
create table public.emi_schedules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  loan_id uuid references public.loans (id) on delete set null,
  name text not null check (char_length(name) between 1 and 120),
  type text not null check (type in ('personal_loan','home_loan','vehicle_loan','education_loan','credit_card','rent','subscription','utility','insurance','other')),
  amount numeric(14,2) not null check (amount > 0),
  currency text not null default 'INR',
  frequency text not null default 'monthly' check (frequency in ('weekly','monthly','quarterly','yearly','once')),
  start_date date not null,
  end_date date,
  next_due_date date,
  day_of_month integer check (day_of_month is null or day_of_month between 1 and 31),
  autopay boolean not null default false,
  status text not null default 'active' check (status in ('active','paused','completed','cancelled')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint emi_schedules_date_order check (end_date is null or end_date >= start_date)
);
create index emi_schedules_user_idx on public.emi_schedules (user_id, status, next_due_date);
create trigger emi_schedules_set_updated_at before update on public.emi_schedules
  for each row execute function public.set_updated_at();

create table public.recurring_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  category text,
  amount numeric(14,2) not null check (amount > 0),
  currency text not null default 'INR',
  frequency text not null default 'monthly' check (frequency in ('weekly','monthly','quarterly','yearly','once')),
  next_due_date date,
  day_of_month integer check (day_of_month is null or day_of_month between 1 and 31),
  last_paid_date date,
  autopay boolean not null default false,
  status text not null default 'active' check (status in ('active','paused','completed','cancelled')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index recurring_payments_user_idx on public.recurring_payments (user_id, status, next_due_date);
create trigger recurring_payments_set_updated_at before update on public.recurring_payments
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Budgets & savings goals
-- -----------------------------------------------------------------------------
create table public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  category_id uuid references public.transaction_categories (id) on delete cascade,
  period text not null check (period in ('monthly','yearly')),
  year integer not null check (year between 2000 and 2100),
  month integer check (month is null or month between 1 and 12),
  limit_amount numeric(14,2) not null check (limit_amount > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint budgets_period_month check ((period = 'monthly' and month is not null) or (period = 'yearly' and month is null)),
  constraint budgets_user_id_category_id_period_year_month_key
    unique nulls not distinct (user_id, category_id, period, year, month)
);
create index budgets_user_idx on public.budgets (user_id, year, month);
create trigger budgets_set_updated_at before update on public.budgets
  for each row execute function public.set_updated_at();

create table public.savings_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  target_amount numeric(14,2) not null check (target_amount > 0),
  saved_amount numeric(14,2) not null default 0 check (saved_amount >= 0),
  currency text not null default 'INR',
  target_date date,
  priority text not null default 'medium' check (priority in ('low','medium','high')),
  status text not null default 'active' check (status in ('active','achieved','paused','cancelled')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index savings_goals_user_idx on public.savings_goals (user_id, status);
create trigger savings_goals_set_updated_at before update on public.savings_goals
  for each row execute function public.set_updated_at();

create table public.goal_contributions (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null references public.savings_goals (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  amount numeric(14,2) not null check (amount > 0),
  contributed_date date not null default current_date,
  notes text,
  created_at timestamptz not null default now()
);
create index goal_contributions_goal_idx on public.goal_contributions (goal_id, contributed_date);

-- -----------------------------------------------------------------------------
-- AI companion
-- -----------------------------------------------------------------------------
create table public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null default 'New conversation' check (char_length(title) <= 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index ai_conversations_user_idx on public.ai_conversations (user_id, updated_at desc);
create trigger ai_conversations_set_updated_at before update on public.ai_conversations
  for each row execute function public.set_updated_at();

create table public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.ai_conversations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('user','assistant','system')),
  content text not null check (char_length(content) <= 20000),
  tool_calls jsonb,
  created_at timestamptz not null default now()
);
create index ai_messages_conversation_idx on public.ai_messages (conversation_id, created_at);

-- -----------------------------------------------------------------------------
-- Consent, snapshots
-- -----------------------------------------------------------------------------
create table public.user_consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  source text not null,
  scope text not null,
  granted boolean not null default false,
  granted_at timestamptz,
  revoked_at timestamptz,
  metadata jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, source, scope)
);
create trigger user_consents_set_updated_at before update on public.user_consents
  for each row execute function public.set_updated_at();

create table public.financial_snapshots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  period_type text not null check (period_type in ('month','year')),
  period_start date not null,
  period_end date not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, period_type, period_start)
);
create trigger financial_snapshots_set_updated_at before update on public.financial_snapshots
  for each row execute function public.set_updated_at();

-- =============================================================================
-- Row Level Security
-- Every policy compares against auth.uid(). Foreign references are verified so a
-- user cannot attach a row to another user's account, loan, goal or category.
-- =============================================================================
alter table public.profiles enable row level security;
alter table public.import_batches enable row level security;
alter table public.financial_accounts enable row level security;
alter table public.transaction_categories enable row level security;
alter table public.loans enable row level security;
alter table public.loan_repayments enable row level security;
alter table public.transactions enable row level security;
alter table public.emi_schedules enable row level security;
alter table public.recurring_payments enable row level security;
alter table public.budgets enable row level security;
alter table public.savings_goals enable row level security;
alter table public.goal_contributions enable row level security;
alter table public.ai_conversations enable row level security;
alter table public.ai_messages enable row level security;
alter table public.user_consents enable row level security;
alter table public.financial_snapshots enable row level security;

-- profiles -------------------------------------------------------------------
create policy profiles_select_own on public.profiles for select to authenticated
  using (id = (select auth.uid()));
create policy profiles_insert_own on public.profiles for insert to authenticated
  with check (id = (select auth.uid()));
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy profiles_delete_own on public.profiles for delete to authenticated
  using (id = (select auth.uid()));

-- simple owner-only tables ---------------------------------------------------
create policy import_batches_owner on public.import_batches for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy financial_accounts_owner on public.financial_accounts for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy loans_owner on public.loans for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy recurring_payments_owner on public.recurring_payments for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy savings_goals_owner on public.savings_goals for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy ai_conversations_owner on public.ai_conversations for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy user_consents_owner on public.user_consents for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy financial_snapshots_owner on public.financial_snapshots for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- categories: everyone reads system rows; users manage only their own ----------
create policy transaction_categories_select on public.transaction_categories for select to authenticated
  using (user_id is null or user_id = (select auth.uid()));
create policy transaction_categories_insert on public.transaction_categories for insert to authenticated
  with check (user_id = (select auth.uid()) and is_system = false);
create policy transaction_categories_update on public.transaction_categories for update to authenticated
  using (user_id = (select auth.uid()) and is_system = false)
  with check (user_id = (select auth.uid()) and is_system = false);
create policy transaction_categories_delete on public.transaction_categories for delete to authenticated
  using (user_id = (select auth.uid()) and is_system = false);

-- loan repayments: must reference an owned loan -------------------------------
create policy loan_repayments_owner on public.loan_repayments for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.loans l where l.id = loan_id and l.user_id = (select auth.uid()))
  );

-- transactions: owner + all foreign references must be owned or system ------
create policy transactions_owner on public.transactions for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (account_id is null or exists (
      select 1 from public.financial_accounts a
      where a.id = account_id and a.user_id = (select auth.uid())))
    and (category_id is null or exists (
      select 1 from public.transaction_categories c
      where c.id = category_id and (c.user_id is null or c.user_id = (select auth.uid()))))
    and (loan_id is null or exists (
      select 1 from public.loans l where l.id = loan_id and l.user_id = (select auth.uid())))
    and (import_batch_id is null or exists (
      select 1 from public.import_batches b where b.id = import_batch_id and b.user_id = (select auth.uid())))
  );

-- EMIs: optional loan reference must be owned -------------------------------
create policy emi_schedules_owner on public.emi_schedules for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (loan_id is null or exists (
      select 1 from public.loans l where l.id = loan_id and l.user_id = (select auth.uid())))
  );

-- budgets: category may be a system category or one of the user's own ---------
create policy budgets_owner on public.budgets for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (category_id is null or exists (
      select 1 from public.transaction_categories c
      where c.id = category_id and (c.user_id is null or c.user_id = (select auth.uid()))))
  );

-- goal contributions: must reference an owned goal ----------------------------
create policy goal_contributions_owner on public.goal_contributions for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.savings_goals g where g.id = goal_id and g.user_id = (select auth.uid()))
  );

-- AI messages: must belong to an owned conversation ---------------------------
create policy ai_messages_owner on public.ai_messages for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.ai_conversations c where c.id = conversation_id and c.user_id = (select auth.uid()))
  );

-- Privileges: anon gets nothing; authenticated works through RLS only ----------
revoke all on all tables in schema public from anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage on schema public to anon, authenticated;
