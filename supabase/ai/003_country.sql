-- Visitor's country for the bot and the panel.
-- The hosting network adds the country (two letters) to each request; the IP address itself is never stored.
-- Recorded only for visitors who accepted analytics cookies: without consent visitor_id starts with 's-'.
alter table public.crm_events add column if not exists country text;

create or replace function public.crm_event_country() returns trigger
language plpgsql set search_path = '' as $$
declare c text;
begin
  new.country := null; -- the browser cannot supply this value itself
  if new.visitor_id is not null and new.visitor_id not like 's-%' then
    begin
      c := upper(nullif(current_setting('request.headers', true), '')::json ->> 'cf-ipcountry');
      if c ~ '^[A-Z]{2}$' and c <> 'XX' then new.country := c; end if;
    exception when others then null; -- a visit must be saved even if the country is unknown
    end;
  end if;
  return new;
end $$;

create or replace trigger crm_event_country before insert on public.crm_events for each row execute function public.crm_event_country();

create index if not exists crm_events_country_idx on public.crm_events (visitor_id, created_at desc) where country is not null;

-- Latest known country of each listed visitor. Server only.
create or replace function public.ai_visitor_country(p_ids text[]) returns table (visitor_id text, country text)
language sql stable set search_path = '' as $$
  select distinct on (e.visitor_id) e.visitor_id, e.country from public.crm_events e
  where e.visitor_id = any(p_ids) and e.country is not null order by e.visitor_id, e.created_at desc
$$;
revoke all on function public.ai_visitor_country(text[]) from public, anon, authenticated;
grant execute on function public.ai_visitor_country(text[]) to service_role;
