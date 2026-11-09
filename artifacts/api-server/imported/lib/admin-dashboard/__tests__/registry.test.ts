/**
 * Registry + view-model contract tests (redesign Phase 17).
 *
 * Pins the honesty rules at the layer that owns them:
 *   - registry intent ∩ verified scope (mismatch = NO sources, not fewer),
 *   - the SPED vocabulary cannot express principal sources,
 *   - ≤6 KPIs enforced in the BUILDER,
 *   - a failed read renders a state, never a number,
 *   - no-evidence compliance is not_configured with a NULL value,
 *   - no lesson activity is EMPTY, never 0%,
 *   - attention ordering + all-clear,
 *   - school vs SPED compositions are materially different.
 */
import { describe, expect, it } from "vitest";
import type { AdminSourceResult } from "@aivo/admin-contracts";
import { buildViewModel, ROLE_SOURCES, sourcesForRoleAndScope } from "../registry";
import { buildSchoolViewModel } from "../school-builders";
import { buildSpedViewModel } from "../sped-builders";
import { buildDistrictViewModel } from "../district-builders";
import type { DistrictSourceBag } from "../sources/district";
import type { SchoolSourceBag } from "../sources/school";
import type { SpedSourceBag } from "../sources/sped";
import type { CustomerAdminScope } from "../types";

const READ_AT = "2026-08-06T12:00:00.000Z";

const orgScope: CustomerAdminScope = {
  kind: "organization",
  tenantId: "tenant-1",
  orgKind: "district",
  displayName: "Riverside USD",
};
// DELIBERATELY different ids for tenant and school (school-scope
// canonicalization) — the equality was the defect, so no fixture may
// reintroduce it.
const schoolScope: CustomerAdminScope = {
  kind: "school",
  tenantId: "tenant-1",
  schoolId: "school-77",
  orgKind: "district",
  displayName: "Hillcrest Elementary",
};
const caseloadScope: CustomerAdminScope = { ...schoolScope, kind: "caseload" };

function ok<T>(data: T, source = "test"): AdminSourceResult<T> {
  return { state: "ok", data, source, readAt: READ_AT };
}
function failed<T>(state: "unavailable" | "permission_limited" | "not_configured", source = "test"): AdminSourceResult<T> {
  return { state, data: null, source, readAt: READ_AT, retryable: state === "unavailable" };
}

const IEP_WINDOWS = {
  activeIeps: 42,
  reviewsOverdue: 4,
  reviewsDue7: 3,
  reviewsDue30: 9,
  reviewsDue120: 21,
  windowDays: 120,
};

describe("sourcesForRoleAndScope — intent ∩ verified scope", () => {
  it("yields the role registry only when the scope KIND matches the role", () => {
    expect(sourcesForRoleAndScope("district_admin", orgScope)).toEqual(ROLE_SOURCES.district_admin);
    expect(sourcesForRoleAndScope("school_admin", schoolScope)).toEqual(ROLE_SOURCES.school_admin);
    expect(sourcesForRoleAndScope("sped_lead", caseloadScope)).toEqual(ROLE_SOURCES.sped_lead);
  });

  it("a mismatched scope yields NO sources — never a downgraded set", () => {
    expect(sourcesForRoleAndScope("district_admin", schoolScope)).toEqual([]);
    expect(sourcesForRoleAndScope("school_admin", orgScope)).toEqual([]);
    expect(sourcesForRoleAndScope("sped_lead", schoolScope)).toEqual([]);
  });

  it("a scope without a tenant yields NO sources", () => {
    expect(
      sourcesForRoleAndScope("district_admin", { ...orgScope, tenantId: "" }),
    ).toEqual([]);
  });
});

describe("SPED source vocabulary — forbidden sources are inexpressible", () => {
  it("the SPED registry contains no principal console source", () => {
    const spedKeys = ROLE_SOURCES.sped_lead as readonly string[];
    for (const forbidden of ["imports", "rosterHealth", "staff", "lessonActivity", "classes"]) {
      expect(spedKeys, `sped registry must not include ${forbidden}`).not.toContain(forbidden);
    }
  });

  it("district and school registries are disjoint from the SPED composition needs", () => {
    expect(ROLE_SOURCES.district_admin).toContain("compliance");
    expect(ROLE_SOURCES.sped_lead).not.toContain("compliance");
    expect(ROLE_SOURCES.school_admin).toContain("imports");
  });
});

describe("district composition", () => {
  const fullBag: DistrictSourceBag = {
    organizationSummary: ok({ name: "Riverside USD", orgKind: "district" as const, seatLimit: 1000 }),
    schools: ok({ total: 12, delta30d: 1 }),
    learners: ok({ total: 950, delta30d: 25 }),
    seats: ok({ activeTotal: 2, delta30d: 0, list: [] }),
    participationTrend: ok({
      trendDays: [
        { day: "2026-08-05", observed: true, mastery: 61, onTrack: 70, atRisk: 20, needsSupport: 10 },
        { day: "2026-08-06", observed: false, mastery: null, onTrack: null, atRisk: null, needsSupport: null },
      ],
      hasTrend: true,
      observedTrendDays: 1,
      windowDays: 90,
    }),
    rosterHealth: ok({ schoolsTotal: 12, schoolsNotRostered: 3 }),
    compliance: {
      state: "not_configured",
      data: {
        state: "not_configured",
        score: null,
        calculationVersion: "district-evidence-v1",
        controlModel: ["ferpa-agreement"],
        includedControls: [],
        excludedControls: [],
        weights: {},
        missingEvidence: ["ferpa-agreement"],
        reasonCode: "evidence_model_not_configured",
        remediationPath: "/admin/district/settings",
      },
      source: "admin-svc · district compliance evidence",
      readAt: READ_AT,
    },
    learnersBySchool: ok({ total: 950, slices: [] }),
    districtSped: ok({
      activeIepGoals: 40,
      activeCaseloadAssignments: 30,
      upcomingIepReviews: 12,
      activeInterventions: 26,
      reviewWindowDays: 120,
      bySchool: [],
    }),
    districtIep: ok({
      active: 42,
      reviewsDueIn30Days: 5,
      dueForReview: 5,
      overdue: 12,
      evaluationsInProgress: 0,
      drafts: 0,
      awaitingSignatures: 0,
      finalisedThisMonth: 0,
      unreadParentUpdates: 0,
    }),
    setupSignals: ok({ schoolsCount: 12, adminsCount: 3, rosteringCount: 9, brandingDone: true }),
    auditActivity: ok([]),
  };

  it("caps primary KPIs at six IN the builder", () => {
    const body = buildDistrictViewModel(fullBag, orgScope, "30d");
    expect(body.kpis.length).toBeLessThanOrEqual(6);
  });

  it("compliance KPI carries not_configured with a NULL value — never a platform score (P0-1)", () => {
    const body = buildDistrictViewModel(fullBag, orgScope, "30d");
    const compliance = body.kpis.find((k) => k.id === "compliance");
    expect(compliance).toBeDefined();
    expect(compliance!.value).toBeNull();
    expect(compliance!.state).toBe("not_configured");
    expect(body.complianceDetail?.score).toBeNull();
  });

  it("attention orders critical (overdue IEP) before warnings, and severity words drive order", () => {
    const body = buildDistrictViewModel(fullBag, orgScope, "30d");
    expect(body.attention.length).toBeGreaterThanOrEqual(2);
    expect(body.attention[0].severity).toBe("critical");
    expect(body.attention[0].id).toBe("iep-overdue");
    const severities = body.attention.map((a) => a.severity);
    const rank = { critical: 0, warning: 1, notice: 2 } as const;
    for (let i = 1; i < severities.length; i++) {
      expect(rank[severities[i]]).toBeGreaterThanOrEqual(rank[severities[i - 1]]);
    }
  });

  it("an UNAVAILABLE source degrades to a state word (null value) and NEVER an attention row (WS-B)", () => {
    const degraded: DistrictSourceBag = { ...fullBag, learners: failed("unavailable", "admin-svc · learners") };
    const body = buildDistrictViewModel(degraded, orgScope, "30d");
    const learners = body.kpis.find((k) => k.id === "learners");
    expect(learners!.value).toBeNull();
    expect(learners!.state).toBe("unavailable");
    // Service failures belong to the data status banner, not district priorities.
    expect(body.attention.some((a) => a.id.startsWith("unreadable-"))).toBe(false);
  });

  it("permission_limited stays SILENT in attention and exposes no number", () => {
    const degraded: DistrictSourceBag = { ...fullBag, seats: failed("permission_limited", "admin-svc · seats") };
    const body = buildDistrictViewModel(degraded, orgScope, "30d");
    expect(body.attention.some((a) => a.id === "unreadable-seats")).toBe(false);
    const pilots = body.signals.find((s) => s.id === "active-pilots");
    expect(pilots?.value).toBeNull();
  });

  it("an ABSENT source produces no widget at all (absent ≠ unavailable)", () => {
    const { districtIep: _omitted, ...withoutIep } = fullBag;
    const body = buildDistrictViewModel(withoutIep, orgScope, "30d");
    expect(body.kpis.find((k) => k.id === "iep-reviews")).toBeUndefined();
  });

  it("seat utilization is a derived figure with methodology; unconfigured seats are not_configured, not 0%", () => {
    const body = buildDistrictViewModel(fullBag, orgScope, "30d");
    const seatUtil = body.kpis.find((k) => k.id === "seat-utilization");
    expect(seatUtil!.value).toBe("95%");
    expect(seatUtil!.methodology).toBeDefined();
    expect(seatUtil!.status).toBe("warn"); // ≥90% threshold

    const noSeats: DistrictSourceBag = {
      ...fullBag,
      organizationSummary: ok({ name: "Riverside USD", orgKind: "district" as const, seatLimit: null }),
    };
    const bodyNoSeats = buildDistrictViewModel(noSeats, orgScope, "30d");
    const kpi = bodyNoSeats.kpis.find((k) => k.id === "seat-utilization");
    expect(kpi!.value).toBeNull();
    expect(kpi!.state).toBe("not_configured");
  });

  it("sponsor orgKind changes TERMINOLOGY KEYS only, never the composition", () => {
    const district = buildDistrictViewModel(fullBag, orgScope, "30d");
    const nonprofit = buildDistrictViewModel(fullBag, { ...orgScope, orgKind: "nonprofit" }, "30d");
    expect(nonprofit.kpis.map((k) => k.id)).toEqual(district.kpis.map((k) => k.id));
    expect(nonprofit.kpis.find((k) => k.id === "schools")!.label.key).toBe(
      "admin.dashboard.kpi.active.programs",
    );
    expect(district.kpis.find((k) => k.id === "schools")!.label.key).toBe(
      "admin.dashboard.kpi.active.schools",
    );
  });
});

describe("school composition — no-observation truth (P0-3)", () => {
  const baseBag: SchoolSourceBag = {
    schoolSummary: ok({ name: "Hillcrest Elementary" }),
    learners: ok({ total: 300, new30d: 4, supportBreakdown: [] }),
    staff: ok({ total: 22 }),
    classes: ok({ total: 14, new30d: 1 }),
    lessonActivity: ok({
      completionRate: null,
      hasLessonActivity: false,
      sessionsInWindow: 0,
      termTrend: [{ day: "2026-08-06", completionRate: null, sessions: 0 }],
      windowDays: 30,
    }),
    classHealth: ok([]),
    rosterHealth: ok({ total: 300, complete: 300, unassigned: 0 }),
    imports: ok([]),
    schoolIep: ok({ activeIepGoals: 12, windows: IEP_WINDOWS, upcomingReviews: [] }),
    interventions: ok({ activeTotal: 5, inHistogram: 5, truncated: false, byTier: [], recent: [] }),
    consent: ok({ activeTotal: 10, revokedTotal: 0, consentGapCount: 0, byType: [], recent: [] }),
    caseload: ok({ byTherapist: [], totalActive: 0, scanned: 0, truncated: false }),
  };

  it("no lesson activity → completion KPI is EMPTY with a NULL value, never 0%", () => {
    const body = buildSchoolViewModel(baseBag, schoolScope);
    const completion = body.kpis.find((k) => k.id === "completion");
    expect(completion!.value).toBeNull();
    expect(completion!.state).toBe("empty");
  });

  it("a REAL observed zero renders as 0%", () => {
    const withZero: SchoolSourceBag = {
      ...baseBag,
      lessonActivity: ok({
        completionRate: 0,
        hasLessonActivity: true,
        sessionsInWindow: 3,
        termTrend: [{ day: "2026-08-06", completionRate: 0, sessions: 3 }],
        windowDays: 30,
      }),
    };
    const body = buildSchoolViewModel(withZero, schoolScope);
    const completion = body.kpis.find((k) => k.id === "completion");
    expect(completion!.value).toBe("0%");
    expect(completion!.state).toBe("ok");
  });

  it("a successful zero unassigned count IS a real 0 and produces no attention item", () => {
    const body = buildSchoolViewModel(baseBag, schoolScope);
    const unassigned = body.kpis.find((k) => k.id === "unassigned");
    expect(unassigned!.value).toBe("0");
    expect(body.attention.some((a) => a.id === "unassigned-learners")).toBe(false);
  });

  it("IEP KPIs derive from unbounded window COUNTS, and overdue drives danger", () => {
    const body = buildSchoolViewModel(baseBag, schoolScope);
    const iep = body.kpis.find((k) => k.id === "iep-reviews");
    expect(iep!.value).toBe("13"); // overdue 4 + due30 9
    expect(iep!.status).toBe("danger");
  });
});

describe("SPED composition — a DISTINCT role composition", () => {
  const spedBag: SpedSourceBag = {
    schoolSummary: ok({ name: "Hillcrest Elementary" }),
    reviewDeadlines: ok({
      activeIepGoals: 12,
      windows: IEP_WINDOWS,
      upcomingReviews: [
        {
          learnerId: "l1",
          learnerName: "J. Alvarez",
          reviewDate: "2026-07-16T00:00:00.000Z",
          daysUntilReview: -21,
          overdue: true,
        },
      ],
    }),
    activeIeps: ok({ activeIepGoals: 12, windows: IEP_WINDOWS, upcomingReviews: [] }),
    caseload: ok({
      byTherapist: [
        {
          therapistUserId: "t1",
          therapistName: "R. Alvarez",
          therapistEmail: null,
          activeLearnerCount: 9,
          sampleLearners: [],
        },
      ],
      totalActive: 44,
      scanned: 44,
      truncated: false,
    }),
    interventions: ok({ activeTotal: 26, inHistogram: 26, truncated: false, byTier: [{ tier: 2, count: 26 }], recent: [] }),
    consent: ok({ activeTotal: 20, revokedTotal: 2, consentGapCount: 6, byType: [], recent: [] }),
    spedClasses: ok([]),
  };

  it("SPED KPIs are the deadline windows + caseload + consent gaps — not the principal set", () => {
    const body = buildSpedViewModel(spedBag, caseloadScope);
    expect(body.kpis.map((k) => k.id)).toEqual([
      "active-ieps",
      "overdue-reviews",
      "due-7",
      "due-30",
      "caseload",
      "consent-gaps",
    ]);
    // The consent-gaps KPI is a REAL unbounded count with methodology.
    const gaps = body.kpis.find((k) => k.id === "consent-gaps");
    expect(gaps!.value).toBe("6");
    expect(gaps!.status).toBe("warn");
    expect(gaps!.methodology).toBeDefined();
    const school = buildSchoolViewModel(
      {
        schoolSummary: ok({ name: "x" }),
        learners: ok({ total: 1, new30d: 0, supportBreakdown: [] }),
        staff: ok({ total: 1 }),
        classes: ok({ total: 1, new30d: 0 }),
      },
      schoolScope,
    );
    // Materially different compositions from the same architecture.
    expect(body.kpis.map((k) => k.id)).not.toEqual(school.kpis.map((k) => k.id));
  });

  it("the queue is truthful about its bounded preview: totalInRead is the UNBOUNDED count", () => {
    const body = buildSpedViewModel(spedBag, caseloadScope);
    expect(body.queue).not.toBeNull();
    // overdue 4 + due120 21 = 25 obligations; 1 preview row shown.
    expect(body.queue!.totalInRead).toBe(25);
    expect(body.queue!.aggregationPartial).toBe(true);
    expect(body.queue!.rows.length).toBe(1);
  });

  it("overdue reviews are a CRITICAL attention item naming the oldest lapse", () => {
    const body = buildSpedViewModel(spedBag, caseloadScope);
    expect(body.attention[0].severity).toBe("critical");
    expect(body.attention[0].impact.params?.days).toBe(21);
  });

  it("SPED quick actions are drill-downs only (read-only role)", () => {
    const vm = buildViewModel({ role: "sped_lead", scope: caseloadScope, period: "30d", bag: spedBag, readAt: READ_AT });
    expect(vm.readOnly).toBe(true);
    for (const action of vm.quickActions) {
      expect(action.href.startsWith("/admin/school/sped")).toBe(true);
    }
  });
});

describe("buildViewModel — snapshot + all-clear", () => {
  it("all-clear when nothing needs attention, and the snapshot names unreadable sources", () => {
    const bag: SchoolSourceBag = {
      schoolSummary: ok({ name: "Hillcrest" }, "s1"),
      learners: failed("unavailable", "admin-svc · learners"),
    };
    const vm = buildViewModel({ role: "school_admin", scope: schoolScope, period: "30d", bag, readAt: READ_AT });
    // The census stays INTERNAL (telemetry); the customer status is pageHealth.
    expect(vm.snapshot.state).toBe("partial");
    expect(vm.snapshot.missing).toContain("admin-svc · learners");
    expect(vm.snapshot.total).toBe(2);
    expect(vm.pageHealth).toBe("degraded");
    expect(vm.incidents).toHaveLength(1);
    expect(vm.incidents[0].affectedCount).toBe(1);
  });

  it("periodAware only when a trend panel rendered", () => {
    const noTrend = buildViewModel({
      role: "school_admin",
      scope: schoolScope,
      period: "30d",
      bag: { schoolSummary: ok({ name: "x" }) } as SchoolSourceBag,
      readAt: READ_AT,
    });
    expect(noTrend.periodAware).toBe(false);
  });
});
