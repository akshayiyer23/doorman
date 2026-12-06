import type { Enrichment } from "./enrich/types";

// "Try a sample lead" on the demo page. Fake people at a reserved .example
// domain, with their enrichment built in: a sample click never calls Apollo
// (0 credits, and no cache to expire), and never pings Slack or drafts emails.
// They still go through real scoring, the real path caps, and a real reason.
export const SAMPLE_DOMAIN = "samples.tallyline.example";

type Sample = {
  expect: "great" | "okay" | "bad";
  form: { name: string; email: string; company: string; role: string; team_size: string; need: string };
  enrichment: Enrichment;
};

const company = (name: string, employees: number, industry: string, fundingStage: string | null): Enrichment["company"] => ({
  name, domain: null, employees, industry, industries: [industry], keywords: [], fundingStage,
  totalFundingUsd: null, foundedYear: null, annualRevenueUsd: null,
});

export const SAMPLE_LEADS: Sample[] = [
  {
    expect: "great",
    form: {
      name: "Maya Sample", email: `maya@${SAMPLE_DOMAIN}`, company: "Brightwave", role: "VP of Data", team_size: "51-200",
      need: "Finance and product report different revenue numbers every week.",
    },
    enrichment: {
      personFound: true,
      person: { title: "VP of Data", seniority: "vp", departments: ["data"] },
      company: company("Brightwave", 180, "computer software", "Series A"),
    },
  },
  {
    expect: "okay",
    form: {
      name: "Theo Sample", email: `theo@${SAMPLE_DOMAIN}`, company: "Loudmark Agency", role: "Marketing Manager", team_size: "201-1000",
      need: "Better campaign reporting for our clients.",
    },
    enrichment: {
      personFound: true,
      person: { title: "Marketing Manager", seniority: "manager", departments: ["marketing"] },
      company: company("Loudmark Agency", 400, "marketing & advertising", null),
    },
  },
  {
    expect: "bad",
    form: {
      name: "Rosa Sample", email: `rosa@${SAMPLE_DOMAIN}`, company: "Rosa's Kitchen", role: "Owner", team_size: "1-10",
      need: "A simple way to track daily sales.",
    },
    enrichment: {
      personFound: true,
      person: { title: "Owner", seniority: "owner", departments: [] },
      company: company("Rosa's Kitchen", 8, "restaurants", null),
    },
  },
];

export function sampleEnrichment(email: string): Enrichment | null {
  return SAMPLE_LEADS.find((s) => s.form.email === email.trim().toLowerCase())?.enrichment ?? null;
}
