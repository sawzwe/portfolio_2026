-- =============================================================
-- Life app: goals for the year, and the numbers that show he's getting stronger.
-- Safe to run more than once. The first goals only go in while the table is empty.
--
-- SERVER-ONLY like the other Life tables: RLS on, no policies.
-- =============================================================

-- ---------- GOALS ----------
-- slot 1-8 = on the chart, null = waiting in Later. steps = five of {title, short, due, done_on}, done in order.
create table if not exists public.life_goals (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(name) between 1 and 24),
  grp         text not null check (grp in ('Body', 'Create', 'Learn')),
  art         text not null default 'star',
  slot        int check (slot between 1 and 8),
  after_id    uuid references public.life_goals (id) on delete set null,
  after_step  int check (after_step between 1 and 5),
  steps       jsonb not null check (jsonb_typeof(steps) = 'array' and jsonb_array_length(steps) = 5),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index if not exists life_goals_slot_idx on public.life_goals (slot) where slot is not null;
create unique index if not exists life_goals_name_idx on public.life_goals (lower(name));
alter table public.life_goals enable row level security;

-- ---------- GAINS ----------
-- unit: km, time (value in seconds), reps, s, kg or ''. plan = [{day, value}], only used to look ahead.
create table if not exists public.life_gains (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (length(name) between 1 and 40),
  unit          text not null default '' check (unit in ('km', 'time', 'reps', 's', 'kg', '')),
  lower_better  boolean not null default false,
  plan          jsonb not null default '[]',
  weight        boolean not null default false, -- reads the body log instead of its own logs
  sort          int not null default 100,
  created_at    timestamptz not null default now()
);
create unique index if not exists life_gains_name_idx on public.life_gains (lower(name));
alter table public.life_gains enable row level security;

create table if not exists public.life_gain_logs (
  gain_id     uuid not null references public.life_gains (id) on delete cascade,
  day         date not null,
  value       numeric not null check (value >= 0),
  updated_at  timestamptz not null default now(),
  primary key (gain_id, day)
);
alter table public.life_gain_logs enable row level security;

-- ---------- WHAT HE CAN ALREADY DO ----------
create table if not exists public.life_goal_settings (
  id          int primary key default 1 check (id = 1),
  skills      text[] not null default '{}',
  updated_at  timestamptz not null default now()
);
alter table public.life_goal_settings enable row level security;
-- Intentionally no policies: server (secret key) only.

-- ---------- THE FIRST GOALS ----------
do $$
declare
  s jsonb;
  g record;
begin
  if exists (select 1 from public.life_goals) then return; end if;
  for g in select * from (values
    ('Half marathon', 'Body', 'run', 1, array['Finish the half under 3 hours|Race day|2027-01-10', '5 km under 33 minutes|5 km in 33|2027-04-30', '5 km under 30 minutes|5 km in 30|2027-07-31', 'A half under 2:30|Half in 2:30|2027-10-31', 'Finish a full marathon|Full 42 km|2027-12-31']),
    ('Handstand', 'Body', 'hand', 2, array['Wall hold for 60 seconds|60 s on wall|2027-02-28', 'Chest to wall for 45 seconds|Chest to wall|2027-04-30', 'Kick up, hold 5 seconds|5 s free|2027-06-30', 'Hold 15 seconds|15 s free|2027-09-30', 'Hold 30 seconds|30 s free|2027-12-31']),
    ('Nicer body', 'Body', 'body', 3, array['First photo, same spot and light|First photo|2027-01-31', '3 workouts a week for 8 weeks|8 weeks|2027-03-31', '10 clean pull-ups|10 pull-ups|2027-06-30', 'Halfway photo|Halfway|2027-07-31', 'Final photo|Final photo|2027-12-31']),
    ('Backflip', 'Body', 'flip', 4, array['Find a gym with a coach|Find a coach|2027-05-31', 'Tuck jump drills|Tuck jumps|2027-06-30', 'Into a foam pit|Foam pit|2027-08-31', 'On a mat with a spotter|With spotter|2027-10-31', 'Alone on a mat|Alone|2027-12-31']),
    ('Video editing', 'Create', 'edit', 5, array['Finish 1 edit|1 edit|2027-01-31', 'Learn captions, sound, pacing|Basics|2027-03-31', '6 edits|6 edits|2027-05-31', '12 edits|12 edits|2027-08-31', '24 edits|24 edits|2027-12-31']),
    ('My channel', 'Create', 'channel', 6, array['Pick one platform|Platform|2027-02-28', '12 posts|12 posts|2027-04-30', '4 streams, a clip from each|4 streams|2027-07-31', 'Choose what it''s about|The topic|2027-08-31', '50 people in your community|50 people|2027-12-31']),
    ('Guitar', 'Create', 'guitar', 7, array['Clean chord changes in time|Chords|2027-02-28', '1 song from start to end|1 song|2027-04-30', '3 songs|3 songs|2027-07-31', 'Play for a friend|For a friend|2027-09-30', '5 songs|5 songs|2027-12-31']),
    ('Learn AI', 'Learn', 'ai', 8, array['Explain how a model works|Explain it|2027-02-28', 'Build 1 small AI tool|1 tool|2027-04-30', 'Finish 1 course|1 course|2027-06-30', 'Build 3 AI tools|3 tools|2027-09-30', 'Teach it in a talk or video|Teach it|2027-12-31']),
    ('Bouldering', 'Body', 'climb', null, null), ('Badminton', 'Body', 'badminton', null, null), ('Football', 'Body', 'football', null, null), ('Sprinting', 'Body', 'sprint', null, null)
  ) as v (name, grp, art, slot, steps)
  loop
    select jsonb_agg(jsonb_build_object('title', split_part(x, '|', 1), 'short', split_part(x, '|', 2), 'due', split_part(x, '|', 3), 'done_on', null) order by n) into s
      from unnest(coalesce(g.steps, array['Step 1|Step 1|2027-02-28', 'Step 2|Step 2|2027-04-30', 'Step 3|Step 3|2027-07-31', 'Step 4|Step 4|2027-09-30', 'Step 5|Step 5|2027-12-31'])) with ordinality as t (x, n);
    insert into public.life_goals (name, grp, art, slot, steps) values (g.name, g.grp, g.art, g.slot, s);
  end loop;
  update public.life_goals a set after_id = b.id, after_step = 2 from public.life_goals b where a.name = 'Backflip' and b.name = 'Nicer body';
  update public.life_goals a set after_id = b.id, after_step = 1 from public.life_goals b where a.name = 'My channel' and b.name = 'Video editing';

  insert into public.life_gains (name, unit, lower_better, plan, weight, sort) values
    ('Longest run', 'km', false, '[{"day":"2027-01-10","value":21.1},{"day":"2027-10-31","value":21.1},{"day":"2027-12-31","value":42.2}]', false, 1),
    ('5 km run', 'time', true, '[{"day":"2027-04-30","value":1979},{"day":"2027-07-31","value":1799},{"day":"2027-12-31","value":1740}]', false, 2),
    ('Pull-ups in a row', 'reps', false, '[{"day":"2027-06-30","value":10},{"day":"2027-12-31","value":12}]', false, 3),
    ('Handstand, no wall', 's', false, '[{"day":"2027-04-30","value":0},{"day":"2027-06-30","value":5},{"day":"2027-09-30","value":15},{"day":"2027-12-31","value":30}]', false, 4),
    ('Weight', 'kg', false, '[{"day":"2027-12-31","value":58}]', true, 5)
  on conflict do nothing;
  insert into public.life_gain_logs (gain_id, day, value)
    select id, v.day::date, v.value from public.life_gains join (values
      ('Longest run', '2026-11-30', 8.5), ('5 km run', '2026-11-30', 2140), ('Pull-ups in a row', '2026-12-17', 3), ('Handstand, no wall', '2026-12-28', 0)
    ) as v (name, day, value) using (name)
  on conflict do nothing;
  insert into public.life_goal_settings (id, skills) values (1, array['Frontend', 'Product management', 'Running a team', 'Public speaking']) on conflict do nothing;
end $$;
