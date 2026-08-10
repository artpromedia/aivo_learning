import { describe, expect, it } from "vitest";
import {
  CANONICAL_SUBJECTS,
  DOMAIN_EXPERIENCE_CAPABILITIES,
  PRODUCT_RESPONSE_MODES,
  getDomainExperienceCapability,
  validateDomainExperienceCapabilities,
} from "../domain-capabilities.js";

describe("domain experience capability catalogue", () => {
  it("covers all 14 tutors and exactly all 16 subjects once", () => {
    expect(DOMAIN_EXPERIENCE_CAPABILITIES).toHaveLength(16);
    expect(
      new Set(DOMAIN_EXPERIENCE_CAPABILITIES.map(({ tutor }) => tutor)).size,
    ).toBe(14);
    expect(
      DOMAIN_EXPERIENCE_CAPABILITIES.map(({ subject }) => subject).sort(),
    ).toEqual([...CANONICAL_SUBJECTS].sort());
  });

  it("keeps Sage and Compass domain behavior separate", () => {
    expect(
      getDomainExperienceCapability("sage", "reading")?.activitySystems,
    ).not.toEqual(
      getDomainExperienceCapability("sage", "writing")?.activitySystems,
    );
    expect(
      getDomainExperienceCapability("compass", "executive-function")
        ?.activitySystems,
    ).not.toEqual(
      getDomainExperienceCapability("compass", "life")?.activitySystems,
    );
  });

  it("provides every approved response route and substantive safety metadata", () => {
    for (const capability of DOMAIN_EXPERIENCE_CAPABILITIES) {
      expect(capability.responseModes).toEqual(PRODUCT_RESPONSE_MODES);
      expect(
        capability.activitySystems.length,
        capability.subject,
      ).toBeGreaterThanOrEqual(4);
      expect(
        capability.evidenceSemantics.length,
        capability.subject,
      ).toBeGreaterThanOrEqual(3);
      expect(
        capability.prohibitedObjectives.length,
        capability.subject,
      ).toBeGreaterThanOrEqual(2);
      expect(
        capability.safetyDisclosure.length,
        capability.subject,
      ).toBeGreaterThan(30);
    }
  });

  it("does not treat homework as a tutor or subject", () => {
    expect(
      DOMAIN_EXPERIENCE_CAPABILITIES.some(
        ({ tutor }) => tutor === ("homework" as never),
      ),
    ).toBe(false);
    expect(CANONICAL_SUBJECTS).not.toContain("homework");
  });

  it("fails closed on duplicate, incomplete, or illicit deployment metadata", () => {
    expect(validateDomainExperienceCapabilities()).toEqual([]);
    const first = DOMAIN_EXPERIENCE_CAPABILITIES[0];
    expect(validateDomainExperienceCapabilities([first, first])).toContain(
      "duplicate tutor/subject: nova/math",
    );
    expect(
      validateDomainExperienceCapabilities([
        { ...first, deploymentBindingRef: "model:unsafe" } as never,
      ]),
    ).toContain("nova/math: product metadata may not bind a model deployment");
  });

  it("declares honest operational metadata for every grade band", () => {
    for (const capability of DOMAIN_EXPERIENCE_CAPABILITIES) {
      expect(capability.gradeBands).toEqual(["K-2", "3-5", "6-8", "9-12"]);
      expect(capability.assessmentPresentation.accessBarriersAreIncorrect).toBe(
        false,
      );
      expect(capability.assessmentPresentation.supportedEvidenceSeparated).toBe(
        true,
      );
      expect(capability.accessibility.requiredAccommodationsEnforced).toBe(
        true,
      );
      expect(capability.deploymentBindingRef).toBeNull();
      expect(capability.readiness).toBe("CONTENT_REVIEW_REQUIRED");
    }
  });
});
