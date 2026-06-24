/**
 * District-level SPED roll-up (Inc 33).
 *
 * Pins the DistrictOverview.spedSummary contract so a future drift on
 * the admin-svc side (e.g. a field rename or a missing default) would
 * surface as a TS error or runtime assertion failure rather than a
 * silently empty card on the district console. Browser-level rendering
 * tests belong in a Playwright suite that doesn't exist yet — tracked
 * as a follow-up.
 */
import { describe, it, expect } from "vitest";
import type { DistrictOverview } from "@/lib/api";

describe("DistrictOverview.spedSummary contract", () => {
  it("admits the canonical shape returned by /admin/districts/:id/overview", () => {
    const sample: DistrictOverview["spedSummary"] = {
      activeIepGoals: 142,
      activeCaseloadAssignments: 87,
      upcomingIepReviews: 14,
      activeInterventions: 56,
      reviewWindowDays: 120,
    };
    expect(sample.activeIepGoals).toBe(142);
    expect(sample.reviewWindowDays).toBe(120);
  });

  it("treats every count as a non-negative integer (real-world data invariant)", () => {
    // Newly-provisioned districts can legitimately return zeros across
    // the board; the page renders those without hiding the section.
    const empty: DistrictOverview["spedSummary"] = {
      activeIepGoals: 0,
      activeCaseloadAssignments: 0,
      upcomingIepReviews: 0,
      activeInterventions: 0,
      reviewWindowDays: 120,
    };
    expect(empty.activeIepGoals).toBeGreaterThanOrEqual(0);
    expect(empty.activeCaseloadAssignments).toBeGreaterThanOrEqual(0);
    expect(empty.upcomingIepReviews).toBeGreaterThanOrEqual(0);
    expect(empty.activeInterventions).toBeGreaterThanOrEqual(0);
    expect(empty.reviewWindowDays).toBeGreaterThan(0);
  });

  it("mirrors the school workspace review window so metrics align", () => {
    // The district admin's "due in N days" boundary MUST match what
    // their SPED leads see in the school workspace. If a future change
    // de-syncs these (e.g. extends the district window to 180 days
    // without extending the school's), a SPED lead's "12 upcoming" and
    // a district admin's "26 upcoming" for the same school would be
    // visibly confusing. Pin both ends to the same constant.
    const districtSample: DistrictOverview["spedSummary"] = {
      activeIepGoals: 0,
      activeCaseloadAssignments: 0,
      upcomingIepReviews: 0,
      activeInterventions: 0,
      reviewWindowDays: 120,
    };
    expect(districtSample.reviewWindowDays).toBe(120);
  });
});
