-- One sentence on the problem a project solves, shown above its features.
alter table public.projects add column if not exists problem text not null default '';
