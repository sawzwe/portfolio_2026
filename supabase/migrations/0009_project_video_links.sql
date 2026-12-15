-- Projects can show a video (YouTube, Vimeo or a direct .mp4 link) and a few links
-- (live app, code, write-up). links is a list of {"label": "...", "url": "https://..."}.
alter table public.projects
  add column if not exists video_url text,
  add column if not exists links jsonb not null default '[]'::jsonb;
