import { describe, expect, it } from "vitest";

import {
  CONSENT_TYPE_PURPOSES,
  DATA_PURPOSES,
  LEARNER_PRIVATE_FORBIDDEN_PURPOSES,
  authorizedLearnerDataPurposes,
  isPurposeActive,
  mayUseLearnerPrivateDataForPurpose,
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

  it("whole_learner.<topic> consent types authorize runtime personalization only, by prefix", () => {
    for (const type of ["whole_learner.feelings_checkin", "whole_learner.substance_use", "whole_learner.nutrition_general"]) {
      expect(purposesForConsentType(type)).toEqual(["runtime-personalization"]);
      expect(authorizedLearnerDataPurposes(type)).toEqual(["runtime-personalization"]);
    }
    // The bare prefix, a look-alike without the dot, and anything else stay closed.
    expect(purposesForConsentType("whole_learner.")).toEqual([]);
    expect(purposesForConsentType("whole_learner")).toEqual([]);
    expect(purposesForConsentType("whole_learner_share")).toEqual([]);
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

describe("learner-private data product policy (L-C2)", () => {
  it("forbids shared training and research for private learner data", () => {
    expect(mayUseLearnerPrivateDataForPurpose("cross-tenant-model-training")).toBe(false);
    expect(mayUseLearnerPrivateDataForPurpose("research")).toBe(false);
  });

  it("still allows same-learner personalization and narrow operational improvement", () => {
    expect(mayUseLearnerPrivateDataForPurpose("runtime-personalization")).toBe(true);
    expect(mayUseLearnerPrivateDataForPurpose("tenant-service-improvement")).toBe(true);
    // lawful-basis purposes, not reuse
    expect(mayUseLearnerPrivateDataForPurpose("safety-incident-review")).toBe(true);
    expect(mayUseLearnerPrivateDataForPurpose("legal-hold")).toBe(true);
  });

  it("a model_training consent grant authorizes NOTHING for private learner data (legacy flag cannot override)", () => {
    // The vocabulary still maps the consent type — so the loophole is real —
    // but the learner-data-scoped authorization strips it to empty.
    expect(purposesForConsentType("model_training")).toEqual(["cross-tenant-model-training"]);
    expect(authorizedLearnerDataPurposes("model_training")).toEqual([]);
    expect(authorizedLearnerDataPurposes("research_participation")).toEqual([]);
  });

  it("an ai_personalization grant still authorizes same-learner personalization", () => {
    expect(authorizedLearnerDataPurposes("ai_personalization")).toEqual(["runtime-personalization"]);
  });

  it("every forbidden purpose is a real purpose in the vocabulary", () => {
    for (const p of LEARNER_PRIVATE_FORBIDDEN_PURPOSES) expect(DATA_PURPOSES).toContain(p);
  });
});
