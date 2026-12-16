import { describe, expect, it } from "vitest";
import { KPI_COMPARISON_NONE_REASONS } from "@aivo/admin-contracts";
import {
  buildRebuiltDistrictHomeViewModel,
  buildRebuiltSchoolHomeViewModel,
  buildRebuiltSpedHomeViewModel,
  buildRebuiltSponsorHomeViewModel,
  capAttention,
  defaultRebuiltHostLabels,
  resolveSponsorScope,
  type SponsorDashboardPayload,
} from "../index";
import type { DistrictSourceBag } from "../../sources/district";
import type { SchoolSourceBag } from "../../sources/school";
import type { SpedSourceBag } from "../../sources/sped";
import type { CustomerAdminScope } from "../../types";

const READ_AT = "2026-12-16T00:00:00.000Z";

const DISTRICT_SCOPE: CustomerAdminScope = {
  kind: "organization",
  tenantId: "tenant-dist-1",
  orgKind: "district",
  displayName: "Lincoln Unified",
};

const SCHOOL_SCOPE: CustomerAdminScope = {
  kind: "school",
  tenantId: "tenant-dist-1",
  orgKind: "district",
  displayName: "Oakridge Elementary",
  schoolId: "school-1",
};

function okEnvelope<T>(data: T, source = "test") {
  return { state: "ok" as const, data, source, readAt: READ_AT };
}

describe("D14 Step 3 rebuilt home builders", () => {
  it("provides all 9 change.omitted sentences and privacy-safe small_group wording", () => {
    const labels = defaultRebuiltHostLabels();
    for (const reason of KPI_COMPARISON_NONE_REASONS) {
      expect(labels.change.omitted[reason]).toBeTruthy();
    }
    // Condition 1 / lead-status.md:661: must NOT say the group itself is under 5.
    expect(labels.withheld.small_group.toLowerCase()).not.toContain("under 5");
    expect(labels.withheld.small_group.toLowerCase()).not.toContain("fewer than 5");
    expect(labels.withheld.small_group.toLowerCase()).not.toContain("under five");
  });

  it("caps attention strip to 3 items with overflowCount and overflowHref", () => {
    const strip = capAttention(
      [
        { id: "1", severity: "critical", title: "A", detail: "a" },
        { id: "2", severity: "warning", title: "B", detail: "b" },
        { id: "3", severity: "warning", title: "C", detail: "c" },
        { id: "4", severity: "notice", title: "D", detail: "d" },
      ],
      "/admin/district/activity",
    );
    expect(strip.items).toHaveLength(3);
    expect(strip.overflowCount).toBe(1);
    expect(strip.overflowHref).toBe("/admin/district/activity");
  });

  it("district home: emits real comparisons when Item 1.1 fields are present and handles stale/unavailable", () => {
    const bag: DistrictSourceBag = {
      organizationSummary: okEnvelope({ name: "Lincoln Unified", orgKind: "district", seatLimit: 500 }),
      learners: okEnvelope({ total: 400, delta30d: 25 }),
      schools: okEnvelope({ total: 8, delta30d: 1 }),
      compliance: okEnvelope({
        state: "configured",
        score: 92,
        calculationVersion: "v1",
        controlModel: [],
        includedControls: [],
        excludedControls: [],
        weights: {},
        missingEvidence: [],
        reasonCode: "ok",
        remediationPath: "/admin/compliance",
      }),
      participationTrend: okEnvelope({
        windowDays: 30,
        hasTrend: true,
        observedTrendDays: 2,
        trendDays: [
          { day: "2026-12-14", observed: true, mastery: 78, onTrack: 81, atRisk: 12, needsSupport: 7 },
          { day: "2026-12-15", observed: false, mastery: null, onTrack: null, atRisk: null, needsSupport: null },
        ],
      }),
      learnersBySchool: okEnvelope({
        total: 400,
        slices: [{ schoolId: "s1", name: "Oakridge", kind: "school", learners: 250 }],
      }),
    };

    const vm = buildRebuiltDistrictHomeViewModel({
      bag,
      scope: DISTRICT_SCOPE,
      period: "30d",
      readAt: READ_AT,
      learnerActivity: {
        activeInPeriod: 300,
        previousActiveInPeriod: 250,
        newInPeriod: 25,
        previousNewInPeriod: 20,
        previousWindow: {
          windowStart: "2026-10-17T00:00:00.000Z",
          windowEnd: "2026-11-16T00:00:00.000Z",
        },
        activityState: "ok",
      },
    });

    expect(vm.asOf.label).toContain("UTC");
    const activeKpi = vm.kpis.find((k) => k.id === "active_learners")!;
    expect(activeKpi.figure).toEqual({ state: "ok", value: 300 });
    // E4: Active learners must NOT carry the mastery series as a sparkline.
    expect(activeKpi.series).toBeUndefined();
    expect(activeKpi.comparison.kind).toBe("real");
    if (activeKpi.comparison.kind === "real") {
      expect(activeKpi.comparison.deltaAbsolute).toBe(50);
      expect(activeKpi.comparison.deltaPct).toBe(20);
    }
    // Unobserved day stays empty, never 0
    expect(vm.trend.series[0]!.points[1]).toEqual({ state: "empty" });

    // E4: Without includeActivity, Active learners is "not read" (not_configured),
    // distinct from a failed read ("unavailable"); New learners on 7d does NOT fall back to 30d delta.
    const noAct7dVm = buildRebuiltDistrictHomeViewModel({
      bag: {
        ...bag,
        participationTrend: okEnvelope({ windowDays: 7, hasTrend: false, observedTrendDays: 0, trendDays: [] }),
      },
      scope: DISTRICT_SCOPE,
      period: "7d",
      readAt: READ_AT,
    });
    expect(noAct7dVm.kpis.find((k) => k.id === "active_learners")!.figure).toEqual({ state: "not_configured" });
    expect(noAct7dVm.kpis.find((k) => k.id === "new_learners")!.figure).toEqual({ state: "not_configured" });

    // Stale learners source must suppress comparison with stale_current_value
    const staleVm = buildRebuiltDistrictHomeViewModel({
      bag: {
        ...bag,
        learners: { state: "stale", data: { total: 400, delta30d: 25 }, source: "test", readAt: READ_AT, sourceAsOf: "2026-12-15T12:00:00.000Z" },
      },
      scope: DISTRICT_SCOPE,
      period: "30d",
      readAt: READ_AT,
      learnerActivity: { activeInPeriod: 300, previousActiveInPeriod: 250, activityState: "ok" },
    });
    expect(staleVm.kpis.find((k) => k.id === "active_learners")!.comparison).toEqual({
      kind: "none",
      reason: "stale_current_value",
    });

    // Unavailable activityState degrades only active_learners
    const failActVm = buildRebuiltDistrictHomeViewModel({
      bag,
      scope: DISTRICT_SCOPE,
      period: "30d",
      readAt: READ_AT,
      learnerActivity: { activityState: "unavailable", activeInPeriod: null, previousActiveInPeriod: null },
    });
    expect(failActVm.kpis.find((k) => k.id === "active_learners")!.figure).toEqual({ state: "unavailable" });
    expect(failActVm.kpis.find((k) => k.id === "enrolled_learners")!.figure).toEqual({ state: "ok", value: 400 });
  });

  it("Condition 8 proof: NO learner name appears anywhere in rebuilt school or SPED view models", () => {
    const NAMED_LEARNERS = ["Amina Okafor", "Mateo Silva", "Priya Nair"];
    const reviews = NAMED_LEARNERS.map((learnerName, i) => ({
      learnerId: `learner-${i + 1}`,
      learnerName,
      reviewDate: "2026-12-20",
      daysUntilReview: i === 0 ? -4 : (i + 1) * 5,
      overdue: i === 0,
      lifecycleState: "ACTIVE",
    }));

    const schoolBag: SchoolSourceBag = {
      schoolSummary: okEnvelope({ name: "Oakridge Elementary" }),
      learners: okEnvelope({ total: 120, new30d: 8, supportBreakdown: null }),
      staff: okEnvelope({ total: 14 }),
      lessonActivity: okEnvelope({
        completionRate: 84,
        hasLessonActivity: true,
        sessionsInWindow: 310,
        termTrend: [{ day: "2026-12-15", sessions: 20, completionRate: 85 }],
        windowDays: 30,
      }),
      schoolIep: okEnvelope({
        activeIepGoals: 18,
        upcomingReviews: reviews,
        windows: { activeIeps: 18, reviewsOverdue: 1, reviewsDue7: 0, reviewsDue30: 2, reviewsDue120: 2, windowDays: 120 },
      }),
      classHealth: okEnvelope([
        {
          id: "c1",
          name: "Grade 4 Math",
          grade: "4",
          teacherName: "Ms. Rivera",
          learners: 22,
          avgMastery: 79,
          assignmentsDue: 2,
          iepLearners: 3,
          completionRate: 85,
          status: "on_track",
        },
      ]),
    };

    const schoolVm = buildRebuiltSchoolHomeViewModel({
      bag: schoolBag,
      scope: SCHOOL_SCOPE,
      period: "30d",
      readAt: READ_AT,
      previousWindow: {
        activeLearnersInPeriod: 95,
        previousActiveLearnersInPeriod: 80,
        previousCompletionRate: 78,
        previousSessionsInWindow: 280,
        previousWindow: {
          windowStart: "2026-10-17T00:00:00.000Z",
          windowEnd: "2026-11-16T00:00:00.000Z",
        },
        previousWindowState: "ok",
      },
    });

    const spedBag: SpedSourceBag = {
      reviewDeadlines: okEnvelope({
        activeIepGoals: 18,
        upcomingReviews: reviews,
        windows: { activeIeps: 18, reviewsOverdue: 1, reviewsDue7: 0, reviewsDue30: 2, reviewsDue120: 2, windowDays: 120 },
      }),
      interventions: okEnvelope({
        activeTotal: 9,
        inHistogram: 9,
        truncated: false,
        byTier: [{ tier: 2, count: 9 }],
        recent: [],
      }),
      consent: okEnvelope({
        activeTotal: 15,
        revokedTotal: 0,
        consentGapCount: 2,
        byType: [],
        recent: [],
      }),
    };

    const spedVm = buildRebuiltSpedHomeViewModel({
      bag: spedBag,
      scope: SCHOOL_SCOPE,
      period: "30d",
      readAt: READ_AT,
    });

    const serializedSchool = JSON.stringify(schoolVm);
    const serializedSped = JSON.stringify(spedVm);
    for (const name of NAMED_LEARNERS) {
      expect(serializedSchool).not.toContain(name);
      expect(serializedSped).not.toContain(name);
    }
    expect(schoolVm.planReviewsQueue.rows).toHaveLength(3);
    expect(spedVm.planReviewsQueue.rows).toHaveLength(3);
    expect(schoolVm.planReviewsQueue.queueHref).toBe("/admin/school/sped/reviews");
    expect(spedVm.planReviewsQueue.queueHref).toBe("/admin/school/sped/reviews");
  });

  it("E4: SPED bar segments sum to total under basis=complete and absent windows never fall back to 0 or preview list", () => {
    const spedBag: SpedSourceBag = {
      reviewDeadlines: okEnvelope({
        activeIepGoals: 24,
        upcomingReviews: [
          { learnerId: "l1", learnerName: "Hidden", reviewDate: "2026-12-18", daysUntilReview: 2, overdue: false, lifecycleState: "ACTIVE" },
        ],
        windows: {
          activeIeps: 24,
          reviewsOverdue: 3,
          reviewsDue7: 4,
          reviewsDue30: 10, // includes the 4 due in 7d -> 8–30d must be 6, NOT 10
          reviewsDue120: 17, // 31–120d must be 7
          windowDays: 120,
        },
      }),
    };
    const vm = buildRebuiltSpedHomeViewModel({
      bag: spedBag,
      scope: SCHOOL_SCOPE,
      period: "30d",
      readAt: READ_AT,
    });
    expect(vm.reviewDeadlineMix.basis).toEqual({ kind: "complete" });
    expect(vm.reviewDeadlineMix.total).toEqual({ state: "ok", value: 20 });
    const due8to30 = vm.reviewDeadlineMix.segments.find((s) => s.id === "due_30d")!;
    expect(due8to30.value).toEqual({ state: "ok", value: 6 });
    const sum = vm.reviewDeadlineMix.segments.reduce(
      (acc, s) => acc + (s.value.state === "ok" ? s.value.value : 0),
      0,
    );
    expect(sum).toBe(20);

    // Absent windows must NOT fabricate 0 or count from upcomingReviews preview list
    const absentVm = buildRebuiltSpedHomeViewModel({
      bag: {
        reviewDeadlines: okEnvelope({
          activeIepGoals: 24,
          upcomingReviews: [
            { learnerId: "l1", learnerName: "Hidden", reviewDate: "2026-12-10", daysUntilReview: -6, overdue: true, lifecycleState: "ACTIVE" },
          ],
          windows: null,
        }),
      },
      scope: SCHOOL_SCOPE,
      period: "30d",
      readAt: READ_AT,
    });
    expect(absentVm.kpis.find((k) => k.id === "sped_reviews_overdue")!.figure).toEqual({ state: "not_configured" });
    expect(absentVm.reviewDeadlineMix.total).toEqual({ state: "not_configured" });
  });

  it("E4: school home never falls back Active learners to sessionsInWindow and labels term/year accurately", () => {
    const baseBag: SchoolSourceBag = {
      schoolSummary: okEnvelope({ name: "Oakridge" }),
      learners: okEnvelope({ total: 100, new30d: 4, supportBreakdown: null }),
      lessonActivity: okEnvelope({
        completionRate: 80,
        hasLessonActivity: true,
        sessionsInWindow: 310,
        termTrend: [{ day: "2026-12-15", sessions: 20, completionRate: 80 }],
        windowDays: 64,
      }),
    };
    const termVm = buildRebuiltSchoolHomeViewModel({
      bag: baseBag,
      scope: SCHOOL_SCOPE,
      period: "term",
      readAt: READ_AT,
    });
    expect(termVm.periodLabel).toBe("This term (64 days, UTC)");
    // Must NOT fall back to 310 sessionsInWindow
    expect(termVm.kpis.find((k) => k.id === "school_active_learners")!.figure).toEqual({ state: "not_configured" });
    // No comparison => no sparkline on completion rate
    expect(termVm.kpis.find((k) => k.id === "school_completion_rate")!.series).toBeUndefined();

    const yearVm = buildRebuiltSchoolHomeViewModel({
      bag: baseBag,
      scope: SCHOOL_SCOPE,
      period: "year",
      readAt: READ_AT,
    });
    expect(yearVm.periodLabel).toBe("This school year (64 days, UTC)");
  });

  it("sponsor home: consumes real buildSponsorDashboard shape, exact suppression reasons, cohort sharePct, and 200-row basis", () => {
    expect(resolveSponsorScope({ tenantId: "t1", tokenRole: "DISTRICT_ADMIN" })).toBeNull();
    const scope = resolveSponsorScope({ tenantId: "t-sponsor", tokenRole: "NONPROFIT_ADMIN", displayName: "Hope Foundation" });
    expect(scope).not.toBeNull();

    const payload: SponsorDashboardPayload = {
      seats: {
        bought: 100,
        assigned: 40,
        active: null,
        dormant: null,
        available: 60,
        waitlisted: 0,
        activityState: "suppressed",
        activitySuppressed: true,
        activitySuppressionReason: "small_cell_n_lt_5",
      },
      economics: {
        currency: "usd",
        perSeatCents: 12000,
        totalContractCents: 1200000,
        costPerActiveLearnerCents: null,
        costPerActiveLearnerState: "suppressed",
      },
      term: { status: "active", startsAt: null, endsAt: null, graceEndsAt: null, daysRemaining: 45 },
      vouchers: { redeemed: 120, issued: 60, expired: 15, revoked: 5, truncatedToLatest: 200 },
      cohortsState: "ok",
      cohorts: [
        {
          cohortId: "c1",
          cohortName: "North Cohort",
          learnerCount: 10,
          state: "ok",
          suppressionReason: null,
          usageState: "ok",
          usageSuppressionReason: null,
          attendanceRatePct: 92,
        },
        {
          cohortId: "c2",
          cohortName: "East Cohort",
          learnerCount: null,
          state: "suppressed",
          suppressionReason: "complementary_region_lt_5",
          usageState: "suppressed",
          usageSuppressionReason: "pair_lt_5",
          attendanceRatePct: null,
        },
        {
          cohortId: "c3",
          cohortName: "West Cohort",
          learnerCount: null,
          state: "suppressed",
          suppressionReason: "cohort_usage_withheld",
          usageState: "suppressed",
          usageSuppressionReason: "cohort_usage_withheld",
          attendanceRatePct: null,
        },
      ],
    };

    const vm = buildRebuiltSponsorHomeViewModel({ scope: scope!, dashboard: payload, readAt: READ_AT });
    const activeKpi = vm.kpis.find((k) => k.id === "sponsor_active_learners")!;
    expect(activeKpi.figure).toEqual({ state: "withheld", reason: "small_group" });
    expect(activeKpi.comparison).toEqual({ kind: "none", reason: "window_withheld" });
    expect(vm.voucherMix.basis).toEqual({ kind: "latest_rows", limit: 200 });
    // sharePct is 10 / 40 = 25% of total assigned learners, NOT attendanceRatePct (92%)
    expect(vm.cohorts.rows[0]!.sharePct).toEqual({ state: "ok", value: 25 });
    expect(vm.cohorts.rows[1]!.value).toEqual({ state: "withheld", reason: "protects_other_group" });
    expect(vm.cohorts.rows[2]!.value).toEqual({ state: "withheld", reason: "below_source_threshold" });
    expect(Object.keys(vm.suppressionReasonCopy).sort()).toEqual([
      "cohort_usage_withheld",
      "complementary_region_lt_5",
      "pair_lt_5",
      "small_cell_n_lt_5",
    ]);

    const unavailableVm = buildRebuiltSponsorHomeViewModel({ scope: scope!, dashboard: null, readAt: READ_AT });
    expect(unavailableVm.kpis.every((k) => k.figure.state === "unavailable")).toBe(true);

    // Optional dashboard.economics: when absent (adapter does not supply it yet),
    // costPerActiveLearner returns not_configured instead of throwing or inventing 0.
    const { economics: _omitted, ...withoutEconomics } = payload;
    const noEconVm = buildRebuiltSponsorHomeViewModel({
      scope: scope!,
      dashboard: withoutEconomics,
      readAt: READ_AT,
    });
    expect(noEconVm.kpis.find((k) => k.id === "sponsor_cost_per_active")!.figure).toEqual({
      state: "not_configured",
    });
  });

  it("never falls back to another figure when service windows are absent and handles cumulative review windows honestly", () => {
    // Missing windows in SPED must NOT fall back to activeIepGoals; in School must NOT fall back to upcomingReviews.length.
    const spedNoWin = buildRebuiltSpedHomeViewModel({
      bag: {
        reviewDeadlines: okEnvelope({
          activeIepGoals: 18,
          windows: null,
          upcomingReviews: [
            { learnerId: "l1", learnerName: "A", reviewDate: "2026-12-20", daysUntilReview: 4, overdue: false },
          ],
        }),
        interventions: okEnvelope({ activeTotal: 5, inHistogram: 5, truncated: false, byTier: [], recent: [] }),
        consent: okEnvelope({ activeTotal: 10, revokedTotal: 0, consentGapCount: 0, byType: [], recent: [] }),
      },
      scope: SCHOOL_SCOPE,
      period: "30d",
      readAt: READ_AT,
    });
    expect(spedNoWin.kpis.find((k) => k.id === "sped_active_ieps")!.figure).toEqual({ state: "not_configured" });
    expect(spedNoWin.kpis.find((k) => k.id === "sped_reviews_overdue")!.figure).toEqual({ state: "not_configured" });

    const schoolNoWin = buildRebuiltSchoolHomeViewModel({
      bag: {
        schoolSummary: okEnvelope({
          totalLearners: 10,
          activeLearners: 8,
          totalTeachers: 2,
          avgMastery: 75,
          avgCompletion: 80,
          sessionsInWindow: 20,
          termTrend: [],
          windowDays: 30,
        }),
        schoolIep: okEnvelope({
          activeIepGoals: 18,
          windows: null,
          upcomingReviews: [
            { learnerId: "l1", learnerName: "A", reviewDate: "2026-12-20", daysUntilReview: 4, overdue: false },
          ],
        }),
        classHealth: okEnvelope([]),
      },
      scope: SCHOOL_SCOPE,
      period: "30d",
      readAt: READ_AT,
    });
    expect(schoolNoWin.planReviewsQueue.totalObligations).toEqual({ state: "not_configured" });

    // Real cumulative service distribution (school-overview.ts:435-451):
    // reviewsDue7=3 ([now, +7d)), reviewsDue30=8 ([now, +30d)), reviewsDue120=14 ([now, +120d))
    // => bands: overdue=2, due7=3, due8to30=5, due31to120=6 (sum = 16).
    const spedCumulative = buildRebuiltSpedHomeViewModel({
      bag: {
        reviewDeadlines: okEnvelope({
          activeIepGoals: 25,
          upcomingReviews: [],
          windows: { activeIeps: 20, reviewsOverdue: 2, reviewsDue7: 3, reviewsDue30: 8, reviewsDue120: 14, windowDays: 120 },
        }),
        interventions: okEnvelope({ activeTotal: 5, inHistogram: 5, truncated: false, byTier: [], recent: [] }),
        consent: okEnvelope({ activeTotal: 10, revokedTotal: 0, consentGapCount: 0, byType: [], recent: [] }),
      },
      scope: SCHOOL_SCOPE,
      period: "30d",
      readAt: READ_AT,
    });
    expect(spedCumulative.reviewDeadlineMix.segments.map((s) => s.value)).toEqual([
      { state: "ok", value: 2 },
      { state: "ok", value: 3 },
      { state: "ok", value: 5 },
      { state: "ok", value: 6 },
    ]);

    // Inconsistent window (reviewsDue30 < reviewsDue7): must reject with unavailable rather than negative band.
    const spedInconsistent = buildRebuiltSpedHomeViewModel({
      bag: {
        reviewDeadlines: okEnvelope({
          activeIepGoals: 25,
          upcomingReviews: [],
          windows: { activeIeps: 20, reviewsOverdue: 1, reviewsDue7: 9, reviewsDue30: 4, reviewsDue120: 10, windowDays: 120 },
        }),
        interventions: okEnvelope({ activeTotal: 5, inHistogram: 5, truncated: false, byTier: [], recent: [] }),
        consent: okEnvelope({ activeTotal: 10, revokedTotal: 0, consentGapCount: 0, byType: [], recent: [] }),
      },
      scope: SCHOOL_SCOPE,
      period: "30d",
      readAt: READ_AT,
    });
    expect(spedInconsistent.reviewDeadlineMix.segments.every((s) => s.value.state === "unavailable")).toBe(true);
  });
});
