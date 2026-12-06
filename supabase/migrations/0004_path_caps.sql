-- Path caps: records which icp.yaml rule lowered a lead's path (e.g. "seniority:entry").
-- Paste into Supabase -> SQL Editor -> Run. Safe to re-run.
alter table public.leads add column if not exists path_capped_by text;
