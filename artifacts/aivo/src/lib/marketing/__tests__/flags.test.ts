import { describe, expect, it, afterEach } from "vitest";
import {
  FLAG_DEFAULTS,
  LEGAL_SIGNOFF_REQUIRED,
  flag,
  resolveFlags,
  isCompletedAssurance,
  type FlagKey,
} from "../flags";

/**
 * The flag contract, asserted.
 *
 * These tests exist because the failure mode they prevent is not a crash — it
 * is silently publishing an unapproved commercial term or an assurance claim we
 * do not hold. A refactor that makes a flag default to the permissive branch
 * would pass every other test in the repo.
 */

const ORIGINAL = process.env.MARKETING_FLAGS;

afterEach(() => {
  if (ORIGINAL === undefined) delete process.env.MARKETING_FLAGS;
  else process.env.MARKETING_FLAGS = ORIGINAL;
});

function withConfig(raw: string | undefined, fn: () => void) {
  if (raw === undefined) delete process.env.MARKETING_FLAGS;
  else process.env.MARKETING_FLAGS = raw;
  fn();
}

describe("marketing flags — fail closed", () => {
  it("resolves every flag to its conservative default with no config", () => {
    withConfig(undefined, () => {
      expect(resolveFlags()).toEqual(FLAG_DEFAULTS);
    });
  });

  it("resolves every flag to its default when the config is unparseable", () => {
    withConfig("{ not json", () => {
      expect(resolveFlags()).toEqual(FLAG_DEFAULTS);
    });
  });

  it("resolves every flag to its default when the config is an array", () => {
    withConfig('["pricing.annual.enabled"]', () => {
      expect(resolveFlags()).toEqual(FLAG_DEFAULTS);
    });
  });

  it("ignores a wrong-typed value rather than coercing it", () => {
    // "true" (string) must NOT enable a boolean flag: a stringly-typed config
    // entry is exactly how an accidental enable would happen.
    withConfig('{"pricing.annual.enabled":"true"}', () => {
      expect(flag("pricing.annual.enabled")).toBe(false);
    });
    withConfig('{"pricing.annual.enabled":1}', () => {
      expect(flag("pricing.annual.enabled")).toBe(false);
    });
  });

  it("ignores an out-of-range enum value", () => {
    withConfig('{"pricing.pilot.state":"everyone"}', () => {
      expect(flag("pricing.pilot.state")).toBe("gated");
    });
    withConfig('{"pad.readiness":"shipping-tomorrow"}', () => {
      expect(flag("pad.readiness")).toBe("field");
    });
  });

  it("accepts a valid explicit value", () => {
    withConfig('{"pricing.annual.enabled":true,"pricing.pilot.state":"public"}', () => {
      expect(flag("pricing.annual.enabled")).toBe(true);
      expect(flag("pricing.pilot.state")).toBe("public");
    });
  });

  it("leaves unrelated flags at their defaults when one is set", () => {
    withConfig('{"pricing.annual.enabled":true}', () => {
      const flags = resolveFlags();
      expect(flags["pricing.annual.enabled"]).toBe(true);
      expect(flags["pad.readiness"]).toBe(FLAG_DEFAULTS["pad.readiness"]);
      expect(flags["trust.soc2.status"]).toBe(FLAG_DEFAULTS["trust.soc2.status"]);
      expect(flags["partners.namedRelationships.enabled"]).toBe(false);
    });
  });
});

describe("assurance honesty", () => {
  it("never treats a default trust status as completed", () => {
    withConfig(undefined, () => {
      const flags = resolveFlags();
      expect(isCompletedAssurance(flags["trust.soc2.status"])).toBe(false);
      expect(isCompletedAssurance(flags["trust.pentest.status"])).toBe(false);
      expect(isCompletedAssurance(flags["trust.acr.status"])).toBe(false);
    });
  });

  it("treats only independently_verified as a completed assurance", () => {
    expect(isCompletedAssurance("independently_verified")).toBe(true);
    for (const status of [
      "internally_tested",
      "contractual",
      "self_assessed",
      "in_progress",
      "planned",
      "not_disclosed",
    ] as const) {
      expect(isCompletedAssurance(status)).toBe(false);
    }
  });

  it("requires legal sign-off for every trust and named-partner flag", () => {
    const trustKeys = (Object.keys(FLAG_DEFAULTS) as FlagKey[]).filter((k) => k.startsWith("trust."));
    for (const key of trustKeys) expect(LEGAL_SIGNOFF_REQUIRED).toContain(key);
    expect(LEGAL_SIGNOFF_REQUIRED).toContain("partners.namedRelationships.enabled");
  });
});

describe("registry completeness", () => {
  it("documents an owner for every flag", async () => {
    const { FLAG_OWNERS } = await import("../flags");
    for (const key of Object.keys(FLAG_DEFAULTS) as FlagKey[]) {
      expect(FLAG_OWNERS[key], `missing owner for ${key}`).toBeTruthy();
    }
  });

  it("keeps the registry at the documented size", () => {
    // The spec table (§11a) lists 14 rows; `evidence.<item>.level` is resolved
    // PER evidence item from the claims registry rather than as one static
    // flag, and `pricing.sibling.state` was RETIRED (the household discount is
    // served billing policy, never a marketing promotion gate), so 12 static
    // flags is correct. If a static flag is added, update this number and the
    // spec table together.
    expect(Object.keys(FLAG_DEFAULTS)).toHaveLength(12);
    expect(Object.keys(FLAG_DEFAULTS)).not.toContain("pricing.sibling.state");
  });
});
