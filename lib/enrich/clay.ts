import { z } from "zod";
import { emailDomain } from "../email";
import type { Lead } from "../lead";
import { guessSeniority, teamSizeFromForm } from "../score";
import type { Enrichment } from "./types";

// Sends the lead to the Clay table's webhook. Clay answers right away; the
// enrichment comes back later through the callback URL. Never throws.
export async function sendToClay(
  payload: { lead_id: string; callback_url: string; lead: Lead },
  timeoutMs = 5000,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const url = process.env.CLAY_WEBHOOK_URL;
  if (!url) return { ok: false, error: "CLAY_WEBHOOK_URL is not set" };
  const auth = process.env.CLAY_WEBHOOK_AUTH;
  const { lead } = payload;

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(auth ? { "x-clay-webhook-auth": auth } : {}) },
      // Flat keys: each one becomes a column in the Clay table.
      body: JSON.stringify({
        lead_id: payload.lead_id,
        callback_url: payload.callback_url,
        name: lead.name,
        email: lead.email,
        domain: emailDomain(lead.email),
        company: lead.company,
        role: lead.role ?? "",
        team_size: lead.team_size ?? "",
        need: lead.need ?? "",
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    // The webhook URL is a secret: log the status only.
    return res.ok ? { ok: true } : { ok: false, error: `Clay webhook returned HTTP ${res.status}` };
  } catch (err) {
    return { ok: false, error: `Clay webhook failed: ${err instanceof Error ? err.name : "unknown"}` };
  }
}

// Clay sends every column as text, and an empty column as "" (or sometimes
// "null"). Treat all of those as "no data".
const text = z.preprocess((v) => {
  if (v === null || v === undefined) return undefined;
  const s = String(v).trim();
  return s === "" || /^(null|undefined|none|n\/a|-)$/i.test(s) ? undefined : s;
}, z.string().optional());

// What the Clay HTTP API column posts back (see docs/clay-setup.md).
export const ClayResult = z.object({
  title: text,
  seniority: text,
  company_name: text,
  company_domain: text,
  employees: text,
  industry: text,
  keywords: text,
  funding_stage: text,
});

const KNOWN_SENIORITY = new Set(["c_suite", "founder", "owner", "partner", "vp", "head", "director", "manager", "senior", "entry", "intern"]);

// "1,200" -> 1200, "51-200" -> 126, "10001+" -> 10001
function employeeCount(value: string | undefined): number | null {
  return value ? teamSizeFromForm(value.replace(/,/g, "")) : null;
}

// Clay's providers word seniority differently ("VP", "C-Level", "Vice President").
function normalizeSeniority(value: string | undefined): string | null {
  if (!value) return null;
  const slug = value.toLowerCase().replace(/[^a-z]+/g, "_").replace(/^_|_$/g, "");
  if (KNOWN_SENIORITY.has(slug)) return slug;
  if (/c_?level|c_?suite|cxo|executive/.test(slug)) return "c_suite";
  return guessSeniority(value);
}

// Clay's columns -> the same Enrichment shape Apollo produces, so scoring is
// identical in both modes. Returns null when Clay found nothing useful.
export function normalizeClayResult(body: unknown): Enrichment | null {
  const r = ClayResult.parse(body ?? {});
  const personFound = Boolean(r.title || r.seniority);
  const hasCompany = Boolean(r.company_name || r.employees || r.industry || r.funding_stage || r.keywords);
  if (!personFound && !hasCompany) return null;

  return {
    personFound,
    person: { title: r.title ?? null, seniority: normalizeSeniority(r.seniority), departments: [] },
    company: hasCompany
      ? {
          name: r.company_name ?? null,
          domain: r.company_domain ?? null,
          employees: employeeCount(r.employees),
          industry: r.industry?.toLowerCase() ?? null,
          industries: [],
          keywords: (r.keywords ?? "").split(",").map((k) => k.trim().toLowerCase()).filter(Boolean).slice(0, 25),
          fundingStage: r.funding_stage ?? null,
          totalFundingUsd: null,
          foundedYear: null,
          annualRevenueUsd: null,
        }
      : null,
  };
}
