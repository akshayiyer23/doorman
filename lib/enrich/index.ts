import "server-only";
import type { IcpConfig } from "../config";
import { emailDomain } from "../email";
import { ApolloError, enrichWithApollo } from "./apollo";
import { claimEnrichmentCredit, readCache, writeCache } from "./cache";
import type { EnrichOutcome } from "./types";

// Cache first, then the spend guard, then Apollo with a hard timeout.
// Never throws: every failure becomes a fallback reason so the lead still
// gets routed (to "okay fit").
export async function enrichLead(
  lead: { email: string; name: string; company: string },
  config: IcpConfig,
): Promise<EnrichOutcome> {
  const started = Date.now();
  const ms = () => Date.now() - started;

  const cached = await readCache(lead.email, config.limits.cache_days);
  if (cached !== undefined) {
    return cached
      ? { ok: true, source: "cache", data: cached, credits: 0, ms: ms() }
      : { ok: false, fallbackReason: "apollo_no_match", credits: 0, ms: ms() };
  }

  const claim = await claimEnrichmentCredit("apollo", config.limits.max_enrichments_per_day);
  if (claim === "limit") return { ok: false, fallbackReason: "spend_limit", credits: 0, ms: ms() };
  if (claim === "unavailable") return { ok: false, fallbackReason: "spend_guard_unavailable", credits: 0, ms: ms() };

  try {
    const result = await enrichWithApollo(lead, emailDomain(lead.email), config.limits.apollo_timeout_ms);
    // Cache misses too, so an unknown email doesn't cost a lookup every time it submits.
    await writeCache(lead.email, "apollo", result.raw, result.data);
    return result.data
      ? { ok: true, source: "apollo", data: result.data, credits: result.credits, ms: ms() }
      : { ok: false, fallbackReason: "apollo_no_match", credits: result.credits, ms: ms() };
  } catch (err) {
    const timedOut = err instanceof ApolloError && err.kind === "timeout";
    console.error("[doorman] enrichment fell back to okay fit:", err instanceof Error ? err.message : err);
    return { ok: false, fallbackReason: timedOut ? "apollo_timeout" : "apollo_error", credits: 0, ms: ms() };
  }
}
