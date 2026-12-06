-- Stage 5: Clay mode. The callback URL can be used once: the first call sets
-- callback_used_at, and any later call with the same URL is rejected.
-- Paste into Supabase -> SQL Editor -> Run. Safe to re-run.
alter table public.leads add column if not exists callback_used_at timestamptz;
-- The stuck-lead sweep looks for pending leads older than the Clay timeout.
create index if not exists leads_pending_created_idx on public.leads (created_at) where status = 'pending';

-- Clay enrichment costs credits too, so it gets its own spend_log provider ('clay').
-- No change needed: claim_enrichment_credit already takes the provider name.
