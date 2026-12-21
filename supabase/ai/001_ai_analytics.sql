-- Arahet AI Analytics v1 (Supabase project ASCRM). Reads crm_events (site tracker) and adds:
-- rules, visitor profiles + lead scoring, period stats, reports history, platform snapshots,
-- alert cooldowns, chat history, private config (service role only), cron jobs.
-- Facts come only from stored events. Nothing here invents data.

create table if not exists public.ai_rules(
  id int primary key default 1 check (id=1),
  rules jsonb not null,
  updated_at timestamptz not null default now());

insert into public.ai_rules(id,rules) values (1,'{
 "threshold":70,"cooldown_h":24,"window_d":30,"tz":"Asia/Yerevan",
 "weights":[
  {"k":"return","label":"Возвращался на сайт","w":10,"ev":[]},
  {"k":"item","label":"Смотрел карточки товаров","w":5,"ev":["view_item"]},
  {"k":"price","label":"Интерес к ценам/условиям","w":10,"ev":["price_view"],"pages":["sub","coffeesub","install","seg-"]},
  {"k":"compare","label":"Сравнивал модели","w":10,"ev":["compare_open","compare_add"]},
  {"k":"calc","label":"Пользовался калькулятором/подбором","w":15,"ev":["sub_calc","picker_done"]},
  {"k":"intent","label":"Аренда/покупка/КП/тест-драйв","w":10,"ev":["cta_request","kp_download","demo_click","add_to_cart"]},
  {"k":"contact","label":"Клик по контактам","w":15,"ev":["click_phone","click_whatsapp","click_telegram","click_email","messenger_menu"]},
  {"k":"form","label":"Начал заполнять форму","w":20,"ev":["form_start"]},
  {"k":"lead","label":"Отправил заявку (сервер подтвердил)","w":25,"ev":["lead_submit"]}
 ],
 "item_signals":{"view_item":1,"price_view":2,"compare_add":2,"cta_request":3,"kp_download":3,"demo_click":3},
 "stages":[["visit","Визит"],["item","Смотрел товары"],["terms","Изучал цены/условия"],["contact","Контактный клик"],["form","Начал форму"],["lead","Заявка"]],
 "segments":{"seg-office":"Офис","seg-cafe":"Кафе/ресторан","seg-hotel":"Отель","seg-vend":"Вендинг","seg-fuel":"АЗС","seg-inst":"Учреждение","seg-retail":"Ритейл","coffeesub":"Подписка на кофе","sub":"Подписка на кофемашину","install":"Установка у клиента"}
}') on conflict (id) do nothing;

create table if not exists public.ai_reports(
  id bigserial primary key, kind text not null check (kind in ('day','week','month','manual')),
  p_from date not null, p_to date not null, created_at timestamptz not null default now(),
  summary text, detail text, stats jsonb, sent_at timestamptz, error text);
create unique index if not exists ai_reports_period on public.ai_reports(kind,p_from) where kind<>'manual';

create table if not exists public.ai_platform_daily(
  day date not null, platform text not null, status text not null default 'ok',
  metrics jsonb, note text, fetched_at timestamptz not null default now(),
  primary key(day,platform));

create table if not exists public.ai_alerts(
  visitor_id text primary key, sent_at timestamptz not null, score int, ok boolean);

create table if not exists public.ai_chat(
  id bigserial primary key, created_at timestamptz not null default now(),
  channel text not null check (channel in ('telegram','admin')), question text not null,
  answer text, facts jsonb, status text not null default 'answered', answered_at timestamptz);

-- service-role only (no policies): cron token, telegram owner chat, pairing code, refreshed OAuth tokens
create table if not exists public.ai_private(k text primary key, v text not null, updated_at timestamptz default now());

alter table public.ai_rules enable row level security;
alter table public.ai_reports enable row level security;
alter table public.ai_platform_daily enable row level security;
alter table public.ai_alerts enable row level security;
alter table public.ai_chat enable row level security;
alter table public.ai_private enable row level security;
drop policy if exists ai_rules_admin on public.ai_rules;
create policy ai_rules_admin on public.ai_rules for all to authenticated using (is_crm_admin()) with check (is_crm_admin());
drop policy if exists ai_reports_admin on public.ai_reports;
create policy ai_reports_admin on public.ai_reports for select to authenticated using (is_crm_admin());
drop policy if exists ai_platform_admin on public.ai_platform_daily;
create policy ai_platform_admin on public.ai_platform_daily for all to authenticated using (is_crm_admin()) with check (is_crm_admin());
drop policy if exists ai_alerts_admin on public.ai_alerts;
create policy ai_alerts_admin on public.ai_alerts for select to authenticated using (is_crm_admin());
drop policy if exists ai_chat_admin on public.ai_chat;
create policy ai_chat_admin on public.ai_chat for select to authenticated using (is_crm_admin());

create index if not exists crm_events_vis_time on public.crm_events(visitor_id, created_at);
create index if not exists crm_events_time on public.crm_events(created_at);

-- only CRM admins or the service role (edge function, cron)
create or replace function public.ai_guard() returns void language plpgsql stable security definer set search_path=public as $$
begin
  if coalesce(auth.role(),'') = 'service_role' or session_user in ('postgres','supabase_admin') or is_crm_admin() then return; end if;
  raise exception 'not allowed' using errcode='42501';
end $$;

-- traffic source of a row: utm_source wins, else referrer host, else direct
create or replace function public.ai_src(u jsonb, ref text) returns text language sql immutable as $$
  select case
   when nullif(lower(u->>'utm_source'),'') is not null then lower(left(u->>'utm_source',40))
   when u ? 'gclid' then 'google-ads' when u ? 'fbclid' then 'facebook'
   when ref is null or ref='' then 'direct'
   when ref ~* '(^|\.)google\.' then 'google' when ref ~* 'yandex\.' then 'yandex' when ref ~* 'bing\.com' then 'bing'
   when ref ~* 'instagram\.com' then 'instagram' when ref ~* '(facebook\.com|fb\.com|m\.facebook)' then 'facebook'
   when ref ~* 'linkedin\.com|lnkd\.in' then 'linkedin' when ref ~* 'tiktok\.com' then 'tiktok'
   when ref ~* '(t\.me|telegram)' then 'telegram' when ref ~* 'chatgpt|perplexity|claude\.ai|gemini' then 'ai-chat'
   else 'referral:'||left(regexp_replace(ref,'^https?://(www\.)?([^/]+).*$','\2'),60) end $$;

-- one row per visitor active in [p_from,p_to): history up to p_to within window_d days
create or replace function public.ai_profiles(p_from timestamptz, p_to timestamptz, p_visitor text default null)
returns table(visitor_id text, consent boolean, first_seen timestamptz, last_seen timestamptz, sessions int, events int,
  active_s int, src_first text, src_last text, campaign text, device text, lang text, tz text, browser text, os text, screen text,
  pages int, last_page text, items jsonb, compares int, score int, reasons jsonb, segment text, interest text, stage text,
  lead boolean, contact boolean, exit_hint text, sids jsonb)
language plpgsql stable security definer set search_path=public as $$
#variable_conflict use_column
declare R jsonb; wnd interval;
begin
  perform ai_guard();
  select rules into R from ai_rules where id=1;
  wnd := make_interval(days => coalesce((R->>'window_d')::int,30));
  return query
  with act as (
    select distinct e.visitor_id v from crm_events e
    where e.created_at>=p_from and e.created_at<p_to and e.visitor_id is not null
      and (p_visitor is null or e.visitor_id=p_visitor)),
  ev as (
    select e.* from crm_events e join act on act.v=e.visitor_id
    where e.created_at<p_to and e.created_at>=p_from-wnd),
  w as (select x->>'k' k, x->>'label' label, (x->>'w')::int wt,
          array(select jsonb_array_elements_text(coalesce(x->'ev','[]'))) evs,
          array(select jsonb_array_elements_text(coalesce(x->'pages','[]'))) pgs
        from jsonb_array_elements(R->'weights') x),
  agg as (
    select ev.visitor_id v, min(ev.created_at) f, max(ev.created_at) l, count(distinct ev.session_id)::int s, count(*)::int n,
      coalesce(sum(case when ev.event='page_time' then least(coalesce((ev.props->>'ms')::numeric,0),600000) end),0)/1000 a,
      count(distinct ev.page) filter (where ev.event='page_view_spa')::int pg,
      count(*) filter (where ev.event in ('compare_open','compare_add'))::int cmp,
      bool_or(ev.event='lead_submit') ld,
      bool_or(ev.event in ('click_phone','click_whatsapp','click_telegram','click_email','messenger_menu')) ct
    from ev group by 1),
  sc as (
    select a.v, least(100, coalesce(sum(w.wt),0))::int score,
      coalesce(jsonb_agg(jsonb_build_object('label',w.label,'w',w.wt)) filter (where w.k is not null),'[]') reasons
    from agg a left join w on (
      (w.k='return' and a.s>1 and a.v not like 's-%')
      or exists(select 1 from ev where ev.visitor_id=a.v and (ev.event = any(w.evs)
         or (ev.event='page_view_spa' and exists(select 1 from unnest(w.pgs) p where ev.page=p or (right(p,1)='-' and ev.page like p||'%'))))))
    group by a.v),
  it as (
    select v, jsonb_agg(jsonb_build_object('id',item_id,'name',nm,'pts',pts,'views',vw) order by pts desc) items,
      (array_agg(nm order by pts desc))[1] top, max(pts) best,
      (array_agg(nm order by pts desc))[2] nm2, (array_agg(pts order by pts desc))[2] spts
    from (select ev.visitor_id v, ev.item_id, max(ev.item_name) nm,
            sum(coalesce((R->'item_signals'->>ev.event)::int,0))::int pts, count(*) filter (where ev.event='view_item')::int vw
          from ev where ev.item_id is not null group by 1,2) q
    group by v),
  fs as (select distinct on (ev.visitor_id) ev.visitor_id v, ev.utm, ev.referrer, ev.props p, ev.device, ev.lang
         from ev order by ev.visitor_id, ev.created_at, (ev.event<>'session_start')),
  ls as (select distinct on (ev.visitor_id) ev.visitor_id v, ev.utm, ev.referrer, ev.session_id sid
         from ev where ev.event='session_start' order by ev.visitor_id, ev.created_at desc),
  env as (select distinct on (ev.visitor_id) ev.visitor_id v, ev.props p, ev.device, ev.lang
         from ev where ev.event='session_start' and ev.props ? 'tz' order by ev.visitor_id, ev.created_at desc),
  lp as (select distinct on (ev.visitor_id) ev.visitor_id v, ev.page from ev where ev.event='page_view_spa' order by ev.visitor_id, ev.created_at desc),
  lastsess as (select distinct on (ev.visitor_id) ev.visitor_id v, ev.session_id sid from ev order by ev.visitor_id, ev.created_at desc),
  hint as (select l.v, case
      when bool_or(ev.event='lead_submit') then null
      when bool_or(ev.event='js_error') then 'В последнем визите была ошибка JavaScript'
      when bool_or(ev.event='form_abandon') then 'Начал форму и не отправил (поле: '||coalesce(max(ev.props->>'last_field'),'?')||')'
      when bool_or(ev.event='search' and (ev.props->>'results')='0') then 'Поиск без результатов'
      when count(*) filter (where ev.event='page_view_spa')<=1 and coalesce(sum(case when ev.event='page_time' then (ev.props->>'ms')::numeric end),0)<10000 then 'Быстрый уход: одна страница и меньше 10 секунд'
      when bool_or(ev.event='exit_popup_show') then 'Показан попап ухода'
      else null end h
    from lastsess l join ev on ev.visitor_id=l.v and ev.session_id=l.sid group by l.v),
  seg as (select ev.visitor_id v, string_agg(distinct R->'segments'->>ev.page, ', ') s
          from ev where ev.event='page_view_spa' and R->'segments' ? ev.page group by 1),
  pk as (select distinct on (ev.visitor_id) ev.visitor_id v, split_part(ev.props->>'answers',' | ',1) a
         from ev where ev.event='picker_done' order by ev.visitor_id, ev.created_at desc),
  sids as (select ev.visitor_id v, jsonb_agg(distinct ev.session_id) j from ev group by 1)
  select a.v, a.v not like 's-%', a.f, a.l, a.s, a.n, a.a::int,
    ai_src(fs.utm, fs.referrer), ai_src(ls.utm, ls.referrer), coalesce(ls.utm->>'utm_campaign', fs.utm->>'utm_campaign'),
    coalesce(env.device, fs.device), coalesce(env.lang, fs.lang), env.p->>'tz', env.p->>'br', env.p->>'os', env.p->>'scr',
    a.pg, lp.page, coalesce(it.items,'[]'), a.cmp, sc.score, sc.reasons,
    nullif(concat_ws('; ', nullif(seg.s,''), case when pk.a is not null and pk.a<>'' then 'подбор: '||pk.a end),''),
    case when coalesce(it.best,0)<3 then 'мало данных' when it.spts=it.best then it.top||' / '||it.nm2 else it.top end,
    case when a.ld then 'Заявка'
         when exists(select 1 from ev where ev.visitor_id=a.v and ev.event='form_start') then 'Начал форму'
         when a.ct then 'Контактный клик'
         when exists(select 1 from ev where ev.visitor_id=a.v and ev.event in ('price_view','compare_open','compare_add','sub_calc','picker_done','cta_request','kp_download')) then 'Изучал цены/условия'
         when exists(select 1 from ev where ev.visitor_id=a.v and ev.event='view_item') then 'Смотрел товары'
         else 'Визит' end,
    a.ld, a.ct, hint.h, sids.j
  from agg a join sc on sc.v=a.v left join it on it.v=a.v left join fs on fs.v=a.v left join ls on ls.v=a.v
    left join env on env.v=a.v left join lp on lp.v=a.v left join hint on hint.v=a.v left join seg on seg.v=a.v
    left join pk on pk.v=a.v left join sids on sids.v=a.v;
end $$;

-- full action history of one visitor (admin card / Telegram /v command)
create or replace function public.ai_visitor_events(p_visitor text, p_limit int default 500)
returns table(created_at timestamptz, session_id text, event text, page text, item_name text, props jsonb, src text)
language plpgsql stable security definer set search_path=public as $$
#variable_conflict use_column
begin perform ai_guard();
 return query select e.created_at, e.session_id, e.event, e.page, e.item_name, e.props, ai_src(e.utm,e.referrer)
  from crm_events e where e.visitor_id=p_visitor order by e.created_at desc limit least(p_limit,5000);
end $$;

-- aggregated facts for a period (Yerevan dates handled by caller)
create or replace function public.ai_period_stats(p_from timestamptz, p_to timestamptz)
returns jsonb language plpgsql stable security definer set search_path=public as $$
declare R jsonb; res jsonb; len interval := p_to-p_from;
begin
 perform ai_guard();
 select rules into R from ai_rules where id=1;
 with e as (select * from crm_events where created_at>=p_from and created_at<p_to),
 pe as (select * from crm_events where created_at>=p_from-len and created_at<p_from),
 s as (select distinct on (session_id) session_id, visitor_id, ai_src(utm,referrer) src, utm->>'utm_campaign' camp, utm->>'utm_content' cont, device, lang, props
       from e where event='session_start' order by session_id, created_at),
 pr as (select * from ai_profiles(p_from,p_to))
 select jsonb_build_object(
  'from',p_from,'to',p_to,
  'sessions',(select count(distinct session_id) from e),
  'visitors',(select count(distinct visitor_id) from e),
  'visitors_consent',(select count(distinct visitor_id) from e where visitor_id not like 's-%'),
  'returning',(select count(*) from pr where sessions>1 and consent),
  'events',(select count(*) from e),
  'prev',jsonb_build_object('sessions',(select count(distinct session_id) from pe),'leads',(select count(*) from pe where event='lead_submit'),
        'item_views',(select count(*) from pe where event='view_item'),'contacts',(select count(*) from pe where event in ('click_phone','click_whatsapp','click_telegram','click_email'))),
  'leads',(select count(*) from e where event='lead_submit'),
  'leads_crm',(select count(*) from crm_leads where created_at>=p_from and created_at<p_to),
  'form_starts',(select count(*) from e where event='form_start'),
  'contacts',(select count(*) from e where event in ('click_phone','click_whatsapp','click_telegram','click_email')),
  'contacts_by',(select coalesce(jsonb_object_agg(event,c),'{}') from (select event,count(*) c from e where event like 'click_%' and event<>'click' group by 1) q),
  'item_views',(select count(*) from e where event='view_item'),
  'sources',(select coalesce(jsonb_agg(jsonb_build_object('k',src,'n',n) order by n desc),'[]') from (select src,count(*) n from s group by 1 order by 2 desc limit 15) q),
  'campaigns',(select coalesce(jsonb_agg(jsonb_build_object('k',k,'n',n) order by n desc),'[]') from (select src||' / '||camp||coalesce(' / '||cont,'') k,count(*) n from s where camp is not null group by 1 order by 2 desc limit 15) q),
  'devices',(select coalesce(jsonb_object_agg(coalesce(device,'?'),n),'{}') from (select device,count(*) n from s group by 1) q),
  'langs',(select coalesce(jsonb_object_agg(coalesce(lang,'?'),n),'{}') from (select lang,count(*) n from s group by 1) q),
  'tz',(select coalesce(jsonb_agg(jsonb_build_object('k',k,'n',n) order by n desc),'[]') from (select props->>'tz' k,count(*) n from s where props ? 'tz' group by 1 order by 2 desc limit 10) q),
  'browsers',(select coalesce(jsonb_agg(jsonb_build_object('k',k,'n',n) order by n desc),'[]') from (select coalesce(props->>'br','?')||' / '||coalesce(props->>'os','?') k,count(*) n from s where props ? 'br' group by 1 order by 2 desc limit 10) q),
  'pages',(select coalesce(jsonb_agg(jsonb_build_object('k',page,'views',v,'sec',sec) order by v desc),'[]') from (
      select page, count(*) filter (where event='page_view_spa') v,
        round(avg(nullif(least((props->>'ms')::numeric,600000),0)) filter (where event='page_time')/1000) sec
      from e where event in ('page_view_spa','page_time') group by 1 having count(*) filter (where event='page_view_spa')>0 order by 2 desc limit 20) q),
  'items',(select coalesce(jsonb_agg(jsonb_build_object('k',nm,'id',item_id,'views',v,'price',pv,'cmp',c) order by v desc),'[]') from (
      select item_id, max(item_name) nm, count(*) filter (where event='view_item') v, count(*) filter (where event='price_view') pv, count(*) filter (where event='compare_add') c
      from e where item_id is not null group by 1 order by 3 desc limit 15) q),
  'exits',(select coalesce(jsonb_agg(jsonb_build_object('k',page,'n',n) order by n desc),'[]') from (
      select page, count(*) n from (select distinct on (session_id) session_id, page from e where event='page_view_spa' order by session_id, created_at desc) x
      where session_id not in (select session_id from e where event='lead_submit') group by 1 order by 2 desc limit 10) q),
  'scroll',(select coalesce(jsonb_object_agg(d,n),'{}') from (select props->>'depth' d, count(*) n from e where event='scroll_depth' group by 1) q),
  'form_abandon',(select coalesce(jsonb_agg(jsonb_build_object('form',f,'field',fl,'n',n) order by n desc),'[]') from (select props->>'form' f, props->>'last_field' fl, count(*) n from e where event='form_abandon' group by 1,2 order by 3 desc limit 10) q),
  'errors',(select coalesce(jsonb_agg(jsonb_build_object('msg',m,'src',sr,'n',n) order by n desc),'[]') from (select left(props->>'message',160) m, left(props->>'source',120) sr, count(*) n from e where event='js_error' group by 1,2 order by 3 desc limit 10) q),
  'vitals',(select coalesce(jsonb_object_agg(m,p75),'{}') from (select props->>'metric' m, round(percentile_cont(0.75) within group (order by (props->>'value')::numeric)::numeric,2) p75 from e where event='web_vitals' and props->>'value' ~ '^[0-9.]+$' group by 1) q),
  'uptime',(select jsonb_build_object('checks',count(*),'fail',count(*) filter (where not ok),'avg_ms',round(avg(ms))) from crm_uptime where checked_at>=p_from and checked_at<p_to),
  'funnel',(select coalesce(jsonb_object_agg(stage,n),'{}') from (select stage,count(*) n from pr group by 1) q),
  'segments',(select coalesce(jsonb_object_agg(coalesce(segment,'не выбран'),n),'{}') from (select segment,count(*) n from pr group by 1) q),
  'interest',(select coalesce(jsonb_agg(jsonb_build_object('k',interest,'n',n) order by n desc),'[]') from (select interest,count(*) n from pr where interest<>'мало данных' group by 1 order by 2 desc limit 10) q),
  'hot',(select coalesce(jsonb_agg(to_jsonb(pr.*) order by score desc),'[]') from (select * from pr where score>=(R->>'threshold')::int order by score desc limit 20) pr),
  'lost',(select coalesce(jsonb_agg(to_jsonb(pr.*) order by score desc),'[]') from (select * from pr where not lead and score>=40 order by score desc limit 15) pr),
  'scores',(select jsonb_build_object('n',count(*),'avg',round(avg(score)),'hot',count(*) filter (where score>=(R->>'threshold')::int),'b0_29',count(*) filter (where score<30),'b30_69',count(*) filter (where score between 30 and 69)) from pr),
  'filters',(select coalesce(jsonb_agg(jsonb_build_object('k',k,'n',n) order by n desc),'[]') from (select coalesce(props->>'group','')||': '||coalesce(props->>'value','') k,count(*) n from e where event='filter' group by 1 order by 2 desc limit 10) q),
  'search_empty',(select count(*) from e where event='search' and props->>'results'='0'),
  'clicks',(select coalesce(jsonb_agg(jsonb_build_object('k',k,'n',n) order by n desc),'[]') from (select left(props->>'label',50) k,count(*) n from e where event='click' group by 1 order by 2 desc limit 15) q)
 ) into res;
 return res;
end $$;

-- daily series for charts and anomaly checks (Yerevan days)
create or replace function public.ai_daily(p_days int default 30)
returns table(day date, sessions int, visitors int, item_views int, contacts int, leads int, errors int, form_starts int)
language plpgsql stable security definer set search_path=public as $$
#variable_conflict use_column
begin perform ai_guard();
 return query select (created_at at time zone 'Asia/Yerevan')::date d, count(distinct session_id)::int, count(distinct visitor_id)::int,
   count(*) filter (where event='view_item')::int, count(*) filter (where event in ('click_phone','click_whatsapp','click_telegram','click_email'))::int,
   count(*) filter (where event='lead_submit')::int, count(*) filter (where event='js_error')::int, count(*) filter (where event='form_start')::int
 from crm_events where created_at >= (date_trunc('day', now() at time zone 'Asia/Yerevan') - make_interval(days=>p_days-1)) at time zone 'Asia/Yerevan'
 group by 1 order by 1;
end $$;

-- visitors that crossed the threshold recently and are out of cooldown
create or replace function public.ai_alert_candidates(p_minutes int default 15)
returns setof jsonb language plpgsql stable security definer set search_path=public as $$
declare R jsonb;
begin perform ai_guard();
 select rules into R from ai_rules where id=1;
 return query select to_jsonb(p.*) from ai_profiles(now()-make_interval(mins=>p_minutes), now()) p
  where p.score >= (R->>'threshold')::int
    and not exists(select 1 from ai_alerts a where a.visitor_id=p.visitor_id and a.ok and a.sent_at > now()-make_interval(hours=>(R->>'cooldown_h')::int));
end $$;

revoke all on function public.ai_profiles(timestamptz,timestamptz,text), public.ai_visitor_events(text,int), public.ai_period_stats(timestamptz,timestamptz),
  public.ai_daily(int), public.ai_alert_candidates(int) from public, anon;
grant execute on function public.ai_profiles(timestamptz,timestamptz,text), public.ai_visitor_events(text,int), public.ai_period_stats(timestamptz,timestamptz),
  public.ai_daily(int), public.ai_alert_candidates(int) to authenticated, service_role;

-- cron: call the edge function with a private token. Token lives only in ai_private.
insert into public.ai_private(k,v) values ('cron_token', encode(gen_random_bytes(24),'hex')) on conflict (k) do nothing;
create or replace function public.ai_call(task text) returns void language plpgsql security definer set search_path=public as $$
declare tok text;
begin
  select v into tok from ai_private where k='cron_token';
  perform net.http_post(url:='https://gjpzofjgrmqxtsppjdpo.supabase.co/functions/v1/ai-analyst/cron?task='||task,
    headers:=jsonb_build_object('Content-Type','application/json','x-ai-token',tok), body:='{}'::jsonb, timeout_milliseconds:=60000);
end $$;
revoke all on function public.ai_call(text) from public, anon, authenticated;
-- hot-visitor check runs in SQL every minute and only calls the function when there is someone to report
create or replace function public.ai_alert_tick() returns void language plpgsql security definer set search_path=public as $$
begin
  if exists(select 1 from ai_private where k='tg_owner_chat') and exists(select 1 from ai_alert_candidates(15)) then perform ai_call('alerts'); end if;
end $$;
revoke all on function public.ai_alert_tick() from public, anon, authenticated;

select cron.unschedule(jobid) from cron.job where jobname in ('ai_alerts','ai_collect','ai_reports');
select cron.schedule('ai_alerts','* * * * *','select public.ai_alert_tick()');
select cron.schedule('ai_collect','30 6 * * *','select public.ai_call(''collect'')');   -- 10:30 Yerevan (UTC+4, no DST)
select cron.schedule('ai_reports','0 7 * * *','select public.ai_call(''reports'')');   -- 11:00 Yerevan
