-- Stage 4: what Doorman did after deciding (Slack alert, follow-up drafts).
-- Paste into Supabase -> SQL Editor -> Run. Safe to re-run.
alter table public.leads add column if not exists actions jsonb not null default '{}'::jsonb;
