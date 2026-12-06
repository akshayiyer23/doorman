/**
 * Import Clay's ranked CSV back into Doorman.
 *
 *   npm run clay:import -- path/to/ranked.csv [--dry-run]
 *
 * Needs a work_email column and a signal_score column (0-100); signal_reasons is
 * optional. Rows are matched to okay-fit leads by email. Prints the top 5.
 */
import { readFileSync } from "node:fs";
import { matchByEmail, parseRanked } from "../lib/clay-signals";
import { csvRecords } from "../lib/csv";
import { fail, flag, loadEnv, requireSignalColumns, scriptDb } from "./_script";

async function main() {
  loadEnv();
  const file = process.argv.slice(2).find((a) => !a.startsWith("--"));
  if (!file) fail("pass the ranked CSV: npm run clay:import -- path/to/ranked.csv");
  const dryRun = flag("dry-run");

  let records;
  try {
    records = csvRecords(readFileSync(file, "utf8"));
  } catch (err) {
    fail(`could not read ${file}: ${err instanceof Error ? err.message : err}`);
  }
  const { rows, problems } = parseRanked(records);

  const db = scriptDb();
  await requireSignalColumns(db);
  const emails = [...new Set(rows.map((r) => r.email))];
  const leads: Array<{ id: string; email: string; name: string; company: string }> = [];
  for (let i = 0; i < emails.length; i += 200) {
    const { data, error } = await db.from("leads").select("id, email, name, company").eq("path", "okay").in("email", emails.slice(i, i + 200));
    if (error) fail(`could not read leads: ${error.message}`);
    leads.push(...(data ?? []));
  }
  const { matched, unmatched } = matchByEmail(rows, leads);

  if (!dryRun) {
    const now = new Date().toISOString();
    for (const m of matched) {
      const { error } = await db
        .from("leads")
        .update({ signal_score: m.row.score, signal_reasons: m.row.reasons || null, signal_updated_at: now })
        .in("id", m.leadIds);
      if (error) fail(`could not save the score for CSV line ${m.row.line}: ${error.message}`);
    }
  }

  console.log(`${dryRun ? "[dry run] would update" : "Updated"} ${matched.length} lead(s) from ${rows.length} ranked row(s).`);
  if (unmatched.length) console.log(`${unmatched.length} row(s) matched no okay lead (CSV lines ${unmatched.map((u) => u.line).join(", ")}).`);
  if (problems.length) console.log(`${problems.length} row(s) skipped:\n${problems.map((p) => `  line ${p.line}: ${p.problem}`).join("\n")}`);

  const nameOf = new Map(leads.map((l) => [l.email.trim().toLowerCase(), `${l.name} (${l.company})`]));
  console.log("\nTop 5 to work this week:");
  matched.slice(0, 5).forEach((m, i) => console.log(`  ${i + 1}. ${m.row.score}/100  ${nameOf.get(m.row.email)}  ${m.row.reasons || "(no reasons)"}`));
  if (!matched.length) console.log("  (none)");
}

main().catch((err) => fail(err instanceof Error ? err.message : String(err)));
