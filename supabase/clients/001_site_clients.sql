-- Клиенты сайта, вошедшие через Telegram-бота. Это НЕ пользователи Supabase Auth и не админы CRM:
-- у них нет токена к базе, вся работа идёт через edge-функцию site-auth.
create table if not exists public.crm_clients (
  id uuid primary key default gen_random_uuid(),
  tg_id bigint not null unique,
  username text, name text, phone text,
  lang text not null default 'ru',
  news boolean not null default false,
  created_at timestamptz not null default now(),
  last_login_at timestamptz not null default now()
);
create table if not exists public.crm_client_sessions (
  h text primary key,                       -- sha256 секрета, который хранится только в браузере клиента
  client_id uuid not null references public.crm_clients(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '180 days'
);
create index if not exists crm_client_sessions_client on public.crm_client_sessions(client_id);
alter table public.crm_clients enable row level security;
alter table public.crm_client_sessions enable row level security;
revoke all on public.crm_clients, public.crm_client_sessions from anon, authenticated;
grant select on public.crm_clients to authenticated;
grant all on public.crm_clients, public.crm_client_sessions to service_role;
create policy clients_admin_select on public.crm_clients for select to authenticated using (is_crm_admin());
