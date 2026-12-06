import { requireEnv } from "../env";
import type { Enrichment } from "./types";

const BASE_URL = "https://api.apollo.io/api/v1";

// The subset of Apollo's organization object Doorman uses.
type ApolloOrganization = {
  name?: string | null;
  primary_domain?: string | null;
  estimated_num_employees?: number | null;
  industry?: string | null;
  industries?: string[] | null;
  keywords?: string[] | null;
  latest_funding_stage?: string | null;
  total_funding?: number | null;
  founded_year?: number | null;
  annual_revenue?: number | null;
  is_placeholder_organization?: boolean | null;
};

type ApolloPerson = {
  title?: string | null;
  seniority?: string | null;
  departments?: string[] | null;
  // "none" when Apollo couldn't match the person. It still returns a
  // placeholder person object (never null), so this is the field to check.
  match_confidence?: string | null;
  organization?: ApolloOrganization | null;
};

export class ApolloError extends Error {
  constructor(
    message: string,
    readonly kind: "timeout" | "http",
  ) {
    super(message);
  }
}

export type ApolloResult = {
  data: Enrichment | null; // null = Apollo knows neither the person nor the company
  raw: { person: ApolloPerson | null; organization: ApolloOrganization | null };
  credits: number;
};

// Calls Apollo with a hard deadline. Error messages include the HTTP status,
// never the API key.
async function apolloFetch(pathAndQuery: string, method: "GET" | "POST", deadline: number): Promise<unknown> {
  const remaining = deadline - Date.now();
  if (remaining <= 0) throw new ApolloError("Apollo deadline passed before the request started", "timeout");

  let res: Response;
  try {
    res = await fetch(`${BASE_URL}${pathAndQuery}`, {
      method,
      headers: { "x-api-key": requireEnv("APOLLO_API_KEY"), "Content-Type": "application/json", "Cache-Control": "no-cache" },
      signal: AbortSignal.timeout(remaining),
    });
  } catch (err) {
    if (err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError")) {
      throw new ApolloError(`Apollo did not answer within the time limit`, "timeout");
    }
    throw new ApolloError(`Apollo request failed: ${err instanceof Error ? err.message : "network error"}`, "http");
  }

  if (!res.ok) {
    const hint =
      res.status === 401 ? " (API key rejected)" :
      res.status === 403 ? " (endpoint not enabled on this API key/plan)" :
      res.status === 429 ? " (rate limit or credits exhausted)" : "";
    throw new ApolloError(`Apollo ${pathAndQuery.split("?")[0]} returned HTTP ${res.status}${hint}`, "http");
  }
  return res.json();
}

function isRealOrganization(org: ApolloOrganization | null | undefined, emailDomain: string): org is ApolloOrganization {
  // Apollo sometimes attaches a made-up placeholder org, or an org for a
  // different domain. Only trust it when it matches the lead's email domain.
  return Boolean(org && !org.is_placeholder_organization && org.primary_domain?.toLowerCase() === emailDomain);
}

export function normalize(person: ApolloPerson | null, organization: ApolloOrganization | null): Enrichment | null {
  const personFound = Boolean(person && person.match_confidence !== "none");
  if (!personFound && !organization) return null;

  return {
    personFound,
    person: {
      title: (personFound && person?.title) || null,
      seniority: (personFound && person?.seniority) || null,
      departments: (personFound && person?.departments) || [],
    },
    company: organization
      ? {
          name: organization.name ?? null,
          domain: organization.primary_domain ?? null,
          employees: organization.estimated_num_employees ?? null,
          industry: organization.industry ?? null,
          industries: organization.industries ?? [],
          keywords: (organization.keywords ?? []).slice(0, 25),
          fundingStage: organization.latest_funding_stage ?? null,
          totalFundingUsd: organization.total_funding ?? null,
          foundedYear: organization.founded_year ?? null,
          annualRevenueUsd: organization.annual_revenue ?? null,
        }
      : null,
  };
}

// At most 1 credit per lead:
// 1. people/match by email (1 credit on a match, 0 on a miss). A matched
//    person comes with their company, so that's the only call.
// 2. Only if the person isn't found: use the company Apollo attached to the
//    miss when it matches the email domain (free), otherwise
//    organizations/enrich by domain (1 credit) in whatever time is left.
export async function enrichWithApollo(
  lead: { email: string; name: string; company: string },
  emailDomain: string,
  timeoutMs: number,
): Promise<ApolloResult> {
  const deadline = Date.now() + timeoutMs;
  let credits = 0;

  const match = new URLSearchParams({
    email: lead.email,
    name: lead.name,
    organization_name: lead.company,
    reveal_personal_emails: "false",
    reveal_phone_number: "false",
  });
  const { person } = (await apolloFetch(`/people/match?${match}`, "POST", deadline)) as { person?: ApolloPerson | null };
  const personFound = Boolean(person && person.match_confidence !== "none");
  if (personFound) credits += 1;

  if (personFound) {
    // Apollo matched the person by email, so their employer is trusted even if
    // its domain differs from the email's (e.g. acme.io email, acme.com site).
    const org = person?.organization && !person.organization.is_placeholder_organization ? person.organization : null;
    return { data: normalize(person ?? null, org), raw: { person: person ?? null, organization: org }, credits };
  }

  let organization = isRealOrganization(person?.organization, emailDomain) ? person!.organization! : null;
  if (!organization) {
    const orgQuery = new URLSearchParams({ domain: emailDomain });
    const body = (await apolloFetch(`/organizations/enrich?${orgQuery}`, "GET", deadline)) as { organization?: ApolloOrganization | null };
    if (body.organization) credits += 1;
    organization = isRealOrganization(body.organization, emailDomain) ? body.organization! : null;
  }

  return { data: normalize(person ?? null, organization), raw: { person: person ?? null, organization }, credits };
}
