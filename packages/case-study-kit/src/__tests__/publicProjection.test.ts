import { describe, expect, test } from "vitest";
import {
  assertNoPrivateEvidenceLeak,
  getPublicFamilyExperiencesProjection,
} from "../publicProjection";

describe("Public Family Experiences Projection — Boundary, Withdrawal & Modeled Graphics", () => {
  test("exports all 6 de-identified pilot parent testimonials for public channels with zero private leaks", () => {
    for (const channel of [
      "web_testimonials",
      "web_case_study",
      "mobile_experiences",
    ] as const) {
      const projection = getPublicFamilyExperiencesProjection({ channel });
      expect(projection.testimonials).toHaveLength(6);
      expect(projection.fallbackToReportingExample).toBe(false);
      expect(projection.reportingExample.evidenceType).toBe(
        "modeled_digital_twin_illustration"
      );
      expect(projection.reportingExample.weeklyReporting.points).toHaveLength(12);
      expect(projection.reportingExample.domainComparison.domains).toHaveLength(5);

      for (const item of projection.testimonials) {
        expect(item.source).toBe("PILOT_PARENT_TESTIMONIAL");
        expect(item.attribution).toBe("Parent in the Aivo pilot");
        expect(item.quote.length).toBeGreaterThan(20);
      }

      const serialized = JSON.stringify(projection);
      expect(() => assertNoPrivateEvidenceLeak(serialized)).not.toThrow();
    }
  });

  test("withdrawing one testimonial removes ONLY that excerpt while retaining the remaining five", () => {
    const projection = getPublicFamilyExperiencesProjection({
      channel: "web_testimonials",
      withdrawnIds: ["PT-03"],
    });

    expect(projection.testimonials).toHaveLength(5);
    expect(projection.testimonials.map((t) => t.id)).not.toContain("PT-03");
    expect(projection.testimonials.map((t) => t.id)).toEqual([
      "PT-01",
      "PT-02",
      "PT-04",
      "PT-05",
      "PT-06",
    ]);
    expect(projection.fallbackToReportingExample).toBe(false);
  });

  test("falls back cleanly to modeled reporting example when all excerpts are withdrawn", () => {
    const projection = getPublicFamilyExperiencesProjection({
      channel: "web_testimonials",
      withdrawnIds: ["PT-01", "PT-02", "PT-03", "PT-04", "PT-05", "PT-06"],
    });

    expect(projection.testimonials).toHaveLength(0);
    expect(projection.fallbackToReportingExample).toBe(true);
    expect(projection.reportingExample.weeklyReporting.points).toHaveLength(12);
    expect(projection.reportingExample.domainComparison.domains).toHaveLength(5);
  });

  test("assertNoPrivateEvidenceLeak catches learner IDs, consent hashes, diagnostic profiles, and NDA partners", () => {
    expect(() => assertNoPrivateEvidenceLeak('{"id":"LRN-1531"}')).toThrow(
      /learner_id/
    );
    expect(() =>
      assertNoPrivateEvidenceLeak('{"consent_record_hash":"release-sha256:abc"}')
    ).toThrow(/consent_record_hash/);
    expect(() =>
      assertNoPrivateEvidenceLeak('{"partner":"Rewired for Autism"}')
    ).toThrow(/nda_partner_name/);
    expect(() =>
      assertNoPrivateEvidenceLeak('{"profile":"Dyslexia & Reading SLD"}')
    ).toThrow(/diagnostic_profile_join/);
    expect(() =>
      assertNoPrivateEvidenceLeak('{"mean_scaffolding_gle":-1.2}')
    ).toThrow(/scaffolding_series_leak/);
  });
});
