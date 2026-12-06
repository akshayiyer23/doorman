import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { normalizeClayResult, sendToClay } from "@/lib/enrich/clay";
import { signedCallbackUrl, verifyCallback } from "@/lib/sign";

beforeEach(() => vi.stubEnv("DOORMAN_SIGNING_SECRET", "test-secret"));
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

const ID = "3f1c2a9e-0000-4000-8000-000000000001";
const parts = (url: string) => {
  const u = new URL(url);
  return { path: u.pathname, exp: u.searchParams.get("exp"), sig: u.searchParams.get("sig"), bypass: u.searchParams.get("x-vercel-protection-bypass") };
};

describe("signed callback URLs", () => {
  it("verifies a fresh URL", () => {
    const { path, exp, sig } = parts(signedCallbackUrl("https://doorman.example", ID, 60_000));
    expect(path).toBe(`/api/clay/callback/${ID}`);
    expect(verifyCallback(ID, exp, sig)).toBe("ok");
  });

  it("rejects a URL used for a different lead, a changed expiry, or a missing signature", () => {
    const { exp, sig } = parts(signedCallbackUrl("https://doorman.example", ID, 60_000));
    expect(verifyCallback(ID.replace("1", "2"), exp, sig)).toBe("bad_signature");
    expect(verifyCallback(ID, String(Number(exp) + 999_999), sig)).toBe("bad_signature");
    expect(verifyCallback(ID, exp, null)).toBe("bad_signature");
    expect(verifyCallback(ID, "not-a-number", sig)).toBe("bad_signature");
  });

  it("rejects an expired URL", () => {
    const { exp, sig } = parts(signedCallbackUrl("https://doorman.example", ID, 60_000, Date.now() - 120_000));
    expect(verifyCallback(ID, exp, sig)).toBe("expired");
  });

  it("rejects URLs signed with another secret", () => {
    const { exp, sig } = parts(signedCallbackUrl("https://doorman.example", ID, 60_000));
    vi.stubEnv("DOORMAN_SIGNING_SECRET", "different-secret");
    expect(verifyCallback(ID, exp, sig)).toBe("bad_signature");
  });

  it("adds Vercel's protection bypass only when the project has one", () => {
    expect(parts(signedCallbackUrl("https://p.vercel.app", ID, 1000)).bypass).toBeNull();
    vi.stubEnv("VERCEL_AUTOMATION_BYPASS_SECRET", "bypass-123");
    expect(parts(signedCallbackUrl("https://p.vercel.app", ID, 1000)).bypass).toBe("bypass-123");
  });
});

describe("normalizeClayResult", () => {
  it("maps Clay's text columns onto the same shape as Apollo", () => {
    const data = normalizeClayResult({
      title: "VP of Data", seniority: "Vice President", company_name: "Acme", company_domain: "acme.com",
      employees: "1,200", industry: "Computer Software", keywords: "Analytics, SaaS ,", funding_stage: "Series B",
    });
    expect(data).toMatchObject({
      personFound: true,
      person: { title: "VP of Data", seniority: "vp" },
      company: { employees: 1200, industry: "computer software", keywords: ["analytics", "saas"], fundingStage: "Series B" },
    });
  });

  it.each([
    ["VP", "vp"], ["C-Level", "c_suite"], ["CXO", "c_suite"], ["Director", "director"], ["Entry", "entry"], ["Senior", "senior"],
  ])("seniority %s -> %s", (input, out) => {
    expect(normalizeClayResult({ seniority: input })?.person.seniority).toBe(out);
  });

  it("reads employee ranges", () => {
    expect(normalizeClayResult({ employees: "51-200" })?.company?.employees).toBe(126);
  });

  it("treats empty, 'null', and 'N/A' columns as missing", () => {
    expect(normalizeClayResult({ title: "", seniority: "null", employees: "N/A", industry: " " })).toBeNull();
    expect(normalizeClayResult({})).toBeNull();
    expect(normalizeClayResult(null)).toBeNull();
  });

  it("keeps company data when the person wasn't found", () => {
    expect(normalizeClayResult({ employees: "300", industry: "Internet" })).toMatchObject({ personFound: false, company: { employees: 300 } });
  });
});

describe("sendToClay", () => {
  const lead = { name: "Ada", email: "ada@acme-example.com", company: "Acme" };

  it("posts flat columns and the auth header", async () => {
    vi.stubEnv("CLAY_WEBHOOK_URL", "https://api.clay.example/webhook");
    vi.stubEnv("CLAY_WEBHOOK_AUTH", "clay-token");
    const fetch = vi.fn().mockResolvedValue(new Response("{}"));
    vi.stubGlobal("fetch", fetch);
    expect(await sendToClay({ lead_id: "L1", callback_url: "https://cb", lead })).toEqual({ ok: true });
    const [, init] = fetch.mock.calls[0];
    expect(init.headers["x-clay-webhook-auth"]).toBe("clay-token");
    expect(JSON.parse(init.body)).toEqual({
      lead_id: "L1", callback_url: "https://cb", name: "Ada", email: "ada@acme-example.com", domain: "acme-example.com",
      company: "Acme", role: "", team_size: "", need: "",
    });
  });

  it("reports failures instead of throwing", async () => {
    vi.stubEnv("CLAY_WEBHOOK_URL", "");
    expect(await sendToClay({ lead_id: "L1", callback_url: "x", lead })).toMatchObject({ ok: false });
    vi.stubEnv("CLAY_WEBHOOK_URL", "https://api.clay.example/webhook");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 500 })));
    expect(await sendToClay({ lead_id: "L1", callback_url: "x", lead })).toEqual({ ok: false, error: "Clay webhook returned HTTP 500" });
  });
});
