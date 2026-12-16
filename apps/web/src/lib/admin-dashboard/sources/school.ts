import "server-only";

/**
 * School / program admin source readers (redesign Phase 4). One
 * authenticated read of the school overview read model backs the sources;
 * each logical source projects independently through the backend's
 * per-source envelope (P0-2). Unauthorized keys are never fetched or
 * projected.
 */
import {
  selectSchoolForScope, supportReferenceFromRequestId, type AdminSourceResult, type AdminSourceScope,
} from "@aivo/admin-contracts";
import { schoolEnvelope, schoolHeader, validSchoolData } from "./overview-validation";
import type { OverviewSourceEnvelope, SchoolOverview } from "@/lib/api";
import type { SessionData } from "@/lib/auth/session";
import { readService, failedSource, type ServiceReadFailed } from "./server";
import { SCHOOL_SOURCE_CATEGORY } from "../source-categories";

export interface SchoolSourceBag {
  schoolSummary?: AdminSourceResult<{ name: string | null }>;
  learners?: AdminSourceResult<{
    total: number | null;
    new30d: number | null;
    supportBreakdown: NonNullable<SchoolOverview["supportBreakdown"]> | null;
  }>;
  staff?: AdminSourceResult<{ total: number | null }>;
  classes?: AdminSourceResult<{ total: number | null; new30d: number | null }>;
  lessonActivity?: AdminSourceResult<{
    completionRate: number | null;
    hasLessonActivity: boolean | null;
    sessionsInWindow: number | null;
    termTrend: NonNullable<SchoolOverview["termTrend"]> | null;
    windowDays: number;
    activeLearnersInPeriod?: number | null;
    previousActiveLearnersInPeriod?: number | null;
    previousCompletionRate?: number | null;
    previousSessionsInWindow?: number | null;
    previousWindow?: { windowStart: string; windowEnd: string } | null;
    previousWindowState?: "ok" | "unavailable" | null;
  }>;
  classHealth?: AdminSourceResult<NonNullable<SchoolOverview["classes"]>>;
  rosterHealth?: AdminSourceResult<NonNullable<SchoolOverview["rostering"]>>;
  imports?: AdminSourceResult<NonNullable<SchoolOverview["recentImports"]>>;
  schoolIep?: AdminSourceResult<{
    activeIepGoals: number | null;
    windows: NonNullable<SchoolOverview["iepWindows"]> | null;
    upcomingReviews: NonNullable<SchoolOverview["upcomingIepReviews"]> | null;
  }>;
  interventions?: AdminSourceResult<NonNullable<SchoolOverview["interventionsSummary"]>>;
  consent?: AdminSourceResult<NonNullable<SchoolOverview["parentAcknowledgmentsSummary"]>>;
  caseload?: AdminSourceResult<{
    byTherapist: NonNullable<SchoolOverview["caseloadByTherapist"]>;
    totalActive: number | null;
    scanned: number | null;
    truncated: boolean | null;
  }>;
  auditActivity?: AdminSourceResult<NonNullable<SchoolOverview["recentAuditActivity"]>>;
  /** META (not a source): what window the endpoint actually applied. */
  periodResolution?: SchoolOverview["periodResolution"];
}

import { SCHOOL_SOURCE_KEYS, type SchoolSourceKey } from "./keys";

export { SCHOOL_SOURCE_KEYS };
export type { SchoolSourceKey };

const SOURCE_LABEL: Record<SchoolSourceKey, string> = {
  schoolSummary: "admin-svc · school overview · school",
  learners: "admin-svc · school overview · learners",
  staff: "admin-svc · school overview · staff",
  classes: "admin-svc · school overview · classes",
  lessonActivity: "admin-svc · lesson_sessions",
  classHealth: "admin-svc · school overview · class health",
  rosterHealth: "admin-svc · school overview · rostering",
  imports: "admin-svc · learner_import_jobs",
  schoolIep: "admin-svc · iep_profiles",
  interventions: "admin-svc · interventions",
  consent: "admin-svc · consent_records",
  caseload: "admin-svc · caseload_assignments",
  auditActivity: "admin-svc · admin_audit_log",
};

function project<T>(
  key: SchoolSourceKey,
  envelope: OverviewSourceEnvelope | undefined,
  data: T | null,
  scope: AdminSourceScope,
  extras: { methodology?: string } = {},
): AdminSourceResult<T> {
  const source = SOURCE_LABEL[key];
  const customerSafeCategory = SCHOOL_SOURCE_CATEGORY[key];
  if (!envelope) {
    return {
      state: "unavailable",
      data: null,
      source,
      readAt: new Date().toISOString(),
      reasonCode: "envelope_missing",
      retryable: true,
      scope,
      customerSafeCategory,
    };
  }
  const readable =
    envelope.state === "ok" || envelope.state === "empty" || envelope.state === "partial" ||
    envelope.state === "stale";
  if (
    !schoolEnvelope.safeParse(envelope).success ||
    (readable && !(envelope.state === "partial" && data === null) && !validSchoolData(key, data))
  ) {
    return {
      state: "unavailable",
      data: null,
      source,
      readAt: new Date().toISOString(),
      reasonCode: "contract_mismatch",
      retryable: false,
      scope,
      customerSafeCategory,
    };
  }
  return {
    state: envelope.state,
    data: readable ? data : null,
    source,
    readAt: envelope.readAt,
    ...(envelope.snapshotAt ? { snapshotAt: envelope.snapshotAt } : {}),
    ...(envelope.failureDomain ? { failureDomain: envelope.failureDomain } : {}),
    ...(envelope.sourceAsOf ? { sourceAsOf: envelope.sourceAsOf } : {}),
    ...(envelope.missingSources ? { missingSources: envelope.missingSources } : {}),
    ...(envelope.reasonCode ? { reasonCode: envelope.reasonCode } : {}),
    ...(envelope.retryable !== undefined ? { retryable: envelope.retryable } : {}),
    ...(extras.methodology ? { methodology: extras.methodology } : {}),
    scope,
    customerSafeCategory,
  };
}

/** Shared transport: one overview read, per-source projection. */
export async function readSchoolSources(
  session: SessionData,
  schoolId: string,
  keys: readonly SchoolSourceKey[],
  scopeKind: "school" | "caseload",
  period?: string,
): Promise<SchoolSourceBag> {
  const bag: SchoolSourceBag = {};
  const want = new Set(keys);
  if (want.size === 0) return bag;
  // Fail closed: no resolved campus, no read. The registry gate already
  // yields no keys for an unresolved campus; this guard makes the reader
  // itself refuse rather than fetch with an empty path segment.
  if (!schoolId || !session.tenantId) return bag;
  const selected = selectSchoolForScope({
    requestedSchoolId: schoolId,
    tenantId: session.tenantId,
    primarySchoolId: session.schoolId ?? null,
    availableSchoolIds: session.availableSchoolIds ?? null,
    allowLegacyTenantAlias: true,
  });
  if (!selected.ok || selected.schoolId !== schoolId) return bag;
  // Scope identity (school-scope canonicalization): the ORGANIZATION is the
  // session's verified tenant; the campus is the resolved school id. The
  // former `tenantId: schoolId` conflation is gone — admin-svc resolves the
  // path id through the schools table / legacy alias mapping server-side.
  const scope: AdminSourceScope = {
    tenantId: session.tenantId,
    schoolId,
    kind: scopeKind,
  };

  const read = await readService<SchoolOverview>(
    "admin",
    `/admin/schools/${encodeURIComponent(schoolId)}/overview${period ? `?period=${encodeURIComponent(period)}` : ""}`,
    session,
  );

  // Only the identity-verified legacy tenant alias resolves to a different
  // canonical campus. A mismatched response for a durable campus is invalid.
  const reject = (failure: ServiceReadFailed) => {
    for (const key of SCHOOL_SOURCE_KEYS) {
      if (!want.has(key)) continue;
      bag[key] = failedSource(failure, {
        source: SOURCE_LABEL[key],
        readAt: new Date().toISOString(),
        scope,
        customerSafeCategory: SCHOOL_SOURCE_CATEGORY[key],
      }) as never;
    }
    return bag;
  };
  if (read.kind === "failed") return reject(read);
  const header = schoolHeader.safeParse(read.body);
  if (!header.success || (selected.source !== "legacy_tenant_alias" && header.data.schoolId !== schoolId)) {
    return reject({
      kind: "failed", state: "unavailable", reasonCode: "contract_mismatch", retryable: false,
      failureDomain: "service:admin", requestId: read.requestId,
      supportReference: supportReferenceFromRequestId(read.requestId),
    });
  }

  const d = read.body;
  const env = d.sources;
  if (d.periodResolution) bag.periodResolution = d.periodResolution;
  if (want.has("schoolSummary")) {
    bag.schoolSummary = project("schoolSummary", env.schoolSummary, { name: d.schoolName }, scope);
  }
  if (want.has("learners")) {
    bag.learners = project(
      "learners",
      env.learners,
      { total: d.counts?.learners, new30d: d.newLearners30d, supportBreakdown: d.supportBreakdown },
      scope,
    );
  }
  if (want.has("staff")) {
    bag.staff = project("staff", env.staff, { total: d.counts?.teachers }, scope);
  }
  if (want.has("classes")) {
    bag.classes = project("classes", env.classes, { total: d.counts?.classes, new30d: d.newClasses30d }, scope);
  }
  if (want.has("lessonActivity")) {
    const ext = d as unknown as Record<string, unknown>;
    bag.lessonActivity = project(
      "lessonActivity",
      env.lessonActivity,
      {
        completionRate: d.completionRate,
        hasLessonActivity: d.hasLessonActivity,
        sessionsInWindow: d.sessionsInWindow,
        termTrend: d.termTrend,
        windowDays: d.windowDays,
        activeLearnersInPeriod:
          typeof ext.activeLearnersInPeriod === "number" ? ext.activeLearnersInPeriod : null,
        previousActiveLearnersInPeriod:
          typeof ext.previousActiveLearnersInPeriod === "number"
            ? ext.previousActiveLearnersInPeriod
            : null,
        previousCompletionRate:
          typeof ext.previousCompletionRate === "number" ? ext.previousCompletionRate : null,
        previousSessionsInWindow:
          typeof ext.previousSessionsInWindow === "number" ? ext.previousSessionsInWindow : null,
        previousWindow:
          ext.previousWindow && typeof ext.previousWindow === "object"
            ? (ext.previousWindow as { windowStart: string; windowEnd: string })
            : null,
        previousWindowState:
          ext.previousWindowState === "ok" || ext.previousWindowState === "unavailable"
            ? ext.previousWindowState
            : null,
      },
      scope,
      { methodology: "completionRate" },
    );
  }
  if (want.has("classHealth")) {
    bag.classHealth = project("classHealth", env.classHealth, d.classes, scope, {
      methodology: "classHealth",
    });
  }
  if (want.has("rosterHealth")) {
    bag.rosterHealth = project("rosterHealth", env.rosterHealth, d.rostering, scope, {
      methodology: "rosterHealth",
    });
  }
  if (want.has("imports")) {
    bag.imports = project("imports", env.imports, d.recentImports, scope);
  }
  if (want.has("schoolIep")) {
    bag.schoolIep = project(
      "schoolIep",
      env.schoolIep,
      {
        activeIepGoals: d.activeIepGoals,
        windows: d.iepWindows,
        upcomingReviews: d.upcomingIepReviews,
      },
      scope,
    );
  }
  if (want.has("interventions")) {
    bag.interventions = project("interventions", env.interventions, d.interventionsSummary, scope);
  }
  if (want.has("consent")) {
    bag.consent = project("consent", env.consent, d.parentAcknowledgmentsSummary, scope);
  }
  if (want.has("auditActivity")) {
    bag.auditActivity = project("auditActivity", env.auditActivity, d.recentAuditActivity, scope);
  }
  if (want.has("caseload")) {
    bag.caseload = project(
      "caseload",
      env.caseload,
      d.caseloadByTherapist
        ? {
            byTherapist: d.caseloadByTherapist,
            totalActive: d.caseloadTotalActive,
            scanned: d.caseloadScanned,
            truncated: d.caseloadTruncated,
          }
        : null,
      scope,
    );
  }
  return bag;
}
