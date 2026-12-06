-- Weekly Clay re-rank: a signal score (0-100) and the reasons behind it, written
-- by `npm run clay:import` for okay-fit leads.
-- Paste into Supabase -> SQL Editor -> Run. Safe to re-run.
alter table public.leads
  add column if not exists signal_score int check (signal_score between 0 and 100),
  add column if not exists signal_reasons text,
  add column if not exists signal_updated_at timestamptz;

-- The weekly digest reads the freshest scored okay leads.
create index if not exists leads_signal_idx on public.leads (signal_updated_at desc) where signal_score is not null;
