-- Named tracking links / QR codes (one per post, leaflet or machine sticker).
create table if not exists public.ai_links (
  id bigserial primary key, source text not null, medium text not null default '', campaign text not null,
  name text not null, page text default '', url text not null, created_at timestamptz not null default now(),
  unique (source, campaign));
alter table public.ai_links enable row level security;
drop policy if exists ai_links_admin on public.ai_links;
create policy ai_links_admin on public.ai_links for all to authenticated using (public.is_crm_admin()) with check (public.is_crm_admin());

-- Per-link (UTM / QR) comparison: which post, leaflet or machine sticker brings people, calls and leads.
create or replace function public.ai_links_stats(p_from timestamptz, p_to timestamptz)
returns table(source text, medium text, campaign text, name text, sessions int, visitors int, item_views int, contacts int, form_starts int, leads int, first_at timestamptz, last_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  perform public.ai_guard();
  return query
  with s as (
    select distinct on (e.session_id) e.session_id, e.visitor_id, lower(e.utm->>'utm_source') src, lower(coalesce(e.utm->>'utm_medium','')) med, e.utm->>'utm_campaign' camp
    from crm_events e
    where e.created_at >= p_from and e.created_at < p_to and nullif(e.utm->>'utm_campaign','') is not null
    order by e.session_id, e.created_at),
  ev as (
    select e.session_id,
      count(*) filter (where e.event = 'view_item') iv,
      count(*) filter (where e.event in ('click_phone','click_whatsapp','click_telegram','click_email')) ct,
      count(*) filter (where e.event = 'form_start') fs,
      count(*) filter (where e.event = 'lead_submit') ld,
      min(e.created_at) a, max(e.created_at) b
    from crm_events e join s on s.session_id = e.session_id
    where e.created_at >= p_from and e.created_at < p_to group by e.session_id)
  select s.src, s.med, s.camp, max(l.name), count(*)::int, count(distinct s.visitor_id)::int,
    coalesce(sum(ev.iv),0)::int, coalesce(sum(ev.ct),0)::int, coalesce(sum(ev.fs),0)::int, coalesce(sum(ev.ld),0)::int, min(ev.a), max(ev.b)
  from s left join ev on ev.session_id = s.session_id
  left join ai_links l on l.source = s.src and l.campaign = s.camp
  group by s.src, s.med, s.camp
  order by 10 desc, 8 desc, 5 desc;
end $$;
revoke all on function public.ai_links_stats(timestamptz, timestamptz) from public, anon;
grant execute on function public.ai_links_stats(timestamptz, timestamptz) to authenticated, service_role;
