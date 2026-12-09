-- =============================================================
-- Private inbox tools: connected Gmail accounts + job tracker.
--
-- Both tables are SERVER-ONLY. RLS is on and there are no policies,
-- so the browser (publishable key) can never read them. The Nuxt
-- server reaches them with the secret key, behind an admin check
-- (server/utils/admin-auth.ts) or the /mcp/inbox secret.
-- =============================================================

-- ---------- CONNECTED GMAIL ACCOUNTS ----------
create table if not exists public.gmail_accounts (
  id                   uuid primary key default gen_random_uuid(),
  email                text not null unique,
  -- Google refresh token, AES-256-GCM encrypted with NUXT_TOKEN_ENCRYPTION_KEY.
  refresh_token_enc    text not null,
  scope                text not null default '',
  -- 'ok' | 'expired' (Google refused the token: reconnect in /admin)
  status               text not null default 'ok',
  last_error           text,
  connected_at         timestamptz not null default now(),
  last_used_at         timestamptz
);

alter table public.gmail_accounts enable row level security;
-- Intentionally no policies: server (secret key) only.

-- ---------- JOB APPLICATIONS ----------
create table if not exists public.job_applications (
  id              uuid primary key default gen_random_uuid(),
  company         text not null,
  role            text not null default '',
  -- Which inbox the application lives in.
  inbox_email     text not null default '',
  applied_at      date,
  status          text not null default 'applied'
                  check (status in ('applied','screening','interview','offer','rejected','withdrawn','no_response')),
  -- Date of the latest email about this application.
  last_update_at  date,
  thread_id       text,
  thread_url      text,
  location        text not null default '',
  source          text not null default '',   -- LinkedIn, JobsDB, referral, ...
  notes           text not null default '',
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

-- One row per company + role + inbox, so re-syncing updates instead of duplicating.
create unique index if not exists job_applications_unique_idx
  on public.job_applications (lower(company), lower(role), lower(inbox_email));

create index if not exists job_applications_status_idx
  on public.job_applications (status, last_update_at desc);

drop trigger if exists trg_job_applications_updated on public.job_applications;
create trigger trg_job_applications_updated before update on public.job_applications
  for each row execute function public.set_updated_at();

alter table public.job_applications enable row level security;
-- Intentionally no policies: server (secret key) only.
