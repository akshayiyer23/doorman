import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { configFileFor, loadConfig, parseFormsConfig } from "@/lib/config";

const FIXTURE = "tests/fixtures/forms";

describe("form-ID routing (forms.yaml)", () => {
  const forms = parseFormsConfig("default: icp.yaml\nforms:\n  pricing-page: icp/pricing.yaml\n");

  it("routes a listed form to its own config, everything else to the default", () => {
    expect(configFileFor("pricing-page", forms)).toBe("icp/pricing.yaml");
    expect(configFileFor("homepage", forms)).toBe("icp.yaml");
    expect(configFileFor(undefined, forms)).toBe("icp.yaml");
  });

  it("can't be tricked by inherited object keys", () => {
    expect(configFileFor("constructor", forms)).toBe("icp.yaml");
    expect(configFileFor("__proto__", forms)).toBe("icp.yaml");
  });

  it("rejects config paths outside the project or not .yaml", () => {
    expect(() => parseFormsConfig("default: ../../.env.local")).toThrow(/yaml|inside the project/);
    expect(() => parseFormsConfig("default: /etc/passwd.yaml")).toThrow(/inside the project/);
    expect(() => parseFormsConfig("default: icp.yaml\nforms:\n  x: ../secret.yaml")).toThrow(/inside the project/);
  });

  it("loads a different ICP per form (fixture: pricing-page has a much lower great threshold)", () => {
    expect(loadConfig("pricing-page", FIXTURE).thresholds.great).toBe(1);
    expect(loadConfig("anything-else", FIXTURE).thresholds.great).toBe(70);
  });

  it("the shipped forms.yaml parses and every config it lists is valid", () => {
    const shipped = parseFormsConfig(readFileSync("forms.yaml", "utf8"));
    for (const file of [shipped.default, ...Object.values(shipped.forms)]) {
      expect(() => loadConfig(Object.keys(shipped.forms).find((k) => shipped.forms[k] === file))).not.toThrow();
    }
  });
});
