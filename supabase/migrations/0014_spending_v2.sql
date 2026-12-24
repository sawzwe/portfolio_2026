-- =============================================================
-- Spending v2.
-- Safe to run more than once. The app also works before it is run.
-- =============================================================

-- Money left: "matches the bank" now means within 200 baht, not 500.
-- The settings row stores the old default, so changing it in code isn't enough.
alter table public.spending_settings alter column balance_tolerance set default 200;
update public.spending_settings set balance_tolerance = 200 where id = 1 and balance_tolerance = 500;

-- Months (YYYY-MM) in which Saw deleted this repeat's entry, so it isn't added again that month.
alter table public.recurring_expenses add column if not exists skipped text[] not null default '{}';
