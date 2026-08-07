/**
 * Role-aware view-model registry for the customer-admin dashboards
 * (redesign Phase 5). PURE — no network, no React.
 *
 * Authorization doctrine: registry intent NEVER grants access. ROLE_SOURCES
 * is what a role's dashboard wants; sourcesForRoleAndScope intersects that
 * intent with the VERIFIED role + scope kind. A source absent from the
 * result is never fetched, never serialized, and appears in no bag —
 * "absent because forbidden" is a different fact from "present but
 * unavailable", and the components render neither as data.
 */
import { snapshotOf, type AdminSourceResult, type CustomerAdminRole } from "@aivo/admin-contracts";
import { buildDistrictViewModel } from "./district-builders";
import { buildSchoolViewModel } from "./school-builders";
import { buildSpedViewModel } from "./sped-builders";
import {
  DISTRICT_SOURCE_KEYS,
  SCHOOL_SOURCE_KEYS,
  SPED_SOURCE_KEYS,
  type DistrictSourceKey,
  type SchoolSourceKey,
  type SpedSourceKey,
} from "./sources/keys";
import type { DistrictSourceBag } from "./sources/district";
import type { SchoolSourceBag } from "./sources/school";
import type { SpedSourceBag } from "./sources/sped";
import type { AcademicPeriod, CustomerAdminDashboardViewModel, CustomerAdminScope } from "./types";

export type CustomerSourceKey = DistrictSourceKey | SchoolSourceKey | SpedSourceKey;

/**
 * Which SCOPE KIND owns each source — the second gate after role intent.
 * A district source can only be read at organization scope, school sources
 * at school scope, SPED sources at caseload scope.
 */
export const SOURCE_SCOPE: Record<string, "organization" | "school" | "caseload"> = {
  ...Object.fromEntries(DISTRICT_SOURCE_KEYS.map((k) => [k, "organization" as const])),
  ...Object.fromEntries(SCHOOL_SOURCE_KEYS.map((k) => [k, "school" as const])),
  ...Object.fromEntries(SPED_SOURCE_KEYS.map((k) => [k, "caseload" as const])),
  // Keys shared between school and sped vocabularies resolve by role below.
};

/** Per-role source intent (SPEC §7 role-to-source matrix). */
export const ROLE_SOURCES: Record<CustomerAdminRole, readonly CustomerSourceKey[]> = {
  district_admin: DISTRICT_SOURCE_KEYS,
  school_admin: SCHOOL_SOURCE_KEYS,
  // SPED leads get a DISTINCT vocabulary — principal sources (imports,
  // rosterHealth, staff, lessonActivity…) are not in it at all.
  sped_lead: SPED_SOURCE_KEYS,
};

/**
 * Intent ∩ verified scope. The scope kind must match the role's expected
 * scope — a mismatched session (e.g. a school-scoped session asking for the
 * organization dashboard) yields NO sources rather than a downgraded set.
 */
export function sourcesForRoleAndScope(
  role: CustomerAdminRole,
  scope: CustomerAdminScope,
): readonly CustomerSourceKey[] {
  const expected: Record<CustomerAdminRole, CustomerAdminScope["kind"]> = {
    district_admin: "organization",
    school_admin: "school",
    sped_lead: "caseload",
  };
  if (scope.kind !== expected[role]) return [];
  if (!scope.tenantId) return [];
  return ROLE_SOURCES[role];
}

export interface BuildInput {
  role: CustomerAdminRole;
  scope: CustomerAdminScope;
  period: AcademicPeriod;
  bag: DistrictSourceBag | SchoolSourceBag | SpedSourceBag;
  /** One clock for the whole request. */
  readAt: string;
}

function bagResults(bag: Record<string, AdminSourceResult<unknown> | undefined>): AdminSourceResult<unknown>[] {
  const seen = new Set<AdminSourceResult<unknown>>();
  for (const value of Object.values(bag)) {
    // Bags may carry META entries (periodResolution) alongside source
    // envelopes — only values with a read state participate in the snapshot.
    if (value && typeof (value as { state?: unknown }).state === "string") seen.add(value);
  }
  return [...seen];
}

/** Assemble the final view model for a role. Pure. */
export function buildViewModel(input: BuildInput): CustomerAdminDashboardViewModel {
  const { role, scope, period, bag, readAt } = input;
  const body =
    role === "district_admin"
      ? buildDistrictViewModel(bag as DistrictSourceBag, scope)
      : role === "school_admin"
        ? buildSchoolViewModel(bag as SchoolSourceBag, scope)
        : buildSpedViewModel(bag as SpedSourceBag, scope);

  const results = bagResults(bag as Record<string, AdminSourceResult<unknown> | undefined>);
  const periodAware = body.panels.some((p) => p.kind === "trend");
  const periodResolution =
    (bag as { periodResolution?: CustomerAdminDashboardViewModel["periodResolution"] }).periodResolution ?? null;
  // A role is read-only on this dashboard when it holds no real mutation
  // quick-action (today: SPED lead — drill-downs only).
  const readOnly = role === "sped_lead";

  return {
    role,
    scope,
    period,
    periodAware,
    periodResolution,
    snapshot: snapshotOf(results, readAt),
    ...body,
    readOnly,
  };
}
