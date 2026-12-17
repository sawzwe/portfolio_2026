-- =============================================================
-- Life → Workout: Saw's own workout plans, his own exercises, and
-- a log of finished sessions.
--
-- The exercise library itself is a JSON file on the server
-- (server/data/exercises.json); plans point at it by id.
-- SERVER-ONLY like the other life tables: RLS on, no policies.
-- =============================================================

-- Exercises Saw adds himself (things the library doesn't have).
create table if not exists public.workout_exercises (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  muscles       text[] not null default '{}',
  equipment     text not null default 'body only',
  steps         text[] not null default '{}',
  video_url     text,
  created_at    timestamptz not null default now()
);
create unique index if not exists workout_exercises_name_idx on public.workout_exercises (lower(name));

-- A plan is a named list of exercises with sets, reps or time, and rest.
-- items: [{ ref, sets, reps?, seconds?, rest, note }]
--   ref = a library id (e.g. "Pullups") or "c:<uuid>" for one of his own exercises.
-- weekdays: 1 = Monday … 7 = Sunday (empty = any day).
create table if not exists public.workout_plans (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  weekdays    int[] not null default '{}',
  note        text not null default '',
  items       jsonb not null default '[]'::jsonb,
  sort        int not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- One row per finished (or ended early) session.
create table if not exists public.workout_sessions (
  id           uuid primary key default gen_random_uuid(),
  plan_id      uuid references public.workout_plans(id) on delete set null,
  plan_name    text not null default '',
  day          date not null,
  started_at   timestamptz,
  finished_at  timestamptz not null default now(),
  sets_done    int not null default 0,
  sets_total   int not null default 0
);
create index if not exists workout_sessions_day_idx on public.workout_sessions (day desc);

alter table public.workout_exercises enable row level security;
alter table public.workout_plans enable row level security;
alter table public.workout_sessions enable row level security;
-- Intentionally no policies: server (secret key) only.
