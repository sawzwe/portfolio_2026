-- =============================================================
-- Spending becomes cash flow: money coming in as well as going out,
-- and checks against the real bank balance.
-- =============================================================

-- 'out' = money that left (spending, loans paid, business costs...),
-- 'in'  = money that came in (salary, freelance, paid back, refunds...).
alter table public.expenses
  add column if not exists kind text not null default 'out' check (kind in ('in', 'out'));

-- Each time Saw types what his bank and wallets say in total. The app keeps a running
-- balance from the last check plus money in minus money out since then.
create table if not exists public.balance_checks (
  id          uuid primary key default gen_random_uuid(),
  day         date not null,
  amount      numeric(14, 2) not null,
  -- What the app expected at that moment (null for the very first check).
  expected    numeric(14, 2),
  note        text not null default '',
  created_at  timestamptz not null default now()
);
create index if not exists balance_checks_created_idx on public.balance_checks (created_at desc);
alter table public.balance_checks enable row level security;
-- Intentionally no policies: server (secret key) only.

-- How far off the app may be from the bank and still count as matching (fees etc.).
alter table public.spending_settings
  add column if not exists balance_tolerance numeric(10, 2) not null default 500;
