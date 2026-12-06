-- Stage 3: where each one-line reason came from, and its token cost.
-- Paste into Supabase -> SQL Editor -> Run. Safe to re-run.
alter table public.leads
  add column if not exists reason_source text check (reason_source in ('ai', 'template')),
  add column if not exists ai_input_tokens int not null default 0,
  add column if not exists ai_output_tokens int not null default 0;
