import "server-only";

/**
 * District / sponsor-organization source readers (redesign Phase 4).
 *
 * One authenticated read of the district overview read model backs most
 * sources; each logical source then projects INDEPENDENTLY through the
 * backend's per-source read-state envelope — a failed sub-read carries its
 * own state into its own card. This is NOT "wrap the monolith in ok": the
 * state of every projected source comes from the backend's per-source
 * envelope (P0-2), and a transport-level failure degrades every projected
 * source to the transport outcome. The district IEP window source is an
 * independent in-process read model.
 *
 * Authorization doctrine: the caller passes the VERIFIED role/scope and the
 * list of sources the registry authorized. Only those keys are projected —
 * an unauthorized source is never fetched, never serialized, never in the
 * bag (absent ≠ unavailable).
 */
import {
  okResult,
  partialResult,
  supportReferenceFromRequestId,
  validateDistrictOverview,
  type AdminSourceResult,
  type AdminSourceScope,
} from "@aivo/admin-contracts";
import { createCounter, createLogger } from "@aivo/observability";
import type { DistrictOverview, OverviewSourceEnvelope, DistrictIepSummary } from "@/lib/api";
import type { SessionData } from "@/lib/auth/session";
import { canonicalDistrictSummary } from "./overview-validation";
import { readService, failedSource, type ServiceReadFailed } from "./server";

const contractLog = createLogger("admin-dashboard-district-contract");
// Contract mismatches get their own counter (P0-E/P0-F gate 9): a schema
// break must be VISIBLE in telemetry as itself, never folded into the
// generic transport-failure series.
const contractMismatchCounter = createCounter("admin_source_contract_mismatch_total", ["svc"]);

export interface DistrictSourceBag {
  organizationSummary?: AdminSourceResult<{
    name: string | null;
    orgKind: "district" | "nonprofit" | "foundation";
    seatLimit: number | null;
  }>;
  schools?: AdminSourceResult<NonNullable<DistrictOverview["schools"]>>;
  learners?: AdminSourceResult<NonNullable<DistrictOverview["learners"]>>;
  seats?: AdminSourceResult<NonNullable<DistrictOverview["pilots"]>>;
  participationTrend?: AdminSourceResult<{
    trendDays: NonNullable<DistrictOverview["trendDays"]>;
    hasTrend: boolean;
    observedTrendDays: number;
    windowDays: number;
  }>;
  rosterHealth?: AdminSourceResult<{
    schoolsTotal: number | null;
    schoolsNotRostered: number | null;
  }>;
  compliance?: AdminSourceResult<DistrictOverview["compliance"]>;
  learnersBySchool?: AdminSourceResult<NonNullable<DistrictOverview["learnersBySchool"]>>;
  districtSped?: AdminSourceResult<NonNullable<DistrictOverview["spedSummary"]>>;
  districtIep?: AdminSourceResult<DistrictIepSummary>;
  setupSignals?: AdminSourceResult<NonNullable<DistrictOverview["setupSignals"]>>;
  auditActivity?: AdminSourceResult<NonNullable<DistrictOverview["recentActivity"]>>;
  /** META (not a source): what window the endpoint actually applied. */
  periodResolution?: DistrictOverview["periodResolution"];
}

import { DISTRICT_SOURCE_KEYS, type DistrictSourceKey } from "./keys";
import { DISTRICT_SOURCE_CATEGORY } from "../source-categories";

export { DISTRICT_SOURCE_KEYS };
export type { DistrictSourceKey };

/**
 * INTERNAL source identity — server logs, telemetry, tests. Customer
 * surfaces render only the customerSafeCategory stamped below (WS-H).
 */
const SOURCE_LABEL: Record<DistrictSourceKey, string> = {
  organizationSummary: "admin-svc · district overview · organization",
  schools: "admin-svc · district overview · schools",
  learners: "admin-svc · district overview · learners",
  seats: "admin-svc · district overview · pilots & seats",
  participationTrend: "admin-svc · district_mastery_daily",
  rosterHealth: "admin-svc · integration_connections",
  compliance: "admin-svc · district compliance evidence",
  learnersBySchool: "admin-svc · district overview · learners by school",
  districtSped: "admin-svc · district overview · SPED roll-up",
  districtIep: "web · iep compliance read model",
  setupSignals: "admin-svc · district overview · setup",
  auditActivity: "admin-svc · district_activity_log",
};

/** Map a backend envelope + section into a typed AdminSourceResult. */
function project<T>(
  key: DistrictSourceKey,
  envelope: OverviewSourceEnvelope | undefined,
  data: T | null,
  scope: AdminSourceScope,
  extras: { methodology?: string; contractVersion?: string } = {},
): AdminSourceResult<T> {
  const source = SOURCE_LABEL[key];
  const customerSafeCategory = DISTRICT_SOURCE_CATEGORY[key];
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
  // "stale" is readable: the backend re-served the last VERIFIED aggregate
  // with its real age (snapshotAt) — the card renders the value with an
  // honest freshness stamp, never as live and never as a fabricated zero.
  const readable =
    envelope.state === "ok" ||
    envelope.state === "empty" ||
    envelope.state === "partial" ||
    envelope.state === "stale";
  return {
    state: envelope.state,
    data: readable ? data : null,
    source,
    readAt: envelope.readAt,
    ...(envelope.sourceAsOf ? { sourceAsOf: envelope.sourceAsOf } : {}),
    ...(envelope.missingSources ? { missingSources: envelope.missingSources } : {}),
    ...(envelope.reasonCode ? { reasonCode: envelope.reasonCode } : {}),
    ...(envelope.retryable !== undefined ? { retryable: envelope.retryable } : {}),
    ...(envelope.snapshotAt ? { snapshotAt: envelope.snapshotAt } : {}),
    ...(envelope.failureDomain ? { failureDomain: envelope.failureDomain } : {}),
    ...(extras.methodology ? { methodology: extras.methodology } : {}),
    ...(extras.contractVersion ? { contractVersion: extras.contractVersion } : {}),
    scope,
    customerSafeCategory,
  };
}

/**
 * Read every AUTHORIZED district source. `keys` comes from the registry
 * (role intent ∩ verified scope) — nothing outside it is fetched or
 * projected.
 */
export async function readDistrictSources(
  session: SessionData,
  tenantId: string,
  keys: readonly DistrictSourceKey[],
  period?: string,
): Promise<DistrictSourceBag> {
  const bag: DistrictSourceBag = {};
  const want = new Set(keys);
  const scope: AdminSourceScope = { tenantId, kind: "organization" };
  const overviewBacked = DISTRICT_SOURCE_KEYS.filter((k) => k !== "districtIep");
  const needsOverview = overviewBacked.some((k) => want.has(k));

  const [overviewRead, iepRead] = await Promise.all([
    needsOverview
      ? readService<DistrictOverview>(
          "admin",
          `/admin/districts/${encodeURIComponent(tenantId)}/overview${period ? `?period=${encodeURIComponent(period)}` : ""}`,
          session,
        )
      : Promise.resolve(null),
    want.has("districtIep") ? readDistrictIepSummary(session) : Promise.resolve(null),
  ]);

  let overviewValidation: ReturnType<typeof validateDistrictOverview> | null = null;
  if (overviewRead) {
    if (overviewRead.kind === "failed") {
      for (const key of overviewBacked) {
        if (!want.has(key)) continue;
        bag[key] = failedSource(overviewRead as ServiceReadFailed, {
          source: SOURCE_LABEL[key],
          readAt: new Date().toISOString(),
          scope,
          customerSafeCategory: DISTRICT_SOURCE_CATEGORY[key],
        }) as never;
      }
    } else if (
      !(overviewValidation = validateDistrictOverview(overviewRead.body)).ok ||
      overviewValidation.overview.districtId !== tenantId
    ) {
      // Response-contract validation BEFORE projection (P0-E): a shape break
      // is a `contract_mismatch` — its own class, never a generic network
      // outage, never retryable. Mismatch details (dot-paths + codes only,
      // no values) go to the server log under the read's request id; the
      // cards carry the machine code and the customer-safe support
      // reference.
      contractMismatchCounter.increment(1, { svc: "admin" });
      contractLog.warn("district_overview_contract_mismatch", {
        request_id: overviewRead.requestId,
        trace_id: overviewRead.traceId,
        contract_version: overviewRead.contractVersion ?? null,
        mismatches: overviewValidation.ok ? ["districtId: mismatch"] : overviewValidation.mismatches,
      });
      const mismatch: ServiceReadFailed = {
        kind: "failed",
        state: "unavailable",
        reasonCode: "contract_mismatch",
        retryable: false,
        failureDomain: "service:admin",
        requestId: overviewRead.requestId,
        traceId: overviewRead.traceId,
        supportReference: supportReferenceFromRequestId(overviewRead.requestId),
        status: overviewRead.status,
        durationMs: overviewRead.durationMs,
      };
      for (const key of overviewBacked) {
        if (!want.has(key)) continue;
        bag[key] = failedSource(mismatch, {
          source: SOURCE_LABEL[key],
          readAt: new Date().toISOString(),
          scope,
          customerSafeCategory: DISTRICT_SOURCE_CATEGORY[key],
        }) as never;
      }
    } else {
      const d = overviewRead.body;
      const env = d.sources;
      if (d.periodResolution) bag.periodResolution = d.periodResolution;
      if (want.has("organizationSummary")) {
        bag.organizationSummary = project(
          "organizationSummary",
          env.organizationSummary,
          d.districtName !== null || d.orgKind !== null
            ? { name: d.districtName, orgKind: d.orgKind ?? "district", seatLimit: d.seatLimit }
            : null,
          scope,
        );
      }
      if (want.has("schools")) bag.schools = project("schools", env.schools, d.schools, scope);
      if (want.has("learners")) bag.learners = project("learners", env.learners, d.learners, scope);
      if (want.has("seats")) bag.seats = project("seats", env.seats, d.pilots, scope);
      if (want.has("participationTrend")) {
        bag.participationTrend = project(
          "participationTrend",
          env.participationTrend,
          d.trendDays
            ? {
                trendDays: d.trendDays,
                hasTrend: d.hasTrend,
                observedTrendDays: d.observedTrendDays,
                windowDays: d.windowDays,
              }
            : null,
          scope,
        );
      }
      if (want.has("rosterHealth")) {
        bag.rosterHealth = project(
          "rosterHealth",
          env.rosterHealth,
          { schoolsTotal: d.schools?.total ?? null, schoolsNotRostered: d.schoolsNotRostered },
          scope,
          { methodology: "rosterHealth" },
        );
      }
      if (want.has("compliance")) {
        bag.compliance = project("compliance", env.compliance, d.compliance, scope, {
          methodology: "compliance",
        });
      }
      if (want.has("learnersBySchool")) {
        bag.learnersBySchool = project("learnersBySchool", env.learnersBySchool, d.learnersBySchool, scope);
      }
      if (want.has("districtSped")) {
        bag.districtSped = project("districtSped", env.districtSped, d.spedSummary, scope);
      }
      if (want.has("setupSignals")) {
        bag.setupSignals = project("setupSignals", env.setupSignals, d.setupSignals, scope);
      }
      if (want.has("auditActivity")) {
        bag.auditActivity = project("auditActivity", env.auditActivity, d.recentActivity, scope);
      }
      // Contract version rides every projected result (WS-A): one place,
      // straight from the validated response's header.
      if (overviewRead.contractVersion) {
        for (const key of overviewBacked) {
          const projected = bag[key];
          if (projected) (projected as { contractVersion?: string }).contractVersion = overviewRead.contractVersion;
        }
      }
    }
  }

  if (want.has("districtIep") && iepRead) {
    bag.districtIep = iepRead;
  }
  return bag;
}

/**
 * Map the CANONICAL iep-svc district summary (cohort-suppressed counts)
 * onto the dashboard summary shape. Returns null when a field the card
 * renders is suppressed — a suppressed cohort must surface as a partial
 * read, never as a fabricated number.
 */
export function mapCanonicalDistrictIepSummary(body: {
  byLifecycle?: Record<string, { count: number | null }>;
  overdueAnnualReviews?: { count: number | null };
  reviewsDueIn30Days?: { count: number | null };
  unsignedActiveVersions?: { count: number | null };
}): { summary: DistrictIepSummary; suppressed: string[] } {
  const suppressed: string[] = [];
  const take = (name: string, cohort: { count: number | null } | undefined): number => {
    if (!cohort) return 0;
    if (cohort.count === null) {
      suppressed.push(name);
      return 0; // placeholder — callers MUST treat any suppression as partial
    }
    return cohort.count;
  };
  const summary: DistrictIepSummary = {
    active: take("active", body.byLifecycle?.active),
    reviewsDueIn30Days: take("reviewsDueIn30Days", body.reviewsDueIn30Days),
    dueForReview: take("dueForReview", body.reviewsDueIn30Days),
    overdue: take("overdue", body.overdueAnnualReviews),
    drafts: take("drafts", body.byLifecycle?.draft),
    awaitingSignatures: take("awaitingSignatures", body.unsignedActiveVersions),
    // The canonical store has no ingestion-review pipeline or monthly
    // activation feed on this read model; 0 is the documented
    // absent-domain convention (matching the legacy summary's
    // unreadParentUpdates), not a failed read.
    evaluationsInProgress: 0,
    finalisedThisMonth: 0,
    unreadParentUpdates: 0,
  };
  return { summary, suppressed };
}

/**
 * District IEP window counts — an INDEPENDENT source (its own failure
 * domain: "the IEP figure comes from a separate system" survives an
 * admin-svc outage).
 *
 * Ownership (WS-E): tenants cut over to the canonical IEP platform read
 * the tenant-scoped summary API served by services/iep-svc — the web never
 * touches sped_* tables. Legacy (non-cutover) tenants keep reading the
 * web-local Living IEP store through the service layer during the
 * documented compatibility window, now as ONE bounded SQL aggregate
 * instead of full-row loads; that path deletes with the store when the
 * migration window closes.
 */
async function readDistrictIepSummary(session: SessionData): Promise<AdminSourceResult<DistrictIepSummary>> {
  const readAt = new Date().toISOString();
  const source = SOURCE_LABEL.districtIep;
  try {
    const [{ getActor }, { can, isAdmin }, { isIepCanonicalEnabledForTenant }] = await Promise.all([
      import("@/server/core/http"),
      import("@/server/core/rbac"),
      import("@/server/services/iep/cutover"),
    ]);
    const actor = await getActor();
    if (!actor || !can(actor, "iep:read") || !isAdmin(actor.role)) {
      return {
        state: "permission_limited",
        data: null,
        source,
        readAt,
        reasonCode: "iep_read_denied",
        retryable: false,
        scope: { tenantId: actor?.tenantId ?? "", kind: "organization" },
        customerSafeCategory: "iep_compliance",
      };
    }
    const scope: AdminSourceScope = { tenantId: actor.tenantId, kind: "organization" };

    if (await isIepCanonicalEnabledForTenant(actor.tenantId)) {
      // Canonical boundary: services/iep-svc owns this tenant's IEP truth.
      const read = await readService<Parameters<typeof mapCanonicalDistrictIepSummary>[0]>(
        "iepCanonical",
        `/api/iep/district/${encodeURIComponent(actor.tenantId)}/summary`,
        session,
      );
      if (read.kind === "failed") {
        return failedSource(read, {
          source: "iep-svc · district summary",
          readAt,
          scope,
          customerSafeCategory: "iep_compliance",
        });
      }
      const parsed = canonicalDistrictSummary.safeParse(read.body);
      if (!parsed.success || parsed.data.districtId !== actor.tenantId) {
        return {
          state: "unavailable",
          data: null,
          source: "iep-svc · district summary",
          readAt,
          reasonCode: "contract_mismatch",
          retryable: false,
          scope,
          customerSafeCategory: "iep_compliance",
          supportReference: supportReferenceFromRequestId(read.requestId),
        };
      }
      const { summary, suppressed } = mapCanonicalDistrictIepSummary(parsed.data);
      if (suppressed.length > 0) {
        // Cohort-suppressed aggregates: an honest partial, never numbers.
        return {
          state: "partial",
          data: null,
          source: "iep-svc · district summary",
          readAt,
          missingSources: suppressed.map((f) => `suppressed_small_cohort:${f}`),
          reasonCode: "suppressed_small_cohort",
          retryable: false,
          methodology: "districtIep.canonical",
          scope,
          customerSafeCategory: "iep_compliance",
        };
      }
      const empty = summary.active === 0 && summary.overdue === 0 && summary.dueForReview === 0;
      return okResult(summary, {
        source: "iep-svc · district summary",
        readAt,
        isEmpty: empty,
        methodology: "districtIep.canonical",
        scope,
        customerSafeCategory: "iep_compliance",
      });
    }

    const [{ getDb }, { getDistrictIepSummary }] = await Promise.all([
      import("@/server/db/client"),
      import("@/server/services/iep/compliance"),
    ]);
    const db = await getDb();
    const summary = await getDistrictIepSummary(db, actor);
    const empty = summary.active === 0 && summary.overdue === 0 && summary.dueForReview === 0;
    return okResult(summary, {
      source,
      readAt,
      isEmpty: empty,
      methodology: "districtIep",
      scope,
      customerSafeCategory: "iep_compliance",
    });
  } catch {
    return {
      state: "unavailable",
      data: null,
      source,
      readAt,
      reasonCode: "read_failed",
      retryable: true,
      customerSafeCategory: "iep_compliance",
    };
  }
}

/** Test hook: a partial bag entry for registry unit tests. */
export const __testing = { project, partialResult };
