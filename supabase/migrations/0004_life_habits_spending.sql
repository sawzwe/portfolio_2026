-- =============================================================
-- Private "life" tools: daily habits (streaks) and a spending log.
--
-- SERVER-ONLY, like the inbox tables: RLS is on and there are no
-- policies, so the browser (publishable key) can never read them.
-- The Nuxt server reaches them with the secret key, behind the admin
-- check (server/utils/admin-auth.ts) or the /mcp/inbox secret.
--
-- Days are calendar days in Asia/Bangkok, worked out by the server.
-- =============================================================

-- ---------- HABITS ----------
create table if not exists public.habits (
  id             uuid primary key default gen_random_uuid(),
  name           text not null,
  emoji          text not null default '',
  -- How many times a day counts as done (e.g. brush teeth = 2).
  target_per_day int  not null default 1 check (target_per_day between 1 and 10),
  active         boolean not null default true,
  sort           int  not null default 0,
  created_at     timestamptz not null default now()
);
create unique index if not exists habits_name_idx on public.habits (lower(name));

-- One row per habit per day. Done when count >= the habit's target_per_day.
create table if not exists public.habit_logs (
  habit_id    uuid not null references public.habits(id) on delete cascade,
  day         date not null,
  count       int  not null default 1 check (count between 0 and 10),
  updated_at  timestamptz not null default now(),
  primary key (habit_id, day)
);
create index if not exists habit_logs_day_idx on public.habit_logs (day desc);

alter table public.habits enable row level security;
alter table public.habit_logs enable row level security;
-- Intentionally no policies: server (secret key) only.

-- ---------- SPENDING ----------
create table if not exists public.expenses (
  id          uuid primary key default gen_random_uuid(),
  spent_on    date not null,
  amount      numeric(12, 2) not null check (amount > 0),
  currency    text not null default 'THB',
  -- Food, Groceries, Transport, ... (list kept in server/utils/life-db.ts)
  category    text not null default 'Other',
  -- true = need, false = want
  need        boolean not null default true,
  note        text not null default '',
  created_at  timestamptz not null default now()
);
create index if not exists expenses_spent_on_idx on public.expenses (spent_on desc);

alter table public.expenses enable row level security;
-- Intentionally no policies: server (secret key) only.
