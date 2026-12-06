// Weekly Clay re-rank, as pure functions (the scripts in scripts/clay-*.ts do the I/O):
//   1. export:  okay leads from the last N days -> CSV for a Clay table
//   2. import:  Clay's ranked CSV -> signal_score + signal_reasons on those leads
//   3. digest:  "Top 5 okay leads to work this week" for Slack
import { slackEscape } from "./actions/slack";
import type { Enrichment } from "./enrich/types";
import { SAMPLE_DOMAIN } from "./samples";

// ---------- export ----------

export type LeadRow = {
  id: string;
  name: string;
  email: string;
  company: string;
  role: string | null;
  path: string | null;
  score: number | null;
  is_eval: boolean;
  decided_at: string | null;
};

export const EXPORT_HEADER = ["first_name", "last_name", "work_email", "company", "domain", "title", "doorman_score", "decided_at"] as const;
export type ExportRow = Record<(typeof EXPORT_HEADER)[number], string | number>;

// Reserved for documentation and testing (RFC 2606 / RFC 6761), so no real
// visitor has one and no enrichment provider can find anything for it.
export function isTestDomain(email: string): boolean {
  const domain = email.trim().toLowerCase().split("@").pop() ?? "";
  return /(^|\.)(example|test|invalid)$/.test(domain) || /(^|\.)example\.(com|net|org)$/.test(domain);
}

export type ExportSelection = { leads: LeadRow[]; duplicates: number; testDomains: number };

// Okay leads decided in the last `days` days. Eval leads only with includeEval,
// reserved test domains only with includeTestDomains, demo-page sample leads
// never. One row per email (the most recent decision); `duplicates` counts the
// older rows dropped.
export function selectForExport(
  leads: LeadRow[],
  opts: { now: Date; days: number; includeEval: boolean; includeTestDomains?: boolean },
): ExportSelection {
  const since = opts.now.getTime() - opts.days * 24 * 60 * 60 * 1000;
  const latest = new Map<string, LeadRow>();
  let duplicates = 0;
  let testDomains = 0;
  for (const lead of leads) {
    if (lead.path !== "okay" || !lead.decided_at) continue;
    const decided = new Date(lead.decided_at).getTime();
    if (!(decided >= since && decided <= opts.now.getTime())) continue;
    if (lead.is_eval && !opts.includeEval) continue;
    const email = lead.email.trim().toLowerCase();
    if (email.endsWith(`@${SAMPLE_DOMAIN}`)) continue;
    if (!opts.includeTestDomains && isTestDomain(email)) {
      testDomains++;
      continue;
    }
    const seen = latest.get(email);
    if (seen) duplicates++;
    if (!seen || new Date(seen.decided_at!).getTime() < decided) latest.set(email, lead);
  }
  return {
    leads: [...latest.values()].sort((a, b) => (b.decided_at! > a.decided_at! ? 1 : -1)),
    duplicates,
    testDomains,
  };
}

export function splitName(name: string): { first: string; last: string } {
  const parts = name.trim().split(/\s+/);
  return { first: parts[0] ?? "", last: parts.slice(1).join(" ") };
}

// Prefer what enrichment knows (cleaner company names, real titles); fall back to the form.
export function toExportRows(leads: LeadRow[], enrichmentByEmail: Map<string, Enrichment | null>): ExportRow[] {
  return leads.map((lead) => {
    const email = lead.email.trim().toLowerCase();
    const e = enrichmentByEmail.get(email) ?? null;
    const { first, last } = splitName(lead.name);
    return {
      first_name: first,
      last_name: last,
      work_email: email,
      company: e?.company?.name ?? lead.company,
      domain: e?.company?.domain ?? email.split("@")[1] ?? "",
      title: e?.person.title ?? lead.role ?? "",
      doorman_score: lead.score ?? "",
      decided_at: lead.decided_at ?? "",
    };
  });
}

export function exportFileName(now: Date): string {
  return `okay-leads-${now.toISOString().slice(0, 10)}.csv`;
}

// ---------- import ----------

export type RankedRow = { line: number; email: string; score: number; reasons: string };
export type ImportProblem = { line: number; problem: string };

const EMAIL_COLUMNS = ["work_email", "email", "email_address"];
const SCORE_COLUMNS = ["signal_score", "score"];
const REASON_COLUMNS = ["signal_reasons", "reasons", "signal_reason"];

// Reads Clay's ranked export. Rows with no email or a score that isn't a
// number from 0 to 100 are reported, never guessed.
export function parseRanked(records: Array<Record<string, string>>): { rows: RankedRow[]; problems: ImportProblem[] } {
  const keys = Object.keys(records[0] ?? {});
  const pick = (options: string[]) => options.find((o) => keys.includes(o));
  const emailKey = pick(EMAIL_COLUMNS);
  const scoreKey = pick(SCORE_COLUMNS);
  if (!emailKey || !scoreKey) {
    throw new Error(
      `The CSV needs a "${EMAIL_COLUMNS[0]}" column and a "${SCORE_COLUMNS[0]}" column. Found: ${keys.join(", ") || "(no header)"}`,
    );
  }
  const reasonKey = pick(REASON_COLUMNS);
  const rows: RankedRow[] = [];
  const problems: ImportProblem[] = [];
  records.forEach((r, i) => {
    const line = i + 2; // 1-based, after the header
    const email = (r[emailKey] ?? "").trim().toLowerCase();
    const raw = (r[scoreKey] ?? "").trim();
    const score = Number(raw);
    if (!email || !email.includes("@")) return problems.push({ line, problem: "no valid email" });
    if (raw === "" || !Number.isFinite(score) || score < 0 || score > 100) {
      return problems.push({ line, problem: `signal score "${raw}" is not a number from 0 to 100` });
    }
    rows.push({ line, email, score: Math.round(score), reasons: (reasonKey ? r[reasonKey] ?? "" : "").trim().slice(0, 500) });
  });
  return { rows, problems };
}

export type Match = { row: RankedRow; leadIds: string[] };

// Matches ranked rows to okay leads by email (case-insensitive). A person who
// submitted twice has several lead rows; all of them get the score. If the CSV
// lists an email twice, the higher score wins.
export function matchByEmail(rows: RankedRow[], leads: Array<{ id: string; email: string }>): { matched: Match[]; unmatched: RankedRow[] } {
  const best = new Map<string, RankedRow>();
  for (const row of rows) {
    const seen = best.get(row.email);
    if (!seen || row.score > seen.score) best.set(row.email, row);
  }
  const idsByEmail = new Map<string, string[]>();
  for (const lead of leads) {
    const email = lead.email.trim().toLowerCase();
    idsByEmail.set(email, [...(idsByEmail.get(email) ?? []), lead.id]);
  }
  const matched: Match[] = [];
  const unmatched: RankedRow[] = [];
  for (const row of best.values()) {
    const ids = idsByEmail.get(row.email);
    if (ids?.length) matched.push({ row, leadIds: ids });
    else unmatched.push(row);
  }
  matched.sort((a, b) => b.row.score - a.row.score);
  return { matched, unmatched };
}

// ---------- digest ----------

export type DigestLead = { name: string; email: string; company: string; title: string | null; signal_score: number; signal_reasons: string | null };

// One entry per person, highest signal score first.
export function topForDigest(leads: DigestLead[], n = 5): DigestLead[] {
  const byEmail = new Map<string, DigestLead>();
  for (const l of leads) {
    const key = l.email.trim().toLowerCase();
    const seen = byEmail.get(key);
    if (!seen || l.signal_score > seen.signal_score) byEmail.set(key, l);
  }
  return [...byEmail.values()].sort((a, b) => b.signal_score - a.signal_score).slice(0, n);
}

export function buildDigest(top: DigestLead[]): { text: string; blocks: object[] } | null {
  if (top.length === 0) return null;
  const e = slackEscape;
  const title = top.length === 1 ? "Top okay lead to work this week" : `Top ${top.length} okay leads to work this week`;
  return {
    text: title,
    blocks: [
      { type: "header", text: { type: "plain_text", text: title, emoji: true } },
      {
        type: "context",
        elements: [{ type: "mrkdwn", text: "These are last week's okay-fit leads, ranked by Clay signal score from highest to lowest." }],
      },
      ...top.map((l, i) => ({
        type: "section",
        text: {
          type: "mrkdwn",
          text:
            `*${i + 1}. ${e(l.name)}*${l.title ? `, ${e(l.title)}` : ""} at ${e(l.company)} · signal ${l.signal_score}/100\n` +
            `${e(l.email)}\n${l.signal_reasons ? `_${e(l.signal_reasons)}_` : "_no reasons recorded_"}`,
        },
      })),
    ],
  };
}
