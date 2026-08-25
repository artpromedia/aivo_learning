/**
 * Failure-model contract tests (district dashboard redesign).
 *
 * The scenario matrix at the view-model layer: one shared transport
 * failure produces exactly ONE parent incident (never a warning wall),
 * page health speaks customer words, stale serving is honest, setup and
 * access states never degrade an otherwise healthy page, and the 7-day
 * period stays the 7-day period while its data is unavailable.
 */
import { describe, expect, it } from "vitest";
import type { AdminSourceResult } from "@aivo/admin-contracts";
import { buildViewModel } from "../registry";
import type { DistrictSourceBag } from "../sources/district";
import {
  IEP_OK,
  OVERVIEW_BACKED,
  READ_AT,
  SNAP_AT,
  liveBag,
  ok,
  orgScope,
  outageBag,
  staleBag,
} from "./fixtures";

function vmOf(bag: DistrictSourceBag, period: "7d" | "30d" = "30d") {
  return buildViewModel({ role: "district_admin", scope: orgScope, period, bag, readAt: READ_AT });
}

describe("scenario: all sources live", () => {
  it("no incidents, health current, real compliance score, no warning rows", () => {
    const vm = vmOf(liveBag());
    expect(vm.incidents).toHaveLength(0);
    expect(vm.pageHealth).toBe("current");
    const compliance = vm.kpis.find((k) => k.id === "compliance");
    expect(compliance!.value).toBe("92%");
    expect(compliance!.state).toBe("ok");
    expect(vm.attention.some((a) => a.id.startsWith("unreadable-"))).toBe(false);
  });
});

describe("scenario: one source unavailable", () => {
  it("one small incident; everything else stays live; not a page-level outage", () => {
    const bag = liveBag();
    bag.auditActivity = {
      state: "unavailable",
      data: null,
      source: "admin-svc · district_activity_log",
      readAt: READ_AT,
      reasonCode: "statement_timeout",
      retryable: true,
      failureDomain: "district-overview",
      customerSafeCategory: "activity_history",
    };
    const vm = vmOf(bag);
    expect(vm.incidents).toHaveLength(1);
    expect(vm.incidents[0].affectedCount).toBe(1);
    expect(vm.incidents[0].affectedAreas[0].category.key).toBe("admin.dashboard.category.activity_history");
    expect(vm.pageHealth).toBe("degraded");
    expect(vm.kpis.find((k) => k.id === "learners")!.value).toBe("12,847");
  });
});

describe("scenario: one backend envelope partial (cohort suppression)", () => {
  it("partial is preserved, is NOT an incident, and never fabricates numbers", () => {
    const bag = liveBag();
    bag.districtIep = {
      state: "partial",
      data: null,
      source: "iep-svc · district summary",
      readAt: READ_AT,
      missingSources: ["suppressed_small_cohort:overdue"],
      reasonCode: "suppressed_small_cohort",
      retryable: false,
      customerSafeCategory: "iep_compliance",
    };
    const vm = vmOf(bag);
    expect(vm.incidents).toHaveLength(0);
    expect(vm.pageHealth).toBe("current");
    const iep = vm.kpis.find((k) => k.id === "iep-reviews");
    expect(iep!.value).toBeNull(); // suppressed → no number, ever
    expect(iep!.state).toBe("partial");
  });
});

describe("scenario: shared overview transport failure", () => {
  it("exactly ONE parent incident covering all affected sections — never one row per source", () => {
    const vm = vmOf(outageBag());
    expect(vm.incidents).toHaveLength(1);
    const incident = vm.incidents[0];
    expect(incident.affectedCount).toBe(OVERVIEW_BACKED.length);
    expect(incident.supportReference).toBe("AIVO-2481ABCD");
    expect(incident.retryable).toBe(true);
    expect(incident.fullyUnavailable).toBe(true);
    // The attention center never carries the outage.
    expect(vm.attention.some((a) => a.id.startsWith("unreadable-"))).toBe(false);
    // The independent IEP figure stays live and says so.
    expect(vm.independentIepCurrent).toBe(true);
    expect(vm.kpis.find((k) => k.id === "iep-reviews")!.value).toBe("5");
  });

  it("no internal identity leaks into the incident banner view", () => {
    const vm = vmOf(outageBag());
    const serialized = JSON.stringify(vm.incidents);
    expect(serialized).not.toContain("admin-svc");
    expect(serialized).not.toContain("service:admin");
    expect(serialized).not.toContain("failureDomain");
    expect(serialized).not.toContain("req-1");
    expect(serialized).not.toContain("connection_refused");
  });

  it("the incident signature is stable across renders of the same condition", () => {
    const a = vmOf(outageBag()).incidents[0].signature;
    const b = vmOf(outageBag({ requestId: "req-other", supportReference: "AIVO-FFFFFFFF" })).incidents[0].signature;
    expect(a).toBe(b);
  });
});

describe("scenario: shared outage WITH last-known-good data", () => {
  it("stale everywhere → health 'showing earlier data', incident carries the newest verified time", () => {
    const vm = vmOf(staleBag());
    expect(vm.pageHealth).toBe("stale_data");
    expect(vm.incidents).toHaveLength(1);
    expect(vm.incidents[0].showingStale).toBe(true);
    expect(vm.incidents[0].lastSuccessfulAt).toBe(SNAP_AT);
    expect(vm.lastVerifiedAt).toBe(SNAP_AT);
    // Stale values still render (with their stamp data on the view).
    const learners = vm.kpis.find((k) => k.id === "learners");
    expect(learners!.value).toBe("12,847");
    expect(learners!.state).toBe("stale");
    expect(learners!.snapshotAt).toBe(SNAP_AT);
  });
});

describe("scenario: shared outage WITHOUT prior data", () => {
  it("nothing usable → page health unavailable; failed reads never show zero", () => {
    const bag = outageBag();
    bag.districtIep = { ...IEP_OK, state: "unavailable", data: null, reasonCode: "read_failed", retryable: true, failureDomain: "service:iepCanonical" } as never;
    const vm = vmOf(bag);
    expect(vm.pageHealth).toBe("unavailable");
    for (const kpi of vm.kpis) {
      expect(kpi.value).toBeNull();
    }
    // Two independent domains → two incidents, biggest first.
    expect(vm.incidents).toHaveLength(2);
    expect(vm.incidents[0].affectedCount).toBeGreaterThan(vm.incidents[1].affectedCount);
  });
});

describe("scenario: successful empty district", () => {
  it("truthful zeros with positive captions; no incident, no banner, all clear", () => {
    const bag = liveBag();
    bag.schools = { ...ok({ total: 0, delta30d: 0 }), state: "empty" };
    bag.learners = { ...ok({ total: 0, delta30d: 0 }), state: "empty" };
    bag.districtIep = { ...IEP_OK, state: "empty" };
    const vm = vmOf(bag);
    expect(vm.incidents).toHaveLength(0);
    expect(vm.pageHealth).toBe("current");
    const learners = vm.kpis.find((k) => k.id === "learners");
    expect(learners!.value).toBe("0"); // successful empty zero MAY show zero
    expect(learners!.caption?.key).toBe("admin.dashboard.kpi.emptyLearnersCaption");
    const iep = vm.kpis.find((k) => k.id === "iep-reviews");
    expect(iep!.caption?.key).toBe("admin.dashboard.kpi.emptyIepReviewsCaption");
  });
});

describe("scenario: permission-limited source", () => {
  it("no counts, no incident, silent in attention, health unaffected", () => {
    const bag = liveBag();
    bag.districtIep = {
      state: "permission_limited",
      data: null,
      source: "iep-svc · district summary",
      readAt: READ_AT,
      reasonCode: "iep_read_denied",
      retryable: false,
      customerSafeCategory: "iep_compliance",
    };
    const vm = vmOf(bag);
    expect(vm.incidents).toHaveLength(0);
    expect(vm.pageHealth).toBe("current");
    const iep = vm.kpis.find((k) => k.id === "iep-reviews");
    expect(iep!.value).toBeNull();
    expect(iep!.state).toBe("permission_limited");
    expect(iep!.accessCaption).toBeDefined();
    expect(vm.attention.some((a) => a.id.includes("iep"))).toBe(false);
  });
});

describe("scenario: optional capability not configured", () => {
  it("compliance setup required → setup treatment; the page is NOT partial (WS-I rule 2)", () => {
    const bag = liveBag();
    bag.compliance = {
      state: "not_configured",
      data: null,
      source: "admin-svc · district compliance evidence",
      readAt: READ_AT,
      reasonCode: "compliance_not_started",
      retryable: false,
      customerSafeCategory: "compliance",
    };
    const vm = vmOf(bag);
    expect(vm.pageHealth).toBe("current");
    expect(vm.incidents).toHaveLength(0);
    const compliance = vm.kpis.find((k) => k.id === "compliance");
    expect(compliance!.value).toBeNull();
    expect(compliance!.setup).toBeDefined();
    expect(compliance!.setup!.cta.key).toBe("admin.dashboard.kpi.setupComplianceCta");
    // Excluded from the drawer census too ("setup and access items are not counted").
    expect(vm.sectionCensus.countable).toBe(11);
    expect(vm.sectionCensus.reporting).toBe(11);
  });

  it("a deployment defect (absent route / kill switch) IS operational — never silent setup", () => {
    const bag = liveBag();
    bag.learners = {
      state: "not_configured",
      data: null,
      source: "admin-svc · district overview · learners",
      readAt: READ_AT,
      reasonCode: "capability_missing",
      retryable: false,
      failureDomain: "service:admin",
      customerSafeCategory: "enrollment",
    };
    const vm = vmOf(bag);
    expect(vm.incidents).toHaveLength(1);
    expect(vm.incidents[0].retryable).toBe(false);
    expect(vm.pageHealth).toBe("degraded");
  });
});

describe("scenario: 7d period during outage (WS-E rule 3)", () => {
  it("the trend panel stays labeled as the requested 7-day view", () => {
    const vm = vmOf(outageBag(), "7d");
    const trend = vm.panels.find((p) => p.id === "participation-trend");
    expect(trend).toBeDefined();
    expect(trend!.period.key).toBe("admin.dashboard.period.option.7d");
    // And its insight is a failure explanation slot, never "no observations".
    expect(trend!.insight.key).not.toBe("admin.dashboard.insight.noObservations");
  });

  it("a readable 7d read labels the REAL window", () => {
    const vm = vmOf(liveBag(), "7d");
    const trend = vm.panels.find((p) => p.id === "participation-trend");
    expect(trend!.period.key).toBe("admin.dashboard.period.last7");
  });
});

describe("failed panels never claim observations", () => {
  it("unreadable trend + sped panels carry notReadable insight, not noObservations", () => {
    const vm = vmOf(outageBag());
    for (const panel of vm.panels) {
      expect(panel.insight.key).not.toBe("admin.dashboard.insight.noObservations");
    }
  });
});
