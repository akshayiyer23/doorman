import { beforeEach, describe, expect, it, vi } from "vitest";

const rows = new Map<string, { normalized: unknown }>();
vi.mock("@/lib/db", () => ({
  db: () => ({
    from: () => ({
      upsert: async (row: { email: string; normalized: unknown }) => {
        // Mirrors the real column: `normalized jsonb not null`.
        if (row.normalized === null || row.normalized === undefined) return { error: { message: "null value in column \"normalized\"" } };
        rows.set(row.email, { normalized: row.normalized });
        return { error: null };
      },
      select: () => ({
        eq: (_: string, email: string) => ({ gte: () => ({ maybeSingle: async () => ({ data: rows.get(email) ?? null, error: null }) }) }),
      }),
    }),
  }),
}));

const { readCache, writeCache } = await import("@/lib/enrich/cache");

beforeEach(() => rows.clear());

describe("enrichment cache", () => {
  it("caches 'provider knows nothing' so the lookup isn't paid for twice", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    await writeCache("nobody@unknown.example", "clay", {}, null);
    expect(errors).not.toHaveBeenCalled();
    expect(await readCache("nobody@unknown.example", 90)).toBeNull(); // null = cached "no data", not a miss
    errors.mockRestore();
  });

  it("tells a cache miss (undefined) apart from cached no-data (null)", async () => {
    expect(await readCache("never-seen@example.com", 90)).toBeUndefined();
  });

  it("round-trips real enrichment data", async () => {
    const data = { personFound: true, person: { title: "VP", seniority: "vp", departments: [] }, company: null };
    await writeCache("ada@acme.example", "apollo", {}, data);
    expect(await readCache("ada@acme.example", 90)).toEqual(data);
  });
});
