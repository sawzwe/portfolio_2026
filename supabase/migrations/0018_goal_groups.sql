-- The goal groups are now Strength, Spirit and Intellect. The old names stay allowed: rows saved with them are
-- read as the new ones (server/utils/goals-db.ts), so the site works before and after this version is live.
alter table public.life_goals drop constraint life_goals_grp_check;
alter table public.life_goals add constraint life_goals_grp_check
  check (grp in ('Strength', 'Spirit', 'Intellect', 'Body', 'Create', 'Learn'));
