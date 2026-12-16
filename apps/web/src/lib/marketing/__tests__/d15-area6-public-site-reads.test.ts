import { describe, it, expect } from "vitest";
import {
  PUBLIC_BRAND_NAME,
  readGovernedPublicClaim,
  readPublicPilotSummary,
  readPublicFamilyExperiences,
} from "../public-site-reads";

const AUTHORING_NOW = new Date("2026-08-15T12:00:00Z");

describe("D15 Area 6 (Public site): governed claims, pilot summary, and verified parent accounts", () => {
  it("B1.13: exports exact brand name 'Aivo Learning'", () => {
    expect(PUBLIC_BRAND_NAME).toBe("Aivo Learning");
  });

  it("Choice 15: readPublicPilotSummary returns verbatim pilot-summary text, disclosure, and 4-week figures", () => {
    const res = readPublicPilotSummary({ now: AUTHORING_NOW });
    expect(res.status).toBe("available");
    if (res.status === "available") {
      expect(res.claimId).toBe("pilot-summary");
      expect(res.disclosure).toMatch(/no comparison group/i);
      expect(res.figures?.source).toMatch(/47 learners/);
      expect(res.figures?.series.weeks).toHaveLength(4);
    }
  });

  it("never renders withdrawn or missing claims (efficacy-metrics, testimonials, unknown)", () => {
    expect(readGovernedPublicClaim("efficacy-metrics", { now: AUTHORING_NOW })).toEqual({
      status: "unavailable",
      claimId: "efficacy-metrics",
      reason: "not_renderable",
    });
    expect(readGovernedPublicClaim("testimonials", { now: AUTHORING_NOW })).toEqual({
      status: "unavailable",
      claimId: "testimonials",
      reason: "not_renderable",
    });
    expect(readGovernedPublicClaim("nonexistent-claim-id", { now: AUTHORING_NOW })).toEqual({
      status: "unavailable",
      claimId: "nonexistent-claim-id",
      reason: "missing",
    });
  });

  it("MT-5: flags pastReview and refuses past-review claims when enforceReviewDate is true", () => {
    const afterReview = new Date("2026-12-16T00:00:00Z");
    const flagged = readGovernedPublicClaim("soc2-status", { now: afterReview });
    expect(flagged.status).toBe("available");
    if (flagged.status === "available") {
      expect(flagged.pastReview).toBe(true);
    }
    const refused = readGovernedPublicClaim("soc2-status", {
      now: afterReview,
      enforceReviewDate: true,
    });
    expect(refused).toEqual({
      status: "unavailable",
      claimId: "soc2-status",
      reason: "past_review",
    });
  });

  it("Choice 16: readPublicFamilyExperiences excludes unverified composite quotes and asserts publication safety", () => {
    const pub = readPublicFamilyExperiences("marketing_web");
    expect(pub.parentAccounts).toEqual([]);
    expect(pub.parentAccountsStatus.state).toBe("awaiting_verified_records");
  });
});
