import "server-only";
import { loadConfig, type IcpConfig } from "./config";
import { db } from "./db";
import { isPersonalEmail } from "./email";
import type { Lead } from "./lead";
import type { FinishInput, Mode } from "./pipeline";

export type StoredLead = {
  id: string;
  status: "received" | "pending" | "decided";
  path: "great" | "okay" | "bad" | null;
  readToken: string | null;
  createdAtMs: number;
  isEval: boolean;
  mode: Mode;
  creditsUsed: number;
  lead: Lead;
};

const COLUMNS = "id, status, path, read_token, created_at, is_eval, mode, credits_used, name, email, company, role, team_size, need, form_id";

type Row = Record<string, string | number | boolean | null>;

function toStoredLead(row: Row): StoredLead {
  const optional = (v: unknown) => (typeof v === "string" && v ? v : undefined);
  return {
    id: row.id as string,
    status: row.status as StoredLead["status"],
    path: row.path as StoredLead["path"],
    readToken: row.read_token as string | null,
    createdAtMs: new Date(row.created_at as string).getTime(),
    isEval: Boolean(row.is_eval),
    mode: (row.mode as Mode) ?? "apollo",
    creditsUsed: Number(row.credits_used ?? 0),
    lead: {
      name: row.name as string,
      email: row.email as string,
      company: row.company as string,
      role: optional(row.role),
      team_size: optional(row.team_size),
      need: optional(row.need),
      form_id: optional(row.form_id),
    },
  };
}

export async function loadLead(id: string): Promise<StoredLead | null> {
  // Lead ids are UUIDs; anything else can't exist, so skip the query.
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data, error } = await db().from("leads").select(COLUMNS).eq("id", id).maybeSingle();
  if (error) throw new Error(`could not load lead: ${error.message}`);
  return data ? toStoredLead(data as Row) : null;
}

// Marks this lead's callback URL as used. Returns the lead only for the first
// caller; every later call with the same URL gets null (single use).
export async function claimCallback(id: string): Promise<StoredLead | null> {
  const { data, error } = await db()
    .from("leads")
    .update({ callback_used_at: new Date().toISOString() })
    .eq("id", id)
    .is("callback_used_at", null)
    .select(COLUMNS);
  if (error) throw new Error(`could not claim callback: ${error.message}`);
  return data?.[0] ? toStoredLead(data[0] as Row) : null;
}

// Everything finishLead needs, rebuilt from the stored row.
// Uses the ICP config of the form the lead came from.
export function finishInputFor(stored: StoredLead, origin: string, config: IcpConfig = loadConfig(stored.lead.form_id)) {
  return {
    leadId: stored.id,
    lead: stored.lead,
    config,
    mode: stored.mode,
    personal: isPersonalEmail(stored.lead.email, config.personal_email_domains),
    createdAtMs: stored.createdAtMs,
    origin,
    isEval: stored.isEval,
    enrichCostUsd: stored.creditsUsed * config.pricing.clay_credit_usd,
    onlyIfPending: true,
  } satisfies Omit<FinishInput, "enrichment">;
}
