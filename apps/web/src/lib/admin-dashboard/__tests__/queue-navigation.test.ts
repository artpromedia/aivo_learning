/**
 * UX pack 2026-10-19 — A-1 (queue rows lead to the authorized record, with
 * campus + return context intact) and A-2 (panel data contract) at the
 * customer-admin view-model layer. Pure; synthetic source results only.
 */
import { describe, expect, it } from "vitest";
import { readReturnParam, type AdminSourceResult } from "@aivo/admin-contracts";
import { buildViewModel } from "../registry";
import {
  CUSTOMER_RETURN_PREFIXES,
  campusParam,
  dashboardReturnPath,
  recordPath,
  scopedHref,
} from "../navigation";
import type { DistrictSourceBag } from "../sources/district";
import type { SchoolSourceBag } from "../sources/school";
import type { SpedSourceBag } from "../sources/sped";
import type { CustomerAdminScope } from "../types";

const READ_AT = "2026-10-20T12:00:00.000Z";

function ok<T>(data: T, source = "test"): AdminSourceResult<T> {
  return { state: "ok", data, source, readAt: READ_AT };
}

const orgScope: CustomerAdminScope = { kind: "organization", tenantId: "tenant-1", orgKind: "district", displayName: "Synthetic USD" };
const primaryCampus: CustomerAdminScope = {
  kind: "school",
  tenantId: "tenant-1",
  schoolId: "school-77",
  availableSchoolIds: ["school-77", "school-88"],
  schoolIdSource: "primary",
  orgKind: "district",
  displayName: "Synthetic Elementary",
};
const selectedCampus: CustomerAdminScope = { ...primaryCampus, schoolId: "school-88", schoolIdSource: "selected" };

const IEP_WINDOWS = { activeIepGoals: 12, reviewsOverdue: 1, reviewsDue7: 1, reviewsDue30: 2, reviewsDue120: 4, windowDays: 120 };

const upcomingReviews = [
  { learnerId: "learner-1", learnerName: "Synthetic Learner A", reviewDate: "2026-10-01T00:00:00.000Z", daysUntilReview: -19, overdue: true },
];

const schoolBag: SchoolSourceBag = {
  schoolSummary: ok({ name: "Synthetic Elementary" }),
  schoolIep: ok({ activeIepGoals: 12, windows: IEP_WINDOWS, upcomingReviews } as never),
  classHealth: ok([
    { id: "class-9", name: "Synthetic Class 4B", status: "needs_support", learners: 21, teacherName: "T. Synthetic" },
  ] as never),
};

const spedBag: SpedSourceBag = {
  schoolSummary: ok({ name: "Synthetic Elementary" }),
  reviewDeadlines: ok({ activeIepGoals: 12, windows: IEP_WINDOWS, upcomingReviews } as never),
};

const districtBag: DistrictSourceBag = {
  districtSped: ok({
    activeIepGoals: 4,
    activeCaseloadAssignments: 3,
    upcomingIepReviews: 2,
    activeInterventions: 1,
    reviewWindowDays: 120,
    bySchool: [
      { schoolId: "school-77", schoolName: "Synthetic Elementary", upcomingIepReviews: 2, activeCaseloadAssignments: 3, activeInterventions: 1 },
      { schoolId: "../../etc", schoolName: "Crafted Id", upcomingIepReviews: 1, activeCaseloadAssignments: 0, activeInterventions: 0 },
    ],
  } as never),
};

describe("navigation helpers", () => {
  it("carries ?school= only for an explicitly selected campus", () => {
    expect(campusParam(primaryCampus)).toBeNull();
    expect(campusParam(selectedCampus)).toBe("school-88");
    expect(campusParam({ ...selectedCampus, schoolIdSource: "legacy_tenant_alias" })).toBeNull();
  });

  it("scopes school-console hrefs and leaves district hrefs alone", () => {
    expect(scopedHref("/admin/school/classes/c1", selectedCampus)).toBe("/admin/school/classes/c1?school=school-88");
    expect(scopedHref("/admin/school?tab=x", selectedCampus)).toBe("/admin/school?tab=x&school=school-88");
    expect(scopedHref("/admin/district/schools/s1", selectedCampus)).toBe("/admin/district/schools/s1");
    expect(scopedHref("/admin/schoolish", selectedCampus)).toBe("/admin/schoolish");
  });

  it("return path is the dashboard at the same period and campus, and passes the destination's validator", () => {
    const from = dashboardReturnPath(selectedCampus, "7d");
    expect(from).toBe("/admin?period=7d&school=school-88");
    expect(readReturnParam({ from }, CUSTOMER_RETURN_PREFIXES)).toBe(from);
  });

  it("refuses to build a record path from an unsafe id", () => {
    expect(recordPath("/admin/school/learners", "learner-1")).toBe("/admin/school/learners/learner-1");
    expect(recordPath("/admin/school/learners", "../x")).toBeUndefined();
    expect(recordPath("/learners", "learner-1", "/iep")).toBe("/learners/learner-1/iep");
  });
});

describe("queue rows lead to the record they name (A-1)", () => {
  it("school_admin: IEP obligations open the learner's IEP workspace, classes open the class", () => {
    const vm = buildViewModel({ role: "school_admin", scope: primaryCampus, period: "30d", bag: schoolBag, readAt: READ_AT });
    const q = vm.queue!;
    expect(q.identityColumn).toBe(0);
    const iep = q.rows.find((r) => r.id === "iep-learner-1")!;
    expect(iep.href).toBe("/learners/learner-1/iep?from=%2Fadmin%3Fperiod%3D30d");
    expect(iep.actionLabel).toEqual({ key: "admin.dashboard.queue.action.open", params: { name: "Synthetic Learner A" } });
    const cls = q.rows.find((r) => r.id === "class-class-9")!;
    expect(cls.href).toBe("/admin/school/classes/class-9?from=%2Fadmin%3Fperiod%3D30d");
    // The IEP workspace takes no campus parameter: access is decided on the
    // learner relationship, so no ?school= is attached to it.
    expect(new URL(iep.href!, "http://x").searchParams.get("school")).toBeNull();
  });

  it("a selected campus survives into school-console record links AND the return path", () => {
    const vm = buildViewModel({ role: "school_admin", scope: selectedCampus, period: "7d", bag: schoolBag, readAt: READ_AT });
    const cls = vm.queue!.rows.find((r) => r.id === "class-class-9")!;
    const url = new URL(cls.href!, "http://x");
    expect(url.pathname).toBe("/admin/school/classes/class-9");
    expect(url.searchParams.get("school")).toBe("school-88");
    expect(url.searchParams.get("from")).toBe("/admin?period=7d&school=school-88");
    // The IEP record keeps the return path to the selected campus's dashboard.
    const iep = vm.queue!.rows.find((r) => r.id === "iep-learner-1")!;
    expect(new URL(iep.href!, "http://x").searchParams.get("from")).toBe("/admin?period=7d&school=school-88");
    // The console link and drill-downs keep the campus too.
    expect(new URL(vm.queue!.console.href, "http://x").searchParams.get("school")).toBe("school-88");
    for (const panel of vm.panels) {
      if (panel.drill?.href.startsWith("/admin/school")) {
        expect(new URL(panel.drill.href, "http://x").searchParams.get("school")).toBe("school-88");
      }
    }
  });

  it("sped_lead: review obligations open the learner's IEP workspace", () => {
    const vm = buildViewModel({ role: "sped_lead", scope: { ...primaryCampus, kind: "caseload" }, period: "30d", bag: spedBag, readAt: READ_AT });
    expect(vm.queue!.rows[0].href).toBe("/learners/learner-1/iep?from=%2Fadmin%3Fperiod%3D30d");
  });

  it("district_admin: school rows open the district school detail; a crafted id gets no link", () => {
    const vm = buildViewModel({ role: "district_admin", scope: orgScope, period: "90d", bag: districtBag, readAt: READ_AT });
    const [first, crafted] = vm.queue!.rows;
    expect(first.href).toBe("/admin/district/schools/school-77?from=%2Fadmin%3Fperiod%3D90d");
    expect(first.actionLabel?.params?.name).toBe("Synthetic Elementary");
    expect(crafted.href).toBeUndefined();
    expect(crafted.actionLabel).toBeUndefined();
    // Numeric cells carry raw values for locale-aware rendering.
    expect(first.cells[1].metric).toEqual({ value: 2, format: { kind: "count" } });
  });

  it("attention items carry return context", () => {
    const vm = buildViewModel({ role: "school_admin", scope: selectedCampus, period: "7d", bag: schoolBag, readAt: READ_AT });
    for (const a of vm.attention) {
      expect(new URL(a.href, "http://x").searchParams.get("from")).toBe("/admin?period=7d&school=school-88");
    }
  });
});

describe("panel data contract (A-2)", () => {
  it("every panel declares its metric format", () => {
    const vm = buildViewModel({ role: "school_admin", scope: primaryCampus, period: "30d", bag: schoolBag, readAt: READ_AT });
    expect(vm.panels.length).toBeGreaterThan(0);
    for (const p of vm.panels) expect(p.format, p.id).toBeDefined();
  });

  it("keeps unobserved days as gaps (null), never zeros", () => {
    const bag: SchoolSourceBag = {
      ...schoolBag,
      lessonActivity: ok({
        completionRate: 50,
        hasLessonActivity: true,
        sessionsInWindow: 2,
        termTrend: [
          { day: "2026-10-18", completionRate: 50, sessions: 2 },
          { day: "2026-10-19", completionRate: null, sessions: 0 },
          { day: "2026-10-20", completionRate: 100, sessions: 1 },
        ],
        windowDays: 30,
      }),
    };
    const vm = buildViewModel({ role: "school_admin", scope: primaryCampus, period: "30d", bag, readAt: READ_AT });
    const trend = vm.panels.find((p) => p.id === "completion-trend");
    expect(trend?.state).toBe("ok");
    expect(trend?.format).toEqual({ kind: "percent" });
    expect(trend?.kind === "trend" && trend.series[0].values).toEqual([50, null, 100]);
  });

  it("withholds a series with a missing day instead of compressing time", () => {
    const bag: SchoolSourceBag = {
      ...schoolBag,
      lessonActivity: ok({
        completionRate: 50,
        hasLessonActivity: true,
        sessionsInWindow: 2,
        termTrend: [
          { day: "2026-10-18", completionRate: 50, sessions: 2 },
          { day: "2026-10-20", completionRate: 100, sessions: 1 },
        ],
        windowDays: 30,
      }),
    };
    const vm = buildViewModel({ role: "school_admin", scope: primaryCampus, period: "30d", bag, readAt: READ_AT });
    const trend = vm.panels.find((p) => p.id === "completion-trend");
    expect(trend?.state).toBe("unavailable");
    expect(trend?.reasonCode).toBe("invalid_series");
    expect(trend?.kind === "trend" && trend.labels).toEqual([]);
  });

  it("a KPI carries a raw metric exactly when it carries a value", () => {
    const vm = buildViewModel({ role: "school_admin", scope: primaryCampus, period: "30d", bag: schoolBag, readAt: READ_AT });
    for (const k of vm.kpis) {
      if (k.value === null) expect(k.metric, k.id).toBeUndefined();
    }
    const iep = vm.kpis.find((k) => k.id === "iep-reviews");
    expect(iep?.metric).toEqual({ value: 3, format: { kind: "count" } });
  });
});
