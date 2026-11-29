-- Kocek alert inbox. Run once in Supabase: SQL Editor -> New query -> paste -> Run.
-- Bank alerts (from Gmail or an iPhone Shortcut) are dropped here; the app picks them up and saves them.
-- Each phone has its own long random "inbox key"; without it nobody can read or write that inbox.

create table if not exists public.kocek_alerts (
  id          bigint generated always as identity primary key,
  inbox_key   text not null,
  source      text not null default 'email',
  raw         text not null,
  received_at timestamptz not null default now(),
  created_at  timestamptz not null default now(),
  dedupe      text not null,
  unique (inbox_key, dedupe)
);
create index if not exists kocek_alerts_key_id on public.kocek_alerts (inbox_key, id);

-- Lock the table: no direct access, only through the functions below.
alter table public.kocek_alerts enable row level security;
revoke all on public.kocek_alerts from anon, authenticated;

create or replace function public.kocek_push(p_key text, p_raw text, p_source text default 'email',
                                             p_at timestamptz default null, p_dedupe text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_key is null or length(p_key) < 24 then raise exception 'invalid inbox key'; end if;
  if p_raw is null or length(trim(p_raw)) = 0 then return; end if;
  insert into kocek_alerts (inbox_key, source, raw, received_at, dedupe)
  values (p_key, left(coalesce(p_source, 'email'), 20), left(p_raw, 4000), coalesce(p_at, now()),
          coalesce(p_dedupe, md5(p_raw || date_trunc('minute', coalesce(p_at, now()))::text)))
  on conflict (inbox_key, dedupe) do nothing;
end $$;

create or replace function public.kocek_pull(p_key text, p_after bigint default 0)
returns table (id bigint, source text, raw text, received_at timestamptz)
language sql security definer set search_path = public as $$
  select a.id, a.source, a.raw, a.received_at from kocek_alerts a
  where length(p_key) >= 24 and a.inbox_key = p_key and a.id > coalesce(p_after, 0)
  order by a.id limit 200
$$;

-- The app calls this after saving, so the server doesn't keep your bank alerts.
create or replace function public.kocek_ack(p_key text, p_upto bigint)
returns void language sql security definer set search_path = public as $$
  delete from kocek_alerts where length(p_key) >= 24 and inbox_key = p_key and id <= p_upto
$$;

revoke all on function public.kocek_push(text, text, text, timestamptz, text) from public;
revoke all on function public.kocek_pull(text, bigint) from public;
revoke all on function public.kocek_ack(text, bigint) from public;
grant execute on function public.kocek_push(text, text, text, timestamptz, text) to anon;
grant execute on function public.kocek_pull(text, bigint) to anon;
grant execute on function public.kocek_ack(text, bigint) to anon;
