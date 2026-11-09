/**
 * Shared district-bag fixtures for the failure-model scenario matrix —
 * used by the builder tests and the component DOM tests. Test-only.
 */
import type { AdminSourceResult } from "@aivo/admin-contracts";
import { DISTRICT_SOURCE_KEYS } from "../sources/keys";
import type { DistrictSourceBag } from "../sources/district";
import type { CustomerAdminScope } from "../types";

export const READ_AT = "2026-08-24T12:00:00.000Z";
export const SNAP_AT = "2026-08-24T06:15:00.000Z";

export const orgScope: CustomerAdminScope = {
  kind: "organization",
  tenantId: "tenant-1",
  orgKind: "district",
  displayName: "Riverbend Unified School District",
};

export function ok<T>(data: T, source = "test", extra: Partial<AdminSourceResult<T>> = {}): AdminSourceResult<T> {
  return { state: "ok", data, source, readAt: READ_AT, customerSafeCategory: "enrollment", ...extra };
}

export const IEP_OK = ok(
  {
    active: 42,
    reviewsDueIn30Days: 5,
    dueForReview: 5,
    overdue: 0,
    evaluationsInProgress: 0,
    drafts: 0,
    awaitingSignatures: 0,
    finalisedThisMonth: 0,
    unreadParentUpdates: 0,
  },
  "iep-svc · district summary",
  { customerSafeCategory: "iep_compliance" },
);

export function liveBag(): DistrictSourceBag {
  return {
    organizationSummary: ok({ name: "Riverbend Unified School District", orgKind: "district" as const, seatLimit: 13800 }),
    schools: ok({ total: 24, delta30d: 0 }),
    learners: ok({ total: 12847, delta30d: 260 }),
    seats: ok({ activeTotal: 2, delta30d: 0, list: [] }),
    participationTrend: ok({
      trendDays: [{ day: "2026-08-23", observed: true, mastery: 61, onTrack: 70, atRisk: 20, needsSupport: 10 }],
      hasTrend: true,
      observedTrendDays: 1,
      windowDays: 7,
    }),
    rosterHealth: ok({ schoolsTotal: 24, schoolsNotRostered: 0 }),
    compliance: ok(
      {
        state: "ok",
        score: 92,
        calculationVersion: "district-evidence-v1",
        controlModel: Array.from({ length: 16 }, (_, i) => `control-${i}`),
        includedControls: Array.from({ length: 16 }, (_, i) => `control-${i}`),
        excludedControls: [],
        weights: {},
        missingEvidence: ["control-3", "control-7"],
        reasonCode: "",
        remediationPath: "/admin/district/settings",
      },
      "admin-svc · district compliance evidence",
      { customerSafeCategory: "compliance" },
    ),
    learnersBySchool: ok({ total: 12847, slices: [] }),
    districtSped: ok(
      { activeIepGoals: 40, activeCaseloadAssignments: 30, upcomingIepReviews: 12, activeInterventions: 26, reviewWindowDays: 120, bySchool: [] },
      "sped",
      { customerSafeCategory: "iep_compliance" },
    ),
    districtIep: IEP_OK,
    setupSignals: ok({ schoolsCount: 24, adminsCount: 3, rosteringCount: 24, brandingDone: true }),
    auditActivity: ok([
      { id: "a1", action: "school.created", title: "School added", icon: "school", subtitle: null, actorName: "Jane", createdAt: READ_AT },
    ]),
  };
}

export const OVERVIEW_BACKED = DISTRICT_SOURCE_KEYS.filter((k) => k !== "districtIep");

/** Every overview-backed source failed the same way (transport down). */
export function outageBag(extra: Partial<AdminSourceResult<unknown>> = {}): DistrictSourceBag {
  const bag = liveBag();
  for (const key of OVERVIEW_BACKED) {
    (bag as Record<string, AdminSourceResult<unknown>>)[key] = {
      state: "unavailable",
      data: null,
      source: `admin-svc · ${key}`,
      readAt: READ_AT,
      reasonCode: "connection_refused",
      retryable: true,
      failureDomain: "service:admin",
      requestId: "req-1",
      supportReference: "AIVO-2481ABCD",
      customerSafeCategory: "enrollment",
      ...extra,
    };
  }
  return bag;
}

/** Every overview-backed source serving verified last-known-good data. */
export function staleBag(): DistrictSourceBag {
  const bag = liveBag();
  for (const key of OVERVIEW_BACKED) {
    const prev = (bag as Record<string, AdminSourceResult<unknown>>)[key];
    (bag as Record<string, AdminSourceResult<unknown>>)[key] = {
      ...prev,
      state: "stale",
      reasonCode: "db_unreachable",
      retryable: true,
      failureDomain: "district-overview",
      snapshotAt: SNAP_AT,
    };
  }
  return bag;
}
