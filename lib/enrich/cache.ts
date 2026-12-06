import "server-only";
import { db } from "../db";
import type { Enrichment } from "./types";

// "We looked and the provider knows nothing" is worth caching too, so an
// unknown email isn't paid for again. The column can't hold SQL NULL, so a
// small marker stands in for it.
const NO_DATA = { noData: true } as const;

// Cached result for this email, if it's fresh enough. Any database problem is
// treated as a cache miss: worst case we pay for a lookup, we never lose a lead.
export async function readCache(email: string, maxAgeDays: number): Promise<Enrichment | null | undefined> {
  const since = new Date(Date.now() - maxAgeDays * 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await db()
    .from("enrichments")
    .select("normalized")
    .eq("email", email)
    .gte("created_at", since)
    .maybeSingle();

  if (error) {
    console.error("[doorman] cache read failed, treating as a miss:", error.message);
    return undefined;
  }
  // undefined = not cached; null = cached "the provider knows nothing about this lead".
  if (!data) return undefined;
  const normalized = data.normalized as Enrichment | typeof NO_DATA | null;
  return !normalized || "noData" in normalized ? null : normalized;
}

export async function writeCache(email: string, provider: "apollo" | "clay", raw: unknown, normalized: Enrichment | null) {
  const { error } = await db()
    .from("enrichments")
    .upsert({ email, provider, raw, normalized: normalized ?? NO_DATA, created_at: new Date().toISOString() }, { onConflict: "email" });
  if (error) console.error("[doorman] cache write failed:", error.message);
}

// Spend guard. Reserves one paid lookup for today, atomically in Postgres.
// Returns "unavailable" if the database can't be asked; callers fail closed.
export async function claimEnrichmentCredit(provider: "apollo" | "clay", dailyLimit: number): Promise<"ok" | "limit" | "unavailable"> {
  const { data, error } = await db().rpc("claim_enrichment_credit", { p_provider: provider, p_limit: dailyLimit });
  if (error) {
    console.error("[doorman] spend guard check failed:", error.message);
    return "unavailable";
  }
  return data === true ? "ok" : "limit";
}
