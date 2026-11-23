// @vitest-environment jsdom
import * as React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>{children}</a>
  ),
}));

import { getValidatedCaseStudyPayload } from "@aivo/case-study-kit";
import { buildParentAccountRegistry, type ParentAccountRecord } from "@aivo/case-study-kit/publication";
import {
  assertNoPrivateEvidenceLeak,
  getPublicFamilyExperiencesProjection,
} from "@aivo/case-study-kit/publicProjection";
import { FamilyExperiencesView } from "../FamilyExperiencesView";
import { SupportCostComparisonTable } from "../../pricing/SupportCostComparisonTable";
import { computeWyzantMonthlyRange } from "@/lib/marketing/support-cost-comparison";
import { planDecision } from "@/lib/marketing/plan-decision";
import type { FamilyPlanVM } from "@/lib/marketing/family-pricing-types";

function makeVerifiedRecords(): ParentAccountRecord[] {
  const payload = getValidatedCaseStudyPayload();
  return buildParentAccountRegistry(payload.parent_testimonials).map((r) => ({
    ...r,
    verificationStatus: "VERIFIED_GUARDIAN_CONSENT",
    consentRecordHash: `sha256-test-verified-${r.id.toLowerCase()}`,
    approvedChannels: ["marketing_web"],
  }));
}

describe("FamilyExperiencesView (/testimonials & /case-study)", () => {
  it("withholds unverified preview testimonials by default while rendering both modeled charts with ZERO private leaks", () => {
    const projection = getPublicFamilyExperiencesProjection({
      channel: "web_testimonials",
    });
    const html = renderToStaticMarkup(<FamilyExperiencesView projection={projection} />);

    expect(html).toContain('data-testid="testimonials-empty-fallback"');
    expect(html).not.toContain('data-testid="public-testimonial-PT-01"');
    expect(html).toContain('data-testid="weekly-reporting-svg"');
    expect(html).toContain('data-testid="domain-comparison-svg"');
    expect(html).not.toContain("/investor-teaser");
    expect(html).not.toContain("/console/pilot-monitor");
    expect(() => assertNoPrivateEvidenceLeak(html)).not.toThrow();
  });

  it("renders all 6 verified pilot parent testimonials and both modeled progress charts with ZERO private data leaks", () => {
    const projection = getPublicFamilyExperiencesProjection({
      channel: "web_testimonials",
      parentAccountRecords: makeVerifiedRecords(),
    });
    const html = renderToStaticMarkup(<FamilyExperiencesView projection={projection} />);

    // All 6 excerpts present
    for (const id of ["PT-01", "PT-02", "PT-03", "PT-04", "PT-05", "PT-06"]) {
      expect(html).toContain(`data-testid="public-testimonial-${id}"`);
    }
    expect(html).toContain("Parent in the Aivo pilot");

    // Modeled charts & print-preserved illustration labels present
    expect(html).toContain('data-testid="weekly-reporting-svg"');
    expect(html).toContain('data-testid="domain-comparison-svg"');
    expect(html).toContain("Illustration • Calibrated digital-twin data");
    expect(html).toContain("Digital-twin illustration • Week 1 vs Week 12");
    expect(html).toContain("View accessible 12-week data table");
    expect(html).toContain("View accessible 5-area data table");

    // Zero internal admin links & zero private evidence leaks
    expect(html).not.toContain("/investor-teaser");
    expect(html).not.toContain("/console/pilot-monitor");
    expect(() => assertNoPrivateEvidenceLeak(html)).not.toThrow();
  });

  it("removes only the withdrawn testimonial while keeping the remaining 5", () => {
    const projection = getPublicFamilyExperiencesProjection({
      channel: "web_case_study",
      withdrawnIds: ["PT-04"],
      parentAccountRecords: makeVerifiedRecords(),
    });
    const html = renderToStaticMarkup(<FamilyExperiencesView projection={projection} />);
    expect(html).not.toContain('data-testid="public-testimonial-PT-04"');
    expect(html).toContain('data-testid="public-testimonial-PT-01"');
    expect(html).toContain('data-testid="public-testimonial-PT-06"');
    expect(html).not.toContain('data-testid="testimonials-empty-fallback"');
  });

  it("renders clean fallback to modeled reporting example when all testimonials are withdrawn", () => {
    const projection = getPublicFamilyExperiencesProjection({
      channel: "web_testimonials",
      withdrawnIds: ["PT-01", "PT-02", "PT-03", "PT-04", "PT-05", "PT-06"],
      parentAccountRecords: makeVerifiedRecords(),
    });
    const html = renderToStaticMarkup(<FamilyExperiencesView projection={projection} />);
    expect(html).toContain('data-testid="testimonials-empty-fallback"');
    expect(html).toContain('data-testid="weekly-reporting-svg"');
    expect(html).toContain('data-testid="domain-comparison-svg"');
  });
});

describe("SupportCostComparisonTable (Nov 20, 2026 U.S. benchmarks)", () => {
  const samplePlans: FamilyPlanVM[] = [
    {
      id: "pro",
      name: "Aivo Pro",
      amountCents: 11900,
      annualAmountCents: null,
      displayPrice: "$119.00",
      annualDisplayPrice: null,
      trialDays: 14,
      requiresCardForTrial: false,
      weeklyMinutes: null,
      coreSubjectCount: 3,
      includedTutorCount: 2,
      selectableSubjectLimit: 2,
      seats: { parent: 2, caregiver: 1, therapist: 0, teacher: 0 },
      selfServeCheckout: true,
      featured: true,
      signupHref: "https://app.aivolearning.com/signup?plan=pro",
      decision: planDecision("pro", { annualAmountCents: null, offerVersion: "2026-11-21.1" }),
    },
    {
      id: "premium",
      name: "Aivo Premium",
      amountCents: 14999,
      annualAmountCents: null,
      displayPrice: "$149.99",
      annualDisplayPrice: null,
      trialDays: 14,
      requiresCardForTrial: false,
      weeklyMinutes: null,
      coreSubjectCount: 16,
      includedTutorCount: 14,
      selectableSubjectLimit: 0,
      seats: { parent: 2, caregiver: 3, therapist: 1, teacher: 1 },
      selfServeCheckout: true,
      featured: false,
      signupHref: "https://app.aivolearning.com/signup?plan=premium",
      decision: planDecision("premium", { annualAmountCents: null, offerVersion: "2026-11-21.1" }),
    },
  ];

  it("verifies exact Wyzant 9% fee arithmetic and renders all 6 rows on desktop and mobile", () => {
    expect(computeWyzantMonthlyRange(2).formattedRange).toBe("$76.30–$130.80/month");
    expect(computeWyzantMonthlyRange(4).formattedRange).toBe("$152.60–$261.60/month");

    const html = renderToStaticMarkup(<SupportCostComparisonTable plans={samplePlans} />);
    expect(html).toContain('data-checked-date="2026-11-20"');
    expect(html).toContain("$0/month");
    expect(html).toContain("$4/month");
    expect(html).toContain("$76.30–$130.80/month");
    expect(html).toContain("$152.60–$261.60/month");
    expect(html).toContain("$119.00/learner/month");
    expect(html).toContain("$149.99/learner/month");
    expect(html).toContain('data-testid="support-cost-comparison-mobile"');
    expect(html).toContain("not summed as savings");
    expect(html).toContain("do not include hired clinical or tutoring labor");
  });

  it("gracefully omits disabled external comparators without breaking Aivo rows", () => {
    const html = renderToStaticMarkup(
      <SupportCostComparisonTable plans={samplePlans} omitComparatorIds={["wyzant-2h", "wyzant-4h"]} />
    );
    expect(html).not.toContain('data-testid="cost-row-wyzant-2h"');
    expect(html).toContain('data-testid="cost-row-khan-academy"');
    expect(html).toContain('data-testid="cost-row-aivo-pro"');
    expect(html).toContain('data-testid="cost-row-aivo-premium"');
  });
});
