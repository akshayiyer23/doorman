import { describe, expect, it } from "vitest";
import { parseLead } from "@/lib/lead";

function errorsFor(body: unknown) {
  const result = parseLead(body);
  if (result.ok) throw new Error("expected validation to fail");
  return result.fields;
}

describe("parseLead error messages", () => {
  it("asks for each missing required field by name", () => {
    expect(errorsFor({})).toEqual({
      name: ["Please enter your name"],
      email: ["Please enter your work email"],
      company: ["Please enter your company"],
    });
  });

  it("treats blank and whitespace-only fields as missing", () => {
    expect(errorsFor({ name: "  ", email: "", company: "" })).toEqual({
      name: ["Please enter your name"],
      email: ["Please enter your work email"],
      company: ["Please enter your company"],
    });
  });

  it("explains a badly formatted email", () => {
    expect(errorsFor({ name: "A", email: "not-an-email", company: "B" }).email).toEqual([
      "Please use a valid work email, like you@company.com",
    ]);
  });

  it("never shows zod's default wording, even for wrong types or junk bodies", () => {
    for (const body of [null, [], 42, "text", { name: 5, email: true, company: {}, role: 7, need: [] }]) {
      const messages = Object.values(errorsFor(body)).flat().join(" ");
      expect(messages).not.toMatch(/Invalid input|expected/i);
      expect(messages.length).toBeGreaterThan(0);
    }
  });

  it("explains overly long text", () => {
    expect(errorsFor({ name: "A", email: "a@b.co", company: "B", need: "x".repeat(2001) }).need).toEqual([
      "Please keep your answer under 2000 characters",
    ]);
  });

  it("accepts a valid lead, lowercases the email, and flags the honeypot", () => {
    const ok = parseLead({ name: " Ada ", email: "Ada@Example.COM", company: "Example", website: "x" });
    expect(ok).toMatchObject({ ok: true, isBot: true, lead: { name: "Ada", email: "ada@example.com" } });
    if (ok.ok) expect(ok.lead).not.toHaveProperty("website");
  });
});
