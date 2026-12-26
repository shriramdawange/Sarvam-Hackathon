-- DARK platform readiness: server-enforced usage, quotas and admin audit visibility.
-- This migration is committed as code only. It is NOT applied to any Supabase project.

create or replace function public.is_platform_admin()
returns boolean
language sql
stable
as $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'role' = 'super_admin', false);
$$;

revoke all on function public.is_platform_admin() from public, anon;
grant execute on function public.is_platform_admin() to authenticated;

create table if not exists public.ai_usage_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  action text not null check (action in ('assistant', 'document_extract', 'speech_to_text', 'text_to_speech', 'dictate', 'prism_decision', 'token_factory', 'embedding', 'content_studio_dubbing', 'content_studio_status', 'translate', 'import_preview', 'import_confirm')),
  provider text not null default 'local' check (provider in ('sarvam', 'local')),
  model text,
  input_tokens integer not null default 0 check (input_tokens >= 0),
  output_tokens integer not null default 0 check (output_tokens >= 0),
  latency_ms integer check (latency_ms is null or latency_ms >= 0),
  status text not null default 'pending' check (status in ('pending', 'succeeded', 'failed')),
  request_id uuid not null default gen_random_uuid(),
  metadata jsonb not null default '{}'::jsonb check (pg_column_size(metadata) <= 8192),
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  constraint ai_usage_events_request_id_key unique (request_id)
);

create index if not exists ai_usage_events_user_action_created_idx
  on public.ai_usage_events (user_id, action, created_at desc);
create index if not exists ai_usage_events_created_idx
  on public.ai_usage_events (created_at desc);

alter table public.ai_usage_events enable row level security;
drop policy if exists ai_usage_events_select_self_or_admin on public.ai_usage_events;
create policy ai_usage_events_select_self_or_admin
  on public.ai_usage_events for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_platform_admin()));

revoke all on public.ai_usage_events from anon;
revoke insert, update, delete on public.ai_usage_events from authenticated;
grant select on public.ai_usage_events to authenticated;

-- Atomic reservation: concurrent requests for one user/action cannot race past the hourly cap.
create or replace function public.reserve_ai_usage(
  p_user_id uuid,
  p_action text,
  p_hourly_limit integer,
  p_provider text default 'local',
  p_model text default null,
  p_metadata jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := p_user_id;
  v_max_limit integer;
  v_used integer;
  v_event_id uuid;
  v_reset_at timestamptz;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Server role required';
  end if;
  if v_user_id is null then raise exception 'User ID required'; end if;
  if p_action is null or p_action not in ('assistant', 'document_extract', 'speech_to_text', 'text_to_speech', 'dictate', 'prism_decision', 'token_factory', 'embedding', 'content_studio_dubbing', 'content_studio_status', 'translate', 'import_preview', 'import_confirm') then
    raise exception 'Unsupported usage action';
  end if;
  v_max_limit := case
    when p_action in ('import_preview', 'import_confirm') then 20
    when p_action = 'content_studio_status' then 240
    else 60
  end;
  if p_hourly_limit is null or p_hourly_limit < 1 or p_hourly_limit > v_max_limit then
    raise exception 'Hourly limit exceeds the server policy cap';
  end if;
  if p_provider not in ('sarvam', 'local') then
    raise exception 'Unsupported provider';
  end if;
  if pg_column_size(coalesce(p_metadata, '{}'::jsonb)) > 8192 then
    raise exception 'Usage metadata is too large';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_user_id::text || ':' || p_action, 0)
  );

  select count(*)::integer, min(created_at) + interval '1 hour'
    into v_used, v_reset_at
    from public.ai_usage_events
   where user_id = v_user_id
     and action = p_action
     and created_at >= now() - interval '1 hour';

  if v_used >= p_hourly_limit then
    return pg_catalog.jsonb_build_object(
      'allowed', false,
      'retry_after_seconds', greatest(1, ceil(extract(epoch from (v_reset_at - now())))::integer)
    );
  end if;

  insert into public.ai_usage_events (user_id, action, provider, model, metadata)
  values (v_user_id, p_action, p_provider, nullif(p_model, ''), coalesce(p_metadata, '{}'::jsonb))
  returning id into v_event_id;

  return pg_catalog.jsonb_build_object('allowed', true, 'event_id', v_event_id);
end;
$$;

revoke all on function public.reserve_ai_usage(uuid, text, integer, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.reserve_ai_usage(uuid, text, integer, text, text, jsonb) to service_role;

create or replace function public.finalize_ai_usage(
  p_user_id uuid,
  p_event_id uuid,
  p_input_tokens integer default 0,
  p_output_tokens integer default 0,
  p_latency_ms integer default null,
  p_status text default 'succeeded',
  p_provider text default 'local',
  p_model text default null,
  p_metadata jsonb default '{}'::jsonb
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := p_user_id;
  v_updated integer;
begin
  if coalesce(auth.role(), '') <> 'service_role' then raise exception 'Server role required'; end if;
  if v_user_id is null then raise exception 'User ID required'; end if;
  if p_input_tokens < 0 or p_output_tokens < 0 then raise exception 'Token counts cannot be negative'; end if;
  if p_latency_ms is not null and p_latency_ms < 0 then raise exception 'Latency cannot be negative'; end if;
  if p_status not in ('succeeded', 'failed') then raise exception 'Invalid final usage status'; end if;
  if p_provider not in ('sarvam', 'local') then raise exception 'Unsupported provider'; end if;
  if pg_column_size(coalesce(p_metadata, '{}'::jsonb)) > 8192 then raise exception 'Usage metadata is too large'; end if;

  update public.ai_usage_events
     set input_tokens = p_input_tokens,
         output_tokens = p_output_tokens,
         latency_ms = p_latency_ms,
         status = p_status,
         provider = p_provider,
         model = nullif(p_model, ''),
         metadata = coalesce(p_metadata, '{}'::jsonb),
         completed_at = now()
   where id = p_event_id
     and user_id = v_user_id
     and status = 'pending';

  get diagnostics v_updated = row_count;
  return v_updated = 1;
end;
$$;

revoke all on function public.finalize_ai_usage(uuid, uuid, integer, integer, integer, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.finalize_ai_usage(uuid, uuid, integer, integer, integer, text, text, text, jsonb) to service_role;

create table if not exists public.platform_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references auth.users (id) on delete set null,
  target_user_id uuid references auth.users (id) on delete set null,
  event_type text not null check (char_length(event_type) between 1 and 100),
  resource_type text,
  resource_id text,
  metadata jsonb not null default '{}'::jsonb check (pg_column_size(metadata) <= 8192),
  created_at timestamptz not null default now()
);

create index if not exists platform_audit_logs_created_idx
  on public.platform_audit_logs (created_at desc);
create index if not exists platform_audit_logs_actor_created_idx
  on public.platform_audit_logs (actor_user_id, created_at desc);

alter table public.platform_audit_logs enable row level security;
drop policy if exists platform_audit_logs_admin_read on public.platform_audit_logs;
create policy platform_audit_logs_admin_read
  on public.platform_audit_logs for select to authenticated
  using ((select public.is_platform_admin()));

revoke all on public.platform_audit_logs from anon;
revoke insert, update, delete on public.platform_audit_logs from authenticated;
grant select on public.platform_audit_logs to authenticated;

-- Only the server role can append audit records for a session already verified by the app.
create or replace function public.write_platform_audit_log(
  p_actor_user_id uuid,
  p_event_type text,
  p_target_user_id uuid default null,
  p_resource_type text default null,
  p_resource_id text default null,
  p_metadata jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor_id uuid := p_actor_user_id;
  v_log_id uuid;
begin
  if coalesce(auth.role(), '') <> 'service_role' then raise exception 'Server role required'; end if;
  if v_actor_id is null then raise exception 'Actor user ID required'; end if;
  if p_event_type is null or char_length(p_event_type) not between 1 and 100 then
    raise exception 'Invalid audit event type';
  end if;
  if pg_column_size(coalesce(p_metadata, '{}'::jsonb)) > 8192 then
    raise exception 'Audit metadata is too large';
  end if;

  insert into public.platform_audit_logs (
    actor_user_id, target_user_id, event_type, resource_type, resource_id, metadata
  ) values (
    v_actor_id, p_target_user_id, p_event_type, p_resource_type, p_resource_id, coalesce(p_metadata, '{}'::jsonb)
  ) returning id into v_log_id;

  return v_log_id;
end;
$$;

revoke all on function public.write_platform_audit_log(uuid, text, uuid, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.write_platform_audit_log(uuid, text, uuid, text, text, jsonb) to service_role;

-- A platform administrator may see a minimal user directory and usage/audit metadata.
-- This does not grant access to transactions, balances, budgets, loans or other financial records.
drop policy if exists profiles_select_platform_admin on public.profiles;
create policy profiles_select_platform_admin
  on public.profiles for select to authenticated
  using ((select public.is_platform_admin()));

comment on table public.ai_usage_events is
  'Server-reserved AI/API requests and verified provider token usage. Direct client writes are revoked.';
comment on table public.platform_audit_logs is
  'Append-only platform audit events. Written through a server-role-only audit RPC.';
comment on function public.is_platform_admin() is
  'Checks the immutable Supabase Auth app_metadata role claim; never use user_metadata for authorization.';
