-- Checks the sync rules and limits as two readers. Stops at the first failure.
-- Run with supabase/test/run.sh (a throwaway local Postgres).
\set ON_ERROR_STOP on
insert into auth.users values ('00000000-0000-0000-0000-0000000000a1'), ('00000000-0000-0000-0000-0000000000b1');
-- Supabase gives signed-in readers these rights on public tables; the rules above decide what they may touch.
grant select, insert, update, delete on public.sync_rows to authenticated;
-- Small limits, so the test stays quick.
update public.sync_limits set per_row_bytes = 1000, per_reader_bytes = 3000;

create function pg_temp.as_user(u text) returns void language sql as $$ select set_config('request.jwt.claim.sub', u, false) $$;
create function pg_temp.expect(ok boolean, what text) returns void language plpgsql as $$
begin
  if not ok then raise exception 'FAILED: %', what; end if;
  raise notice 'ok: %', what;
end $$;
-- True when the statement is refused with a message containing `msg`.
create function pg_temp.refused(stmt text, msg text) returns boolean language plpgsql as $$
begin
  execute stmt;
  return false;
exception when others then
  return position(msg in sqlerrm) > 0;
end $$;
grant execute on function pg_temp.as_user(text), pg_temp.expect(boolean, text), pg_temp.refused(text, text) to authenticated;

set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');

insert into public.sync_rows (tbl, id, data, device) values ('books', 'b1', '{"title":"Oz"}', 'phone');
select pg_temp.expect((select bytes from public.sync_usage) = octet_length('{"title": "Oz"}'), 'a new row counts toward the reader''s space');

select pg_temp.expect(pg_temp.refused($$insert into public.sync_rows (tbl, id, data, device) values ('secrets', 'x', '{}', 'phone')$$, 'unknown table'),
  'a table the app does not have is refused');
select pg_temp.expect(pg_temp.refused($$insert into public.sync_rows (tbl, id, data, device) values ('books', repeat('x', 201), '{}', 'phone')$$, 'id too long'),
  'a very long id is refused');
select pg_temp.expect(pg_temp.refused(format($$insert into public.sync_rows (tbl, id, data, device) values ('texts', 'c1', %L, 'phone')$$, json_build_object('t', repeat('x', 1200))), 'larger than'),
  'a row over the per-row limit is refused');

-- Upserting the same row again replaces its size instead of adding it twice.
insert into public.sync_rows (tbl, id, data, device) values ('books', 'b1', '{"title":"Oz, again"}', 'phone')
  on conflict (user_id, tbl, id) do update set data = excluded.data;
select pg_temp.expect((select bytes from public.sync_usage) = octet_length('{"title": "Oz, again"}'), 'an upsert counts the new size once');

-- Fill up to the reader's space, then one more is refused.
insert into public.sync_rows (tbl, id, data, device) select 'texts', 'c' || i, json_build_object('t', repeat('x', 900)), 'phone' from generate_series(1, 3) i;
select pg_temp.expect(pg_temp.refused(format($$insert into public.sync_rows (tbl, id, data, device) values ('texts', 'c9', %L, 'phone')$$, json_build_object('t', repeat('x', 900))), 'sync space is full'),
  'past the reader''s space, a new row is refused');
-- Making a row smaller, or deleting a book's text, is always allowed and frees space.
update public.sync_rows set data = null, deleted = true where id = 'c1';
insert into public.sync_rows (tbl, id, data, device) values ('texts', 'c9', json_build_object('t', repeat('x', 900)), 'phone');
select pg_temp.expect(true, 'after removing one, there is room again');
delete from public.sync_rows where id = 'c2';
select pg_temp.expect((select bytes from public.sync_usage) = (select sum(octet_length(data::text)) from public.sync_rows where data is not null), 'the running total matches the rows kept');

-- Readers cannot change the limits or their own total.
select pg_temp.expect(pg_temp.refused($$update public.sync_limits set per_reader_bytes = 1e12$$, 'permission denied'), 'a reader cannot raise the limits');
select pg_temp.expect(pg_temp.refused($$update public.sync_usage set bytes = 0$$, 'permission denied'), 'a reader cannot reset their total');

-- The other reader sees nothing of the first, and has their own space.
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b1');
select pg_temp.expect((select count(*) from public.sync_rows) = 0, 'Ben sees none of Ana''s rows');
select pg_temp.expect((select count(*) from public.sync_usage) = 0, 'Ben sees none of Ana''s usage');
select pg_temp.expect(pg_temp.refused($$insert into public.sync_rows (user_id, tbl, id, data, device) values ('00000000-0000-0000-0000-0000000000a1', 'books', 'b2', '{}', 'phone')$$, 'row-level security'),
  'Ben cannot write a row as Ana');
insert into public.sync_rows (tbl, id, data, device) values ('books', 'b1', '{"title":"Ben''s"}', 'laptop');
select pg_temp.expect((select count(*) from public.sync_usage) = 1, 'Ben''s space is counted on its own');

reset role;
-- Deleting an account removes its rows and its total.
delete from auth.users where id = '00000000-0000-0000-0000-0000000000a1';
select pg_temp.expect((select count(*) from public.sync_rows where user_id = '00000000-0000-0000-0000-0000000000a1') = 0, 'deleting Ana removes her rows');
select pg_temp.expect((select count(*) from public.sync_usage where user_id = '00000000-0000-0000-0000-0000000000a1') = 0, 'and her usage');
