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
  tenantId: "tenant-dist-1",
  orgKind: "district",
  displayName: "Lincoln Unified",
  schoolSelection: { kind: "organization" },
};

const SCHOOL_SCOPE: CustomerAdminScope = {
  tenantId: "tenant-dist-1",
  orgKind: "district",
  displayName: "Oakridge Elementary",
  schoolId: "school-1",
  schoolSelection: { kind: "single", schoolId: "school-1" },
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
        remediationPath: "/admin/district/compliance",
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
    expect(activeKpi.comparison.kind).toBe("real");
    if (activeKpi.comparison.kind === "real") {
      expect(activeKpi.comparison.deltaAbsolute).toBe(50);
      expect(activeKpi.comparison.deltaPct).toBe(20);
    }
    // Unobserved day stays empty, never 0
    expect(vm.trend.series[0]!.points[1]).toEqual({ state: "empty" });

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

  it("sponsor home: resolves scope from token role, preserves suppressed/unavailable, and labels 200-row basis", () => {
    expect(resolveSponsorScope({ tenantId: "t1", tokenRole: "DISTRICT_ADMIN" })).toBeNull();
    const scope = resolveSponsorScope({ tenantId: "t-sponsor", tokenRole: "NONPROFIT_ADMIN", displayName: "Hope Foundation" });
    expect(scope).not.toBeNull();

    const payload: SponsorDashboardPayload = {
      seats: {
        purchased: 100,
        assigned: 8,
        active: null,
        dormant: null,
        activityState: "suppressed",
        activityReason: "small_group",
      },
      costPerActiveLearnerUsd: null,
      vouchers: { redeemed: 120, issued: 60, expired: 15, revoked: 5, truncatedToLatest: 200 },
      cohortsState: "ok",
      cohorts: [
        {
          id: "c1",
          name: "North Cohort",
          learnerCount: null,
          countState: "suppressed",
          countReason: "protects_other_group",
          activeRatePct: null,
          usageState: "suppressed",
          usageReason: "protects_other_group",
        },
      ],
      termDaysRemaining: 45,
    };

    const vm = buildRebuiltSponsorHomeViewModel({ scope: scope!, dashboard: payload, readAt: READ_AT });
    const activeKpi = vm.kpis.find((k) => k.id === "sponsor_active_learners")!;
    expect(activeKpi.figure).toEqual({ state: "withheld", reason: "small_group" });
    expect(activeKpi.comparison).toEqual({ kind: "none", reason: "window_withheld" });
    expect(vm.voucherMix.basis).toEqual({ kind: "latest_rows", limit: 200 });
    expect(vm.cohorts.rows[0]!.value).toEqual({ state: "withheld", reason: "protects_other_group" });

    const unavailableVm = buildRebuiltSponsorHomeViewModel({ scope: scope!, dashboard: null, readAt: READ_AT });
    expect(unavailableVm.kpis.every((k) => k.figure.state === "unavailable")).toBe(true);
  });
});
