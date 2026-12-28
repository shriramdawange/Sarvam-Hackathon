-- Server-side rate limiting shared by every instance of the app.
--
-- Counters live in Postgres, not in process memory, so limits hold on serverless platforms
-- where each request may run on a different instance.
--
-- Access model:
--   * Clients cannot read or write rate_limit_buckets directly (no grants, no policies).
--   * consume_rate_limit() is the only entry point. It derives the user from auth.uid(),
--     so a caller cannot spend another user's quota or name another user's bucket.
--   * Fixed windows: a request is counted even when it is refused. This keeps the logic
--     simple and prevents retry storms from bypassing the limit.

create table public.rate_limit_buckets (
  user_id uuid not null references auth.users (id) on delete cascade,
  bucket text not null check (char_length(bucket) between 1 and 64),
  window_start timestamptz not null,
  hits integer not null default 0 check (hits >= 0),
  primary key (user_id, bucket, window_start)
);

create index rate_limit_buckets_window_idx on public.rate_limit_buckets (window_start);

alter table public.rate_limit_buckets enable row level security;
revoke all on public.rate_limit_buckets from anon, authenticated;

create or replace function public.consume_rate_limit(
  p_bucket text,
  p_limit integer,
  p_window_seconds integer
)
returns table (
  is_allowed boolean,
  remaining_hits integer,
  retry_after integer
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_window timestamptz;
  v_hits integer;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '42501';
  end if;

  if p_bucket is null or char_length(p_bucket) < 1 or char_length(p_bucket) > 64 then
    raise exception 'INVALID_BUCKET' using errcode = '22023';
  end if;

  if p_limit is null or p_limit < 1 or p_limit > 100000 then
    raise exception 'INVALID_LIMIT' using errcode = '22023';
  end if;

  if p_window_seconds is null or p_window_seconds < 1 or p_window_seconds > 86400 then
    raise exception 'INVALID_WINDOW' using errcode = '22023';
  end if;

  v_window := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);

  insert into public.rate_limit_buckets as b (user_id, bucket, window_start, hits)
  values (v_uid, p_bucket, v_window, 1)
  on conflict (user_id, bucket, window_start)
  do update set hits = b.hits + 1
  returning hits into v_hits;

  -- Opportunistic cleanup of expired windows (older than two days).
  delete from public.rate_limit_buckets where window_start < now() - interval '2 days';

  is_allowed := v_hits <= p_limit;
  remaining_hits := greatest(p_limit - v_hits, 0);
  retry_after := case
    when v_hits <= p_limit then 0
    else greatest(p_window_seconds - floor(extract(epoch from (now() - v_window)))::integer, 1)
  end;
  return next;
end;
$$;

revoke all on function public.consume_rate_limit(text, integer, integer) from public, anon;
grant execute on function public.consume_rate_limit(text, integer, integer) to authenticated;
