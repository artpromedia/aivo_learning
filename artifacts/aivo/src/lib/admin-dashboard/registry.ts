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
import {
  deriveIncidents,
  isOperationalSource,
  isReadable,
  pageHealthOf,
  snapshotOf,
  type AdminSourceResult,
  type CustomerAdminRole,
} from "@aivo/admin-contracts";
import { buildDistrictViewModel } from "./district-builders";
import { buildSchoolViewModel } from "./school-builders";
import { buildSpedViewModel } from "./sped-builders";
import {
  DISTRICT_SOURCE_CATEGORY,
  SCHOOL_SOURCE_CATEGORY,
  SPED_SOURCE_CATEGORY,
} from "./source-categories";
import {
  DISTRICT_SOURCE_KEYS,
  SCHOOL_SOURCE_KEYS,
  SPED_SOURCE_KEYS,
  type DistrictSourceKey,
  type SchoolSourceKey,
  type SpedSourceKey,
} from "./sources/keys";
import { withDashboardNavigation } from "./navigation";
import { incidentBannerViews } from "./view-helpers";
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
  // School-scoped compositions require a RESOLVED campus (school-scope
  // canonicalization): a school/caseload scope whose campus failed to
  // resolve (denied selection, missing claims) reads NOTHING — never a
  // downgraded tenant-wide set, never the tenant id standing in for a
  // school.
  if ((scope.kind === "school" || scope.kind === "caseload") && !scope.schoolId) return [];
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

function bagEntries(
  bag: Record<string, AdminSourceResult<unknown> | undefined>,
): Array<{ key: string; result: AdminSourceResult<unknown> }> {
  const entries: Array<{ key: string; result: AdminSourceResult<unknown> }> = [];
  for (const [key, value] of Object.entries(bag)) {
    // Bags may carry META entries (periodResolution) alongside source
    // envelopes — only values with a read state participate.
    if (value && typeof (value as { state?: unknown }).state === "string") {
      entries.push({ key, result: value });
    }
  }
  return entries;
}

const ROLE_CATEGORY: Record<CustomerAdminRole, Record<string, string>> = {
  district_admin: DISTRICT_SOURCE_CATEGORY,
  school_admin: SCHOOL_SOURCE_CATEGORY,
  sped_lead: SPED_SOURCE_CATEGORY,
};

/** Assemble the final view model for a role. Pure. */
export function buildViewModel(input: BuildInput): CustomerAdminDashboardViewModel {
  const { role, scope, period, bag, readAt } = input;
  const rawBody =
    role === "district_admin"
      ? buildDistrictViewModel(bag as DistrictSourceBag, scope, period)
      : role === "school_admin"
        ? buildSchoolViewModel(bag as SchoolSourceBag, scope)
        : buildSpedViewModel(bag as SpedSourceBag, scope);
  // One place adds the selected campus to every school-console link and
  // return context to record links + attention items (UX pack A-1).
  const body = withDashboardNavigation(rawBody, scope, period);

  const entries = bagEntries(bag as Record<string, AdminSourceResult<unknown> | undefined>);
  const periodAware = body.panels.some((p) => p.kind === "trend");
  const periodResolution =
    (bag as { periodResolution?: CustomerAdminDashboardViewModel["periodResolution"] }).periodResolution ?? null;
  // A role is read-only on this dashboard when it holds no real mutation
  // quick-action (today: SPED lead — drill-downs only).
  const readOnly = role === "sped_lead";

  // One shared failure → ONE parent incident; page health speaks customer
  // words. The per-source snapshot census stays for telemetry only.
  const incidents = deriveIncidents(entries);
  const pageHealth = pageHealthOf(entries, incidents);
  const categoryMap = ROLE_CATEGORY[role];
  const lastVerifiedAt = entries.reduce<string | null>((newest, { result }) => {
    if (result.state !== "stale") return newest;
    const at = result.snapshotAt ?? result.sourceAsOf;
    return at && (!newest || at > newest) ? at : newest;
  }, null);

  // Drawer-only section census: sections (not internal sources), with
  // setup/access items excluded from both sides.
  const operational = entries.filter(({ result }) => isOperationalSource(result));
  const sectionCensus = {
    countable: operational.length,
    reporting: operational.filter(({ result }) => isReadable(result.state)).length,
  };
  const iepEntry = entries.find((e) => e.key === "districtIep");
  const independentIepCurrent =
    incidents.length > 0
    && !!iepEntry
    && isReadable(iepEntry.result.state)
    && iepEntry.result.state !== "stale"
    && !incidents.some((i) => i.affectedSourceKeys.includes("districtIep"));

  return {
    role,
    scope,
    period,
    periodAware,
    periodResolution,
    snapshot: snapshotOf(entries.map((e) => e.result), readAt),
    pageHealth,
    incidents: incidentBannerViews(incidents, entries, (key) => categoryMap[key]),
    lastVerifiedAt,
    sectionCensus,
    independentIepCurrent,
    ...body,
    readOnly,
  };
}
