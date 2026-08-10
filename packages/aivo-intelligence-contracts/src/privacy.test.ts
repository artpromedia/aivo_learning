import { describe, expect, it } from "vitest";

import {
  CONSENT_TYPE_PURPOSES,
  DATA_PURPOSES,
  isPurposeActive,
  purposesForConsentType,
} from "./privacy.js";
import { purposeGrantSchema } from "./schema.js";
import { purposeGrantFixture } from "./fixtures.js";

describe("data purposes (GL-A3-1/2)", () => {
  it("is exactly the charter's six purposes", () => {
    expect(DATA_PURPOSES).toEqual([
      "runtime-personalization",
      "tenant-service-improvement",
      "cross-tenant-model-training",
      "research",
      "safety-incident-review",
      "legal-hold",
    ]);
  });

  it("every mapped consent type authorizes only known purposes", () => {
    for (const purposes of Object.values(CONSENT_TYPE_PURPOSES)) {
      for (const p of purposes) expect(DATA_PURPOSES).toContain(p);
    }
  });

  it("unknown consent types authorize NOTHING (fail closed)", () => {
    expect(purposesForConsentType("marketing_blast")).toEqual([]);
  });

  it("effective periods gate activity honestly", () => {
    const grant = purposeGrantFixture;
    expect(isPurposeActive(grant, "2026-08-01T00:00:00Z")).toBe(true);
    expect(isPurposeActive(grant, "2026-06-30T23:59:59Z")).toBe(false);
    expect(isPurposeActive(grant, "2027-07-01T00:00:00Z")).toBe(false);
  });

  it("schema rejects an inverted effective period", () => {
    const bad = { ...purposeGrantFixture, effectiveUntil: "2026-01-01T00:00:00Z" };
    expect(purposeGrantSchema.safeParse(bad).success).toBe(false);
  });
});
