-- Permanent readable numbers of visitors («Посетитель №3»), given out one report at a time,
-- so that two reports built at the same moment cannot give one visitor two numbers. Server only.
create or replace function public.ai_visitor_numbers(p_ids text[]) returns table (visitor_id text, no int)
language plpgsql set search_path = '' as $$
#variable_conflict use_column
declare last_no int;
begin
  perform pg_catalog.pg_advisory_xact_lock(720261222);
  select coalesce(max(substr(k, 5)::int), 0) into last_no from public.ai_private where k like 'vno:%';
  insert into public.ai_private (k, v)
  select 'vno:' || lpad((last_no + row_number() over (order by x.n))::text, 6, '0'), x.id
  from (select u.id, min(u.n) n from unnest(p_ids) with ordinality u(id, n) where u.id <> '' group by u.id) x
  where not exists (select 1 from public.ai_private a where a.k like 'vno:%' and a.v = x.id);
  return query select a.v, min(substr(a.k, 5)::int) from public.ai_private a where a.k like 'vno:%' and a.v = any(p_ids) group by a.v;
end $$;
revoke all on function public.ai_visitor_numbers(text[]) from public, anon, authenticated;
grant execute on function public.ai_visitor_numbers(text[]) to service_role;
