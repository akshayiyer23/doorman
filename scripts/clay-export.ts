/**
 * Export okay-fit leads for a weekly Clay re-rank.
 *
 *   npm run clay:export -- --days 7 [--include-eval] [--include-test-domains]
 *
 * Writes data/exports/okay-leads-YYYY-MM-DD.csv (gitignored: real people).
 * Build the Clay table from it with docs/clay-signals.md.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { EXPORT_HEADER, exportFileName, selectForExport, toExportRows, type LeadRow } from "../lib/clay-signals";
import { toCsv } from "../lib/csv";
import type { Enrichment } from "../lib/enrich/types";
import { arg, fail, flag, loadEnv, scriptDb } from "./_script";

async function main() {
  loadEnv();
  const days = Number(arg("days") ?? 7);
  if (!Number.isInteger(days) || days < 1 || days > 365) fail("--days must be a whole number from 1 to 365");
  const includeEval = flag("include-eval");
  const includeTestDomains = flag("include-test-domains");
  const now = new Date();
  const db = scriptDb();

  const since = new Date(now.getTime() - days * 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await db
    .from("leads")
    .select("id, name, email, company, role, path, score, is_eval, decided_at")
    .eq("path", "okay")
    .gte("decided_at", since)
    .order("decided_at", { ascending: false })
    .limit(5000);
  if (error) fail(`could not read leads: ${error.message}`);

  const { leads, duplicates, testDomains } = selectForExport((data ?? []) as LeadRow[], { now, days, includeEval, includeTestDomains });
  const emails = leads.map((l) => l.email.trim().toLowerCase());
  const { data: enr, error: enrError } = emails.length
    ? await db.from("enrichments").select("email, normalized").in("email", emails)
    : { data: [], error: null };
  if (enrError) fail(`could not read enrichments: ${enrError.message}`);
  const byEmail = new Map<string, Enrichment | null>(
    (enr ?? []).map((e) => [e.email, e.normalized && !("noData" in e.normalized) ? (e.normalized as Enrichment) : null]),
  );

  const dir = arg("out") ?? "data/exports";
  mkdirSync(dir, { recursive: true });
  const file = path.join(dir, exportFileName(now));
  writeFileSync(file, toCsv([...EXPORT_HEADER], toExportRows(leads, byEmail)));

  const skippedEval = (data ?? []).filter((l) => l.is_eval).length;
  console.log(`Exported ${leads.length} okay lead(s) from the last ${days} day(s) → ${file}`);
  if (!includeEval && skippedEval) console.log(`(left out ${skippedEval} eval lead row(s); add --include-eval to keep them)`);
  if (testDomains) console.log(`(left out ${testDomains} row(s) on reserved test domains like .example; add --include-test-domains to keep them)`);
  console.log(`Removed ${duplicates} duplicate row(s) by work email, keeping each person's most recent decision.`);
  if (leads.length === 0) console.log("Nothing to re-rank this week.");
}

main().catch((err) => fail(err instanceof Error ? err.message : String(err)));
