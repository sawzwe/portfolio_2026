-- =============================================================
-- Private "Growth" log: weight, body measurements, progress photos.
-- SERVER-ONLY like the other life tables: RLS on, no policies.
-- Photos live in the private storage bucket "body-photos" (no storage
-- policies, so only the server's secret key can read or write them;
-- the admin page gets short-lived signed links).
-- =============================================================

-- Height, for BMI. One row.
create table if not exists public.body_settings (
  id          int primary key default 1 check (id = 1),
  height_cm   numeric(5, 1) check (height_cm between 100 and 250),
  updated_at  timestamptz not null default now()
);

-- One row per day. Any field can be empty (log weight one day, waist another).
create table if not exists public.body_logs (
  day           date primary key,
  weight_kg     numeric(5, 2) check (weight_kg between 20 and 400),
  body_fat_pct  numeric(4, 1) check (body_fat_pct between 2 and 70),
  waist_cm      numeric(5, 1) check (waist_cm between 20 and 250),
  chest_cm      numeric(5, 1) check (chest_cm between 20 and 250),
  hips_cm       numeric(5, 1) check (hips_cm between 20 and 250),
  arm_cm        numeric(5, 1) check (arm_cm between 10 and 100),
  thigh_cm      numeric(5, 1) check (thigh_cm between 10 and 150),
  neck_cm       numeric(5, 1) check (neck_cm between 10 and 100),
  note          text not null default '',
  updated_at    timestamptz not null default now()
);

create table if not exists public.body_photos (
  id          uuid primary key default gen_random_uuid(),
  day         date not null,
  pose        text not null default 'front' check (pose in ('front', 'side', 'back', 'other')),
  path        text not null unique,
  width       int,
  height      int,
  created_at  timestamptz not null default now()
);
create index if not exists body_photos_day_idx on public.body_photos (day desc);

alter table public.body_settings enable row level security;
alter table public.body_logs enable row level security;
alter table public.body_photos enable row level security;
-- Intentionally no policies: server (secret key) only.

-- Private bucket, 5 MB per file, images only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('body-photos', 'body-photos', false, 5242880, array['image/jpeg', 'image/webp', 'image/png'])
on conflict (id) do nothing;
