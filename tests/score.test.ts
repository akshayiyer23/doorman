import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseConfig } from "@/lib/config";
import type { Enrichment } from "@/lib/enrich/types";
import { decidePath, guessSeniority, pathForScore, scoreLead, teamSizeFromForm } from "@/lib/score";

const config = parseConfig(readFileSync("icp.yaml", "utf8"));

function enrichment(overrides: { person?: Partial<Enrichment["person"]>; company?: Partial<NonNullable<Enrichment["company"]>> | null } = {}): Enrichment {
  return {
    personFound: Boolean(overrides.person),
    person: { title: null, seniority: null, departments: [], ...overrides.person },
    company:
      overrides.company === null
        ? null
        : {
            name: "Acme", domain: "acme-example.com", employees: null, industry: null, industries: [], keywords: [],
            fundingStage: null, totalFundingUsd: null, foundedYear: null, annualRevenueUsd: null, ...overrides.company,
          },
  };
}

const score = (lead: { role?: string; team_size?: string }, data: Enrichment) => scoreLead(lead, data, config.scoring);

describe("scoreLead with the shipped icp.yaml", () => {
  it("gives an ideal lead 100 and routes it great", () => {
    const r = score({}, enrichment({
      person: { title: "VP Data", seniority: "vp" },
      company: { employees: 120, industry: "computer software", fundingStage: "Series A" },
    }));
    expect(r.score).toBe(100);
    expect(pathForScore(r.score, config.thresholds)).toBe("great");
  });

  it("routes a decent-but-not-ideal lead to okay", () => {
    const r = score({}, enrichment({
      person: { title: "Engineering Manager", seniority: "manager" },
      company: { employees: 3000, industry: "information technology & services" },
    }));
    // size 20 + industry 20 + seniority 12 + role 10 + funding unknown 6
    expect(r.score).toBe(68);
    expect(pathForScore(r.score, config.thresholds)).toBe("okay");
  });

  it("routes a poor fit to bad", () => {
    const r = score({}, enrichment({
      person: { title: "Marketing Intern", seniority: "intern" },
      company: { employees: 5, industry: "hospitality" },
    }));
    // size 3 + industry other 4 + seniority 0 + role other 2 + funding unknown 6
    expect(r.score).toBe(15);
    expect(pathForScore(r.score, config.thresholds)).toBe("bad");
  });

  it("puts a lead we know nothing about exactly on the okay line", () => {
    const r = score({}, enrichment({ company: null }));
    expect(r.score).toBe(config.thresholds.okay);
    expect(r.breakdown.every((s) => s.source === "none")).toBe(true);
  });

  it("falls back to the form's team size and role when Apollo lacks them", () => {
    const r = score({ role: "Head of Analytics", team_size: "51-200" }, enrichment({ company: null }));
    const bySignal = Object.fromEntries(r.breakdown.map((s) => [s.signal, s]));
    expect(bySignal.company_size).toMatchObject({ value: 126, points: 30, source: "form" });
    expect(bySignal.seniority).toMatchObject({ value: "head", points: 22, source: "form" });
    expect(bySignal.role).toMatchObject({ points: 10, source: "form" });
  });

  it("matches industry on Apollo keywords too, not just the industry label", () => {
    const r = score({}, enrichment({ company: { industry: "consulting", keywords: ["saas", "b2b"] } }));
    expect(r.breakdown.find((s) => s.signal === "industry")).toMatchObject({ points: 20, value: "saas" });
  });

  it("matches role keywords as whole words only", () => {
    const r = score({}, enrichment({ person: { title: "Bilingual Sales Rep" } }));
    expect(r.breakdown.find((s) => s.signal === "role")?.points).toBe(config.scoring.role.other);
  });

  it("reads funding stages regardless of capitalisation", () => {
    const r = score({}, enrichment({ company: { fundingStage: "Series B" } }));
    expect(r.breakdown.find((s) => s.signal === "funding")?.points).toBe(15);
  });

  it("never leaves 0-100, and every signal stays within its weight", () => {
    const r = score({}, enrichment({ person: { seniority: "founder" }, company: { employees: 1_000_000 } }));
    expect(r.score).toBeGreaterThanOrEqual(0);
    expect(r.score).toBeLessThanOrEqual(100);
    for (const s of r.breakdown) expect(s.points).toBeLessThanOrEqual(s.max);
  });
});

// Scores the lead and applies the path caps, like the pipeline does.
const decide = (lead: { role?: string; team_size?: string }, data: Enrichment) => decidePath(score(lead, data), data, config);

describe("path caps: individual contributors are never a great fit", () => {
  // A dream company: 120 employees, software, Series A.
  const dreamCompany = { employees: 120, industry: "computer software", fundingStage: "Series A" };

  it("caps an entry-level Data Analyst at a dream company to okay", () => {
    const data = enrichment({ person: { title: "Data Analyst", seniority: "entry" }, company: dreamCompany });
    expect(score({}, data).score).toBe(78); // would be "great" on score alone
    expect(decide({}, data)).toEqual({ path: "okay", cappedBy: "individual contributor (entry)" });
  });

  it.each([
    ["senior IC", { title: "Senior Data Engineer", seniority: "senior" }],
    ["intern", { title: "Data Intern", seniority: "intern" }],
  ])("caps a %s", (_, person) => {
    expect(decide({}, enrichment({ person, company: dreamCompany })).path).toBe("okay");
  });

  it("caps an IC guessed from the form's job title when Apollo has no person match", () => {
    expect(decide({ role: "Analytics Engineer" }, enrichment({ company: dreamCompany })).path).toBe("okay");
  });

  it("leaves managers and above alone, and doesn't cap unknown seniority", () => {
    expect(decide({}, enrichment({ person: { title: "Analytics Manager", seniority: "manager" }, company: dreamCompany }))).toEqual({ path: "great", cappedBy: null });
    expect(decide({}, enrichment({ company: dreamCompany })).cappedBy).toBeNull();
  });

  it("didn't change any weights", () => {
    const weights = Object.fromEntries(Object.entries(config.scoring).map(([k, v]) => [k, v.weight]));
    expect(weights).toEqual({ company_size: 30, industry: 20, seniority: 25, role: 10, funding: 15 });
  });
});

describe("path caps: company size 20-1,000", () => {
  const vp = { title: "VP of Data", seniority: "vp" };
  const at = (employees: number | null) => decide({}, enrichment({ person: vp, company: { employees, industry: "computer software", fundingStage: "Series A" } }));

  it.each([[19, "okay"], [20, "great"], [1000, "great"], [1001, "okay"]])("%s employees -> %s", (n, path) => {
    expect(at(n as number).path).toBe(path);
  });

  it("explains which rule fired, with the evidence", () => {
    expect(at(9).cappedBy).toBe("company under 20 people (9 employees)");
    expect(at(2100).cappedBy).toBe("company over 1,000 people (2100 employees)");
  });

  it("needs evidence: unknown size is not capped", () => {
    expect(at(null).cappedBy).toBeNull();
  });
});

describe("path caps: only software industries can be great", () => {
  const vp = { title: "VP of Growth", seniority: "vp" };
  const company = (industry: string | null, industries: string[] = []) =>
    enrichment({ person: vp, company: { employees: 150, industry, industries, keywords: ["saas"], fundingStage: "Series A" } });

  it.each([
    "computer software", "information technology & services", "internet", "Information Technology & Services",
  ])("lets %s through", (industry) => {
    expect(decide({}, company(industry)).path).toBe("great");
  });

  it("uses the PRIMARY industry, not secondary tags", () => {
    // Medical devices with a "computer software" secondary tag and a "saas" keyword is still medical devices.
    const d = company("medical devices", ["medical devices", "computer software"]);
    expect(score({}, d).breakdown.find((s) => s.signal === "industry")?.points).toBe(20); // scoring still sees the tag
    expect(decide({}, d)).toEqual({ path: "okay", cappedBy: "non-software industry (medical devices)" });
  });

  it("caps agencies and other non-software industries", () => {
    expect(decide({}, company("marketing & advertising")).path).toBe("okay");
  });

  it("caps a company with no known industry (it can't show it's software)", () => {
    expect(decide({}, company(null)).cappedBy).toBe("non-software industry (industry unknown)");
  });
});

describe("path caps: small local businesses are bad", () => {
  const owner = { title: "Owner", seniority: "owner" };
  const biz = (industry: string, employees: number | null) => decide({}, enrichment({ person: owner, company: { employees, industry } }));

  it.each(["consumer services", "restaurants", "food & beverages", "construction"])("%s under 50 people -> bad", (industry) => {
    expect(biz(industry, 12)).toMatchObject({ path: "bad", cappedBy: `local business (${industry}, 12 employees)` });
  });

  it("only applies under 50 people, and needs a known size", () => {
    expect(biz("restaurants", 50).path).not.toBe("bad");
    expect(biz("restaurants", null).path).not.toBe("bad");
  });

  it("the lowest cap wins when several match", () => {
    // Under 20 (okay) and local business (bad) both match: bad wins.
    expect(biz("restaurants", 18).cappedBy).toMatch(/^local business/);
  });
});

describe("path caps: general rules", () => {
  it("never raise a path: a bad score stays bad", () => {
    const d = enrichment({ person: { title: "Sales Intern", seniority: "intern" }, company: { employees: 4, industry: "hospitality" } });
    expect(decide({}, d).path).toBe("bad");
  });
});

describe("pathForScore", () => {
  it("uses inclusive lower bounds", () => {
    expect([70, 69, 40, 39].map((s) => pathForScore(s, config.thresholds))).toEqual(["great", "okay", "okay", "bad"]);
  });
});

describe("guessSeniority", () => {
  it.each([
    ["VP of Engineering", "vp"],
    ["Head of Data", "head"],
    ["CTO & Co-founder", "c_suite"],
    ["Co-founder", "founder"],
    ["Director, Analytics", "director"],
    ["Senior Data Analyst", "senior"],
    ["Data Engineer", "entry"],
  ])("%s -> %s", (title, level) => expect(guessSeniority(title)).toBe(level));
});

describe("teamSizeFromForm", () => {
  it.each([["1-10", 6], ["201-1000", 601], ["1000+", 1000], ["", null], [undefined, null]])("%s -> %s", (answer, n) =>
    expect(teamSizeFromForm(answer)).toBe(n),
  );
});

describe("icp.yaml validation", () => {
  const shipped = readFileSync("icp.yaml", "utf8");

  it("rejects weights that don't add up to 100", () => {
    expect(() => parseConfig(shipped.replace("weight: 30", "weight: 35"))).toThrow(/add up to 105/);
  });

  it("rejects a signal that awards more than its weight", () => {
    expect(() => parseConfig(shipped.replace("series_a: 15", "series_a: 18"))).toThrow(/awards 18 points but its weight is only 15\s+→ at scoring\.funding$/m);
  });

  it("rejects a path cap that would raise a path", () => {
    expect(() => parseConfig(shipped.replace("max_path: okay", "max_path: great"))).toThrow(/max_path/);
  });

  it("rejects a misspelled path cap condition instead of silently ignoring it", () => {
    expect(() => parseConfig(shipped.replace("employees_below: 20", "employes_below: 20"))).toThrow(/employes_below/);
  });

  it("rejects thresholds in the wrong order", () => {
    expect(() => parseConfig(shipped.replace("okay: 40", "okay: 80"))).toThrow(/okay must be lower than great/);
  });
});
