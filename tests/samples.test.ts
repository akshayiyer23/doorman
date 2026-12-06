import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseConfig } from "@/lib/config";
import { isPersonalEmail } from "@/lib/email";
import { parseLead } from "@/lib/lead";
import { SAMPLE_DOMAIN, SAMPLE_LEADS, sampleEnrichment } from "@/lib/samples";
import { decidePath, scoreLead } from "@/lib/score";

const config = parseConfig(readFileSync("icp.yaml", "utf8"));

describe("demo-page sample leads", () => {
  it.each(SAMPLE_LEADS.map((s) => [s.expect, s] as const))("the %s sample lands on its path through the real rules", (expected, s) => {
    const scored = scoreLead(s.form, s.enrichment, config.scoring);
    expect(decidePath(scored, s.enrichment, config).path).toBe(expected);
  });

  it("are valid form submissions, not personal emails, and on a reserved .example domain", () => {
    for (const s of SAMPLE_LEADS) {
      expect(parseLead(s.form).ok).toBe(true);
      expect(isPersonalEmail(s.form.email, config.personal_email_domains)).toBe(false);
      expect(s.form.email.endsWith(`@${SAMPLE_DOMAIN}`)).toBe(true);
    }
    expect(SAMPLE_DOMAIN.endsWith(".example")).toBe(true);
  });

  it("are recognized case-insensitively, and nothing else is", () => {
    expect(sampleEnrichment("MAYA@samples.tallyline.example")).not.toBeNull();
    expect(sampleEnrichment("maya@brightwave.com")).toBeNull();
  });
});
