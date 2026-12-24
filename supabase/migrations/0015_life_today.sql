-- =============================================================
-- Life app: points, the daily streak, one-off tasks and wants.
-- Safe to run more than once.
--
-- Points are never stored: they are worked out from what was logged
-- (shared/today.ts), so ticking something off for yesterday counts too.
--
-- SERVER-ONLY like the other Life tables: RLS on, no policies.
-- =============================================================

-- ---------- HABITS ----------
-- What one tick is worth, and on which weekdays it's planned (1 = Monday ... 7 = Sunday, empty = every day).
alter table public.habits add column if not exists points int not null default 2;
alter table public.habits add column if not exists weekdays int[] not null default '{}';
do $$ begin
  alter table public.habits add constraint habits_points_check check (points between 0 and 100);
exception when duplicate_object then null; end $$;

-- A habit done twice a day only has a count. This says the one tick was the evening's, not the morning's.
alter table public.habit_logs add column if not exists evening_only boolean not null default false;

update public.habits set points = 50 where lower(name) = 'workout' and points = 2;
insert into public.habits (name, icon, target_per_day, points, weekdays, sort) values
  ('Run', 'footprints', 1, 50, '{2,4,6}', 6),
  ('Apply to jobs', 'briefcase', 2, 10, '{}', 7)
on conflict do nothing;

-- ---------- TASKS ----------
-- One-off things for a day. One that isn't done stays on Today until it is.
create table if not exists public.life_tasks (
  id          uuid primary key default gen_random_uuid(),
  title       text not null check (length(title) between 1 and 120),
  day         date not null,
  done_on     date,
  created_at  timestamptz not null default now()
);
create index if not exists life_tasks_open_idx on public.life_tasks (day) where done_on is null;
create index if not exists life_tasks_done_idx on public.life_tasks (done_on) where done_on is not null;
alter table public.life_tasks enable row level security;

-- ---------- WANTS ----------
-- Things to spend points on. 1 point = 1 baht. costs_money = false is a treat that is only paid in points.
create table if not exists public.life_wants (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (length(name) between 1 and 80),
  price         int not null check (price between 1 and 1000000),
  costs_money   boolean not null default true,
  bought_on     date,
  points_spent  int,
  created_at    timestamptz not null default now()
);
alter table public.life_wants enable row level security;
-- Intentionally no policies: server (secret key) only.
