-- =============================================================
-- Spending: bank-statement import (no duplicates), monthly budget,
-- repeat expenses. Server-only like the other life tables.
-- =============================================================

-- Where an entry came from: 'manual' (page or chat), 'bank' (statement import),
-- 'recurring' (added from a repeat expense). source_ref is unique, so importing
-- the same statement twice adds nothing new.
alter table public.expenses add column if not exists source text not null default 'manual';
alter table public.expenses add column if not exists source_ref text;
create unique index if not exists expenses_source_ref_idx on public.expenses (source_ref);

-- Budget and "check this" thresholds. One row.
create table if not exists public.spending_settings (
  id              int primary key default 1 check (id = 1),
  monthly_budget  numeric(12, 2) check (monthly_budget > 0),
  big_item        numeric(12, 2) not null default 500,
  big_day         numeric(12, 2) not null default 1000,
  updated_at      timestamptz not null default now()
);

-- Repeat expenses (rent, phone, subscriptions). Added once per month on their day,
-- the first time spending is opened after that day.
create table if not exists public.recurring_expenses (
  id            uuid primary key default gen_random_uuid(),
  amount        numeric(12, 2) not null check (amount > 0),
  currency      text not null default 'THB',
  category      text not null default 'Bills',
  need          boolean not null default true,
  note          text not null default '',
  day_of_month  int not null default 1 check (day_of_month between 1 and 28),
  active        boolean not null default true,
  created_at    timestamptz not null default now()
);

alter table public.spending_settings enable row level security;
alter table public.recurring_expenses enable row level security;
-- Intentionally no policies: server (secret key) only.
