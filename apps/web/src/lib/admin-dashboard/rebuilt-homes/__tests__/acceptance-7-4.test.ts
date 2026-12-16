import { describe, expect, it } from "vitest";
import { toDashboardValue } from "../shared";
import { buildRebuiltSpedHomeViewModel } from "../sped-home";
import { buildRebuiltSchoolHomeViewModel } from "../school-home";
import { buildRebuiltDistrictHomeViewModel } from "../district-home";
import {
  buildRebuiltSponsorHomeViewModel,
  resolveSponsorScope,
  SPONSOR_SUPPRESSION_REASON_COPY,
  type SponsorDashboardPayload,
} from "../sponsor-home";
import type { CustomerAdminScope } from "../../types";

const READ_AT = "2026-12-16T21:00:00.000Z";
const SCHOOL_SCOPE: CustomerAdminScope = {
  kind: "school",
  orgKind: "district",
  tenantId: "t-1",
  schoolId: "s-1",
  displayName: "Oak Elementary",
};
const DISTRICT_SCOPE: CustomerAdminScope = {
  kind: "organization",
  orgKind: "district",
  tenantId: "t-1",
  displayName: "Metro USD",
};

function ok<T>(data: T): any {
  return { state: "ok", data, readAt: READ_AT, sourceLabel: "test" };
}

describe("7.4 Shared customer builder fixes", () => {
  it("toDashboardValue(undefined) returns not_configured (not read), never unavailable (failed)", () => {
    expect(toDashboardValue(undefined, () => 1)).toEqual({ state: "not_configured" });
  });
});

describe("7.4 Special Education home owed fixes", () => {
  it("marks unrequested interventions/consent as not_configured, labels overdue as past 365 days, fixes Due today boundary, and suppresses attention on inconsistentWindow", () => {
    const vm = buildRebuiltSpedHomeViewModel({
      scope: SCHOOL_SCOPE,
      period: "30d",
      readAt: READ_AT,
      bag: {
        reviewDeadlines: ok({
          windows: { activeIeps: 12, reviewsOverdue: 2, reviewsDue7: 3, reviewsDue30: 5, reviewsDue120: 8 },
          upcomingReviews: [
            { learnerName: "Late Child", reviewDate: "2026-12-16T15:00:00.000Z", daysUntilReview: 0, overdue: false },
            { learnerName: "Later Today Child", reviewDate: "2026-12-16T23:00:00.000Z", daysUntilReview: 0, overdue: false },
          ],
        }),
      } as any,
    });

    expect(vm.kpis.find((k) => k.id === "sped_active_interventions")?.figure).toEqual({ state: "not_configured" });
    expect(vm.kpis.find((k) => k.id === "sped_consent_active")?.figure).toEqual({ state: "not_configured" });
    expect(vm.kpis.find((k) => k.id === "sped_reviews_overdue")?.label).toContain("365 days");
    expect(vm.attention.items.find((a) => a.id === "sped-overdue")?.detail).toContain("365 days");
    // 6 hours before readAt => Overdue (< 1 day); 6 hours after readAt => Due today
    expect(vm.planReviewsQueue.rows[0]?.dueLabel).toBe("Overdue (< 1 day)");
    expect(vm.planReviewsQueue.rows[1]?.dueLabel).toBe("Due today");
    expect(vm.planReviewsQueue.sourceState).toBe("ok");

    const inconsistent = buildRebuiltSpedHomeViewModel({
      scope: SCHOOL_SCOPE,
      period: "30d",
      readAt: READ_AT,
      bag: {
        reviewDeadlines: ok({
          windows: { activeIeps: 12, reviewsOverdue: 2, reviewsDue7: 5, reviewsDue30: 3, reviewsDue120: 8 },
          upcomingReviews: [],
        }),
      } as any,
    });
    expect(inconsistent.attention.items.find((a) => a.id === "sped-overdue")).toBeUndefined();
    expect(inconsistent.attention.items.find((a) => a.id === "sped-due-7d")).toBeUndefined();
  });
});

describe("7.4 School home acceptance fixes", () => {
  it("labels unresolved term calendar as fallback 30-day window, gives no_data class neutral tone, uses missing_earlier_window when previous window is read and empty, and preserves panel sourceState", () => {
    const vm = buildRebuiltSchoolHomeViewModel({
      scope: SCHOOL_SCOPE,
      period: "term",
      readAt: READ_AT,
      bag: {
        periodResolution: {
          requested: "term",
          resolved: false,
          windowDays: 30,
          source: "fixed",
          reasonCode: "no_term_calendar",
        },
        learners: ok({ total: 120 }),
        staff: ok({ total: 14 }),
        lessonActivity: ok({
          windowDays: 30,
          completionRate: 78,
          activeLearnersInPeriod: 90,
          previousWindowState: "ok",
          previousCompletionRate: null,
          previousActiveLearnersInPeriod: null,
          termTrend: [],
        }),
        classHealth: ok([
          { id: "c1", name: "Room 101", avgMastery: null, status: "no_data" },
          { id: "c2", name: "Room 102", avgMastery: 52, status: "needs_support" },
        ]),
        schoolIep: { state: "unavailable", data: null, readAt: READ_AT, sourceLabel: "test", reasonCode: "upstream_503" },
      } as any,
    });

    expect(vm.periodLabel).toBe("Last 30 days (UTC, no term calendar found)");
    expect(vm.kpis.find((k) => k.id === "school_overdue_reviews")?.label).toContain("365 days");
    expect(vm.classHealth.rows[0]?.tone).toBe("neutral");

    // 7.5.3: calendar_unreadable (failed read) must NOT print "no term calendar found"
    const failedCalendarVm = buildRebuiltSchoolHomeViewModel({
      scope: SCHOOL_SCOPE,
      period: "term",
      readAt: READ_AT,
      bag: {
        periodResolution: {
          requested: "term",
          resolved: false,
          windowDays: 30,
          source: "fixed",
          reasonCode: "calendar_unreadable",
        },
      } as any,
    });
    expect(failedCalendarVm.periodLabel).toBe("Last 30 days (UTC, term calendar unavailable)");
    expect(vm.kpis.find((k) => k.id === "school_completion_rate")?.comparison).toEqual({
      kind: "none",
      reason: "missing_earlier_window",
    });
    expect(vm.attention.items.find((a) => a.id === "school-classes-support")?.detail).toContain(
      "mastery or completion target",
    );
    expect(vm.planReviewsQueue.sourceState).toBe("unavailable");
    expect(vm.planReviewsQueue.sourceReason).toBe("upstream_503");
  });
});

describe("7.4 District home acceptance fixes", () => {
  it("uses periodResolution.windowDays when trend is unavailable, names overdue+upcoming window on SPED attention, and reads compliance envelope not_configured", () => {
    const vm = buildRebuiltDistrictHomeViewModel({
      scope: DISTRICT_SCOPE,
      period: "term",
      readAt: READ_AT,
      bag: {
        periodResolution: {
          requested: "term",
          resolved: true,
          windowDays: 120,
          source: "school_calendar_terms",
        },
        learners: ok({
          total: 500,
          newInPeriod: 42,
          previousNewInPeriod: 35,
          previousWindow: { windowStart: "2026-04-01T00:00:00Z", windowEnd: "2026-08-01T00:00:00Z" },
        }),
        schools: ok({ total: 6 }),
        participationTrend: { state: "unavailable", data: null, readAt: READ_AT, sourceLabel: "test", reasonCode: "timeout" },
        compliance: { state: "not_configured", data: null, readAt: READ_AT, sourceLabel: "test" },
        districtSped: ok({ upcomingIepReviews: 9 }),
      } as any,
    });

    expect(vm.periodLabel).toBe("This term (120 days, UTC)");
    expect(vm.trend.sourceState).toBe("unavailable");
    expect(vm.trend.sourceReason).toBe("timeout");
    const spedAttn = vm.attention.items.find((a) => a.id === "district-sped-reviews");
    expect(spedAttn?.title).toBe("IEP reviews due or overdue");
    expect(spedAttn?.detail).toContain("365 days");
    expect(spedAttn?.detail).toContain("120 days");
    expect(vm.attention.items.find((a) => a.id === "district-compliance-setup")).toBeDefined();
    expect(vm.kpis.find((k) => k.id === "new_learners")?.comparison.kind).toBe("real");

    // 7.5.3: period "term" without periodResolution must NOT claim "This term (90 days)"
    const missingPrVm = buildRebuiltDistrictHomeViewModel({
      scope: DISTRICT_SCOPE,
      period: "term",
      readAt: READ_AT,
      bag: {} as any,
    });
    expect(missingPrVm.periodLabel).toBe("Current term (window unavailable)");

    const yearUnresolvedVm = buildRebuiltDistrictHomeViewModel({
      scope: DISTRICT_SCOPE,
      period: "year",
      readAt: READ_AT,
      bag: {
        periodResolution: {
          requested: "year",
          resolved: false,
          windowDays: 30,
          source: "fixed",
          reasonCode: "calendar_unreadable",
        },
      } as any,
    });
    expect(yearUnresolvedVm.periodLabel).toBe("Last 30 days (UTC, school-year calendar unavailable)");
  });
});

describe("7.4 Sponsor home acceptance fixes (from real buildSponsorDashboard output)", () => {
  it("attaches small_cell_pair_lt_5 sentence directly to withheld figures, marks absent cohorts & vouchers not_configured, uses service 30d window, and shows ended term cleanly", () => {
    const scope = resolveSponsorScope({ tenantId: "t-sp", tokenRole: "NONPROFIT_ADMIN" })!;
    // Real buildSponsorDashboard response shape: includes `economics`, no `vouchers`, no `cohorts`, no `cohortsState`
    const realDashboard: SponsorDashboardPayload = {
      seats: {
        bought: 50,
        assigned: 40,
        active: null,
        dormant: null,
        available: 10,
        waitlisted: 0,
        activityState: "suppressed",
        activitySuppressed: true,
        activitySuppressionReason: "small_cell_pair_lt_5",
      },
      economics: {
        currency: "usd",
        perSeatCents: 12000,
        totalContractCents: 600000,
        costPerActiveLearnerCents: null,
        costPerActiveLearnerState: "suppressed",
      },
      term: {
        status: "expired",
        startsAt: "2025-12-10T00:00:00.000Z",
        endsAt: "2026-12-10T00:00:00.000Z",
        daysRemaining: -6,
      },
    };

    const vm = buildRebuiltSponsorHomeViewModel({ scope, dashboard: realDashboard, readAt: READ_AT });
    expect(vm.periodLabel).toBe("Last 30 days (UTC)");
    const activeKpi = vm.kpis.find((k) => k.id === "sponsor_active_learners");
    expect(activeKpi?.figure).toEqual({ state: "withheld", reason: "protects_other_group" });
    expect(activeKpi?.suppressionReason).toBe("small_cell_pair_lt_5");
    expect(activeKpi?.suppressionSentence).toBe(SPONSOR_SUPPRESSION_REASON_COPY.small_cell_pair_lt_5);
    expect(vm.cohorts.sourceState).toBe("not_configured");
    expect(vm.voucherMix.sourceState).toBe("not_configured");

    const termKpi = vm.kpis.find((k) => k.id === "sponsor_term_remaining");
    expect(termKpi?.label).toBe("Sponsorship term ended");
    // 7.5.3: ended term shows no substitute 0 figure
    expect(termKpi?.figure).toEqual({ state: "empty" });
    const termAttn = vm.attention.items.find((a) => a.id === "sponsor-term-ended");
    expect(termAttn?.detail).toBe("Sponsorship term ended 6 days ago");
    expect(JSON.stringify(vm)).not.toContain("-6 days");

    // 7.5.3: single ended signal — status: expired with positive daysRemaining still shows ended in both KPI & attention
    const expiredPositiveVm = buildRebuiltSponsorHomeViewModel({
      scope,
      dashboard: {
        ...realDashboard,
        term: { status: "expired", startsAt: null, endsAt: null, daysRemaining: 12 },
      },
      readAt: READ_AT,
    });
    expect(expiredPositiveVm.kpis.find((k) => k.id === "sponsor_term_remaining")?.label).toBe("Sponsorship term ended");
    expect(expiredPositiveVm.attention.items.find((a) => a.id === "sponsor-term-ended")).toBeDefined();
    expect(expiredPositiveVm.attention.items.find((a) => a.id === "sponsor-term-renewal")).toBeUndefined();
  });
});
