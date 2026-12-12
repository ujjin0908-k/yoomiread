-- YoomiRead sync: each reader's library rows (books, chapters and their text, notes, sessions, translations,
-- glossary, world links and events), one row per (table, id). Run once in the Supabase SQL editor.
-- Only the reader can read or write their own rows. Device settings (keys) are never sent.

create table if not exists public.sync_rows (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  tbl text not null,
  id text not null,
  data jsonb,
  deleted boolean not null default false,
  device text not null,
  updated_at timestamptz not null default clock_timestamp(),
  primary key (user_id, tbl, id)
);

create index if not exists sync_rows_user_updated on public.sync_rows (user_id, updated_at);

-- The server sets the time of every change, so devices with wrong clocks still sync in the right order.
create or replace function public.sync_rows_touch() returns trigger language plpgsql as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end $$;
drop trigger if exists sync_rows_touch on public.sync_rows;
create trigger sync_rows_touch before insert or update on public.sync_rows for each row execute function public.sync_rows_touch();

alter table public.sync_rows enable row level security;
drop policy if exists "own rows" on public.sync_rows;
create policy "own rows" on public.sync_rows for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- For the owner: how much each reader stores (Supabase's free plan has 500 MB in all).
create or replace view public.sync_size_by_reader with (security_invoker = true) as
select user_id, count(*) as rows, pg_size_pretty(sum(pg_column_size(data))) as size
from public.sync_rows group by user_id order by sum(pg_column_size(data)) desc;
revoke all on public.sync_size_by_reader from anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- Limits (2026-12-12), so one account cannot fill the database. Safe to run again.
-- - Only the app's own tables, with short ids.
-- - One row at most `per_row_bytes` (8 MB; the app keeps larger rows on the phone, see MAX_ROW_BYTES in src/sync.ts).
-- - Each reader at most `per_reader_bytes` in all. The owner changes the numbers here:
--     update public.sync_limits set per_reader_bytes = 500 * 1024 * 1024;
-- Sizes are counted as the row's JSON text. The running total per reader is kept in `sync_usage`.

create table if not exists public.sync_limits (
  id boolean primary key default true check (id),
  per_row_bytes bigint not null default 8 * 1024 * 1024,
  per_reader_bytes bigint not null default 300 * 1024 * 1024
);
insert into public.sync_limits default values on conflict do nothing;
alter table public.sync_limits enable row level security;
revoke all on public.sync_limits from anon, authenticated;

create table if not exists public.sync_usage (
  user_id uuid primary key references auth.users (id) on delete cascade,
  bytes bigint not null default 0
);
alter table public.sync_usage enable row level security;
drop policy if exists "own usage" on public.sync_usage;
create policy "own usage" on public.sync_usage for select using (auth.uid() = user_id);
revoke all on public.sync_usage from anon, authenticated;
grant select on public.sync_usage to authenticated;

-- Counts usage for readers who synced before the limits existed (adds nothing on a second run).
insert into public.sync_usage (user_id, bytes)
select user_id, coalesce(sum(octet_length(data::text)), 0) from public.sync_rows group by user_id
on conflict (user_id) do nothing;

create or replace function public.sync_rows_check() returns trigger language plpgsql security definer set search_path = public as $$
declare
  lim public.sync_limits;
  size_new bigint := coalesce(octet_length(new.data::text), 0);
  size_old bigint := 0;
  used bigint;
begin
  if new.tbl not in ('books', 'chapters', 'texts', 'notes', 'sessions', 'translations', 'glossary', 'worldLinks', 'worldEvents') then
    raise exception 'Sync refused: unknown table.';
  end if;
  if char_length(new.id) > 200 or char_length(new.device) > 100 then
    raise exception 'Sync refused: id too long.';
  end if;
  select * into lim from public.sync_limits where id;
  if size_new > lim.per_row_bytes then
    raise exception 'Sync refused: one item is larger than % MB (often a very large picture).', lim.per_row_bytes / 1048576;
  end if;
  if tg_op = 'INSERT' then
    -- An upsert fires this for a row that already exists too; then the UPDATE check that follows does the counting.
    perform 1 from public.sync_rows where user_id = new.user_id and tbl = new.tbl and id = new.id;
    if found then return new; end if;
  else
    size_old := coalesce(octet_length(old.data::text), 0);
  end if;
  insert into public.sync_usage (user_id) values (new.user_id) on conflict (user_id) do nothing;
  select bytes into used from public.sync_usage where user_id = new.user_id for update;
  if size_new > size_old and used + size_new - size_old > lim.per_reader_bytes then
    raise exception 'Your sync space is full (% MB). Turn off book text in sync, or delete books you no longer need.', lim.per_reader_bytes / 1048576;
  end if;
  update public.sync_usage set bytes = greatest(0, bytes + size_new - size_old) where user_id = new.user_id;
  return new;
end $$;
revoke all on function public.sync_rows_check() from public, anon, authenticated;
drop trigger if exists sync_rows_check on public.sync_rows;
create trigger sync_rows_check before insert or update on public.sync_rows for each row execute function public.sync_rows_check();

create or replace function public.sync_rows_forget() returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.sync_usage set bytes = greatest(0, bytes - coalesce(octet_length(old.data::text), 0)) where user_id = old.user_id;
  return old;
end $$;
revoke all on function public.sync_rows_forget() from public, anon, authenticated;
drop trigger if exists sync_rows_forget on public.sync_rows;
create trigger sync_rows_forget after delete on public.sync_rows for each row execute function public.sync_rows_forget();
