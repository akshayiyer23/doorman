// One shape for enrichment data, whichever provider it came from (Apollo now,
// Clay in Stage 5). Scoring only ever reads this shape.
export type Enrichment = {
  // Did the provider recognise the person (not just their company)?
  personFound: boolean;
  person: {
    title: string | null;
    seniority: string | null; // Apollo values: c_suite, founder, owner, partner, vp, head, director, manager, senior, entry, intern
    departments: string[];
  };
  // null when the provider knows nothing about the company either.
  company: {
    name: string | null;
    domain: string | null;
    employees: number | null;
    industry: string | null;
    industries: string[];
    keywords: string[];
    fundingStage: string | null;
    totalFundingUsd: number | null;
    foundedYear: number | null;
    annualRevenueUsd: number | null;
  } | null;
};

// Why a lead fell back to "okay fit" instead of being scored on real data.
export type FallbackReason =
  | "apollo_timeout"
  | "apollo_error"
  | "apollo_no_match"
  | "spend_limit"
  | "spend_guard_unavailable"
  | "clay_timeout"
  | "clay_error"
  | "clay_no_match";

export type EnrichOutcome =
  | { ok: true; source: "cache" | "apollo" | "clay"; data: Enrichment; credits: number; ms: number }
  | { ok: false; fallbackReason: FallbackReason; credits: number; ms: number };
