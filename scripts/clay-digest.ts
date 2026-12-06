/**
 * Post "Top 5 okay leads to work this week" to Slack.
 *
 *   npm run clay:digest [-- --dry-run]
 *
 * Uses leads scored by clay:import in the last 8 days. --dry-run prints the
 * message instead of posting; DOORMAN_SLACK_MUTE=1 also prevents posting.
 */
import { sendSlackAlert } from "../lib/actions/slack";
import { buildDigest, topForDigest, type DigestLead } from "../lib/clay-signals";
import type { Enrichment } from "../lib/enrich/types";
import { fail, flag, loadEnv, requireSignalColumns, scriptDb } from "./_script";

async function main() {
  loadEnv();
  const db = scriptDb();
  await requireSignalColumns(db);
  const since = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await db
    .from("leads")
    .select("name, email, company, role, signal_score, signal_reasons")
    .eq("path", "okay")
    .eq("is_eval", false)
    .not("signal_score", "is", null)
    .gte("signal_updated_at", since)
    .limit(1000);
  if (error) fail(`could not read leads: ${error.message}`);

  const emails = [...new Set((data ?? []).map((l) => l.email.trim().toLowerCase()))];
  const { data: enr } = emails.length ? await db.from("enrichments").select("email, normalized").in("email", emails) : { data: [] };
  const titleOf = new Map((enr ?? []).map((e) => [e.email, (e.normalized as Enrichment | { noData: true } | null) && !("noData" in e.normalized) ? (e.normalized as Enrichment).person.title : null]));

  const top = topForDigest(
    (data ?? []).map((l): DigestLead => ({ ...l, title: titleOf.get(l.email.trim().toLowerCase()) ?? l.role ?? null })),
  );
  const message = buildDigest(top);
  if (!message) {
    console.log("No scored okay leads from the last 8 days. Run clay:import first. Nothing posted.");
    return;
  }
  if (flag("dry-run")) {
    console.log("[dry run] would post to Slack:\n");
    console.log(JSON.stringify(message, null, 2));
    return;
  }
  const outcome = await sendSlackAlert(message);
  console.log(`Slack: ${outcome} (${top.length} lead(s))`);
  if (outcome === "failed") process.exit(1);
}

main().catch((err) => fail(err instanceof Error ? err.message : String(err)));
