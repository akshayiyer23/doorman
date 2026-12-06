import "server-only";
import { loadConfig } from "./config";
import { db } from "./db";
import { finishInputFor, loadLead } from "./leads";
import { finishLead } from "./pipeline";

// If a visitor closes the tab while Clay works and Clay never calls back,
// nobody polls their lead, so it would sit in "pending" forever: no follow-up
// drafts, never counted. Every submit and status check runs this afterwards
// to finish overdue Clay leads as "okay fit". No cron job needed; a lead can
// only be stuck until the next visitor arrives.
export async function sweepStalePending(origin: string, limit = 10): Promise<number> {
  // Each form can have its own Clay timeout, so fetch pending leads that are at
  // least a few seconds old and check each against its own form's config.
  const cutoff = new Date(Date.now() - 5_000).toISOString();
  const { data, error } = await db().from("leads").select("id").eq("status", "pending").lt("created_at", cutoff).order("created_at").limit(limit);
  if (error || !data?.length) return 0;

  let finished = 0;
  for (const { id } of data) {
    const stored = await loadLead(id);
    if (!stored || stored.status !== "pending") continue;
    const config = loadConfig(stored.lead.form_id);
    if (Date.now() - stored.createdAtMs <= config.limits.clay_timeout_ms) continue; // not overdue yet
    const result = await finishLead({
      ...finishInputFor(stored, origin, config),
      enrichment: { ok: false, fallbackReason: "clay_timeout", credits: stored.creditsUsed, ms: Date.now() - stored.createdAtMs },
    });
    if (result) {
      await result.runActions(); // follow-up drafts for the okay path (skipped for eval leads)
      finished++;
    }
  }
  if (finished) console.log(`[doorman] finished ${finished} overdue Clay lead(s) as okay fit`);
  return finished;
}
