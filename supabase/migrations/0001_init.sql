-- Doorman schema. Paste this whole file into Supabase -> SQL Editor -> Run.
-- Safe to re-run: every statement is idempotent.

-- Every form submission, its enrichment outcome, score, path, and timings.
create table if not exists public.leads (
  id              uuid primary key default gen_random_uuid(),
  created_at      timestamptz not null default now(),
  decided_at      timestamptz,

  -- what the visitor typed
  name            text not null,
  email           text not null,
  company         text not null,
  role            text,
  team_size       text,
  need            text,
  source_url      text,
  form_id         text,

  -- what Doorman decided
  status          text not null default 'received'
                  check (status in ('received', 'pending', 'decided')),
  mode            text check (mode in ('apollo', 'clay')),
  path            text check (path in ('great', 'okay', 'bad')),
  score           int check (score between 0 and 100),
  score_breakdown jsonb,
  reason          text,
  fallback_reason text,

  -- measurement
  timings         jsonb not null default '{}'::jsonb,
  cost_usd        numeric(10, 5) not null default 0,
  is_eval         boolean not null default false,

  -- lets the browser poll for its own lead (Clay mode) without exposing other leads
  read_token      text
);

create index if not exists leads_email_idx on public.leads (email);
create index if not exists leads_created_at_idx on public.leads (created_at desc);

-- Enrichment cache: one row per email, so the same person is never paid for twice.
create table if not exists public.enrichments (
  email       text primary key,
  provider    text not null check (provider in ('apollo', 'clay')),
  raw         jsonb,
  normalized  jsonb not null,
  created_at  timestamptz not null default now()
);

-- Follow-up emails for okay-fit leads. Drafts only: the check constraint
-- makes it impossible for any row to be anything other than a draft.
create table if not exists public.followup_drafts (
  id               uuid primary key default gen_random_uuid(),
  lead_id          uuid not null references public.leads (id) on delete cascade,
  step             int not null check (step between 1 and 3),
  subject          text not null,
  body             text not null,
  send_after_days  int not null,
  status           text not null default 'draft' check (status = 'draft'),
  created_at       timestamptz not null default now(),
  unique (lead_id, step)
);

-- Spend guard: paid enrichment calls per UTC day per provider.
create table if not exists public.spend_log (
  day       date not null,
  provider  text not null,
  count     int not null default 0,
  primary key (day, provider)
);

-- Atomically reserve one paid enrichment for today. Returns false once the
-- daily limit is reached. Doing this in one SQL statement means two leads
-- arriving at the same moment can't both squeeze past the limit.
create or replace function public.claim_enrichment_credit(p_provider text, p_limit int)
returns boolean
language plpgsql
as $$
declare
  new_count int;
begin
  if p_limit <= 0 then
    return false;
  end if;

  insert into public.spend_log (day, provider, count)
  values ((now() at time zone 'utc')::date, p_provider, 1)
  on conflict (day, provider)
    do update set count = public.spend_log.count + 1
    where public.spend_log.count < p_limit
  returning count into new_count;

  return new_count is not null;
end;
$$;

-- Lock everything down. Row-level security with no policies means the public
-- (anon) key can read/write nothing. Doorman's server uses the service-role
-- key, which bypasses RLS.
alter table public.leads           enable row level security;
alter table public.enrichments     enable row level security;
alter table public.followup_drafts enable row level security;
alter table public.spend_log       enable row level security;

revoke execute on function public.claim_enrichment_credit(text, int) from public, anon, authenticated;
grant execute on function public.claim_enrichment_credit(text, int) to service_role;
