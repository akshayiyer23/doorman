-- Stage 2: record where each lead's enrichment came from and what it cost.
-- Paste into Supabase -> SQL Editor -> Run. Safe to re-run.
alter table public.leads
  add column if not exists enrichment_source text
    check (enrichment_source in ('cache', 'apollo', 'clay', 'skipped')),
  add column if not exists credits_used numeric(8, 2) not null default 0;
