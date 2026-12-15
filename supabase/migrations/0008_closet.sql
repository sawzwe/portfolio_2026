-- =============================================================
-- Private closet: clothes, their tag sizes, prices, return dates and
-- flat measurements, plus extra body measurements for tailoring.
-- SERVER-ONLY like the other life tables: RLS on, no policies.
-- Photos live in the private storage bucket "closet-photos"; the admin
-- page gets short-lived signed links.
-- =============================================================

-- Extra body measurements (Growth), for suits, shirts and trousers.
alter table public.body_logs
  add column if not exists shoulder_cm numeric(5, 1) check (shoulder_cm between 20 and 80),
  add column if not exists sleeve_cm   numeric(5, 1) check (sleeve_cm between 30 and 100),
  add column if not exists forearm_cm  numeric(5, 1) check (forearm_cm between 10 and 60),
  add column if not exists wrist_cm    numeric(5, 1) check (wrist_cm between 8 and 40),
  add column if not exists inseam_cm   numeric(5, 1) check (inseam_cm between 40 and 120),
  add column if not exists outseam_cm  numeric(5, 1) check (outseam_cm between 60 and 140);

create table if not exists public.closet_items (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (length(name) between 1 and 120),
  category      text not null,
  brand         text not null default '',
  size_label    text not null default '',          -- what the tag says: "M", "32/32", "EU 42"
  color         text not null default '',
  fit           text check (fit in ('slim', 'regular', 'relaxed', 'oversized', 'cropped')),
  price         numeric(12, 2) check (price >= 0),
  currency      text not null default 'THB',
  bought_from   text not null default '',
  bought_on     date,
  return_by     date,
  status        text not null default 'have' check (status in ('have', 'returned', 'sold', 'given away')),
  favorite      boolean not null default false,     -- a fit he loves: used as the reference when buying
  notes         text not null default '',           -- alterations, how it fits
  measurements  jsonb not null default '{}'::jsonb, -- flat measurements in cm, keyed by field (chest, length...)
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists closet_items_category_idx on public.closet_items (category);

create table if not exists public.closet_photos (
  id          uuid primary key default gen_random_uuid(),
  item_id     uuid not null references public.closet_items (id) on delete cascade,
  kind        text not null default 'front' check (kind in ('front', 'back', 'tag', 'worn', 'other')),
  path        text not null unique,
  width       int,
  height      int,
  created_at  timestamptz not null default now()
);
create index if not exists closet_photos_item_idx on public.closet_photos (item_id);

alter table public.closet_items enable row level security;
alter table public.closet_photos enable row level security;
-- Intentionally no policies: server (secret key) only.

-- Private bucket, 5 MB per file, images only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('closet-photos', 'closet-photos', false, 5242880, array['image/jpeg', 'image/webp', 'image/png'])
on conflict (id) do nothing;
