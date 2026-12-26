-- =============================================================
-- The skill sheet (/admin/skills): looks, effects and tools with a before and after of each.
-- Safe to run more than once. The first rows are in server/data/skill-rows.json and go in when the page finds the sheet empty.
--
-- SERVER-ONLY like the Life tables: RLS on, no policies.
-- =============================================================

create table if not exists public.skills (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 60), -- the short name he says in a chat
  name        text not null check (length(name) between 1 and 80),
  grp         text not null,
  job         text not null default '',   -- tools with the same job do the same thing, and he picks one
  does        text not null default '',
  best_for    text not null default '',
  how         text not null default '',   -- for Claude: how to get this result
  catch       text not null default '',
  link        text not null default '' check (link = '' or link ~ '^https?://'),
  license     text not null default '',
  cost        text not null default '',
  needs       text not null default '',
  status      text not null default 'not_tested' check (status in ('tested', 'not_tested', 'dropped')),
  note        text not null default '',
  suggested   boolean not null default false,
  chosen      boolean not null default false,
  sort        int not null default 500,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index if not exists skills_one_choice_idx on public.skills (job) where chosen and job <> '';
alter table public.skills enable row level security;

-- before, after and video hold a file in the site's /skills folder ("/skills/...") or a path in the skill-media bucket.
create table if not exists public.skill_samples (
  id          uuid primary key default gen_random_uuid(),
  skill_id    uuid not null references public.skills (id) on delete cascade,
  subject     text not null default 'Test valley',
  before      text,
  after       text,
  video       text,
  made_with   text not null default '',
  note        text not null default '',
  sort        int not null default 0,
  created_at  timestamptz not null default now()
);
create index if not exists skill_samples_skill_idx on public.skill_samples (skill_id, sort);
alter table public.skill_samples enable row level security;
-- Intentionally no policies: server (secret key) only.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('skill-media', 'skill-media', false, 4000000, array['image/webp', 'image/jpeg', 'image/png', 'video/mp4'])
on conflict (id) do nothing;
