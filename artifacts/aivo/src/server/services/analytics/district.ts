/**
 * District analytics (PRD gap H) — a READ-ONLY KPI aggregation for a district admin.
 *
 * Gives a tenant-scoped roll-up of enrollment, brain-clone approval posture, COPPA consent
 * coverage, and recent engagement — assembled entirely from EXISTING tables (learners,
 * brain_states, consents, event_log). No new table, no migration: real aggregation only.
 *
 * Everything is scoped by `actor.tenantId` (multi-tenant isolation), and the read itself is
 * audited (Phase E, action "view_district_analytics"). The 30-day engagement window is computed
 * from the injectable `now` so tests are deterministic.
 */
import { and, eq, gte, inArray } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { appendAudit } from "../../core/audit";

/** Brain-clone statuses that block teaching until a human reviews them. */
const PENDING_REVIEW_STATUS = "pending_parent_review";

/** Engagement window (days) — counted back from the injectable `now`. */
const ENGAGEMENT_WINDOW_DAYS = 30;

/** Event types that count a learner as "active" in the window. */
const SESSION_EVENT_TYPES = ["learner.session.completed", "homework.session.completed"] as const;

/** The small fixed set of event types we roll up by count over the window. */
const ENGAGEMENT_EVENT_TYPES = [
  "learner.session.completed",
  "homework.session.completed",
  "engagement.xp_earned",
] as const;

export interface DistrictAnalytics {
  tenantId: string;
  generatedAt: string;
  learners: {
    total: number;
    byFunctioningLevel: Record<string, number>;
  };
  brains: {
    total: number;
    byApprovalStatus: Record<string, number>;
    pendingReview: number;
  };
  consent: {
    active: number;
    learnersWithoutActiveConsent: number;
  };
  engagement: {
    windowDays: number;
    activeLearners: number;
    eventsByType: Record<string, number>;
  };
}

/** Tally a list of rows by a string key into a plain Record. */
function tallyBy<T>(rows: readonly T[], key: (row: T) => string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const row of rows) {
    const k = key(row);
    out[k] = (out[k] ?? 0) + 1;
  }
  return out;
}

/**
 * Tenant-scoped district KPIs. READ-ONLY: the only write is the audit append. Every query is
 * filtered by `actor.tenantId`, so a second tenant's rows can never leak in.
 */
export async function getDistrictAnalytics(
  db: Db,
  actor: Actor,
  now: Date = new Date(),
): Promise<DistrictAnalytics> {
  const tenantId = actor.tenantId;
  const windowStart = new Date(now.getTime() - ENGAGEMENT_WINDOW_DAYS * 24 * 60 * 60 * 1000);

  // --- Enrollment: learners by functioning level ----------------------------------------
  const learnerRows = await db
    .select({ functioningLevel: s.learners.functioningLevel })
    .from(s.learners)
    .where(eq(s.learners.tenantId, tenantId));

  // --- Brain clones: total, by approval status, pending review --------------------------
  const brainRows = await db
    .select({ approvalStatus: s.brainStates.approvalStatus })
    .from(s.brainStates)
    .where(eq(s.brainStates.tenantId, tenantId));
  const byApprovalStatus = tallyBy(brainRows, (r) => r.approvalStatus);

  // --- Consent coverage: active consents + learners lacking one -------------------------
  const consentRows = await db
    .select({ learnerId: s.consents.learnerId, status: s.consents.status })
    .from(s.consents)
    .where(eq(s.consents.tenantId, tenantId));
  const activeConsents = consentRows.filter((c) => c.status === "active");
  const learnersWithActiveConsent = new Set(activeConsents.map((c) => c.learnerId));
  const allLearnerIds = await db
    .select({ id: s.learners.id })
    .from(s.learners)
    .where(eq(s.learners.tenantId, tenantId));
  const learnersWithoutActiveConsent = allLearnerIds.filter(
    (l) => !learnersWithActiveConsent.has(l.id),
  ).length;

  // --- Engagement: in-window session/xp events ------------------------------------------
  // Distinct learners with a session completion in the window, and per-type counts over the
  // same window for the fixed engagement event set. Window is filtered in SQL on occurredAt.
  const windowEvents = await db
    .select({ type: s.eventLog.type, subjectId: s.eventLog.subjectId })
    .from(s.eventLog)
    .where(
      and(
        eq(s.eventLog.tenantId, tenantId),
        inArray(s.eventLog.type, ENGAGEMENT_EVENT_TYPES as unknown as string[]),
        gte(s.eventLog.occurredAt, windowStart),
      ),
    );

  const sessionTypes = new Set<string>(SESSION_EVENT_TYPES);
  const activeLearnerIds = new Set<string>();
  for (const e of windowEvents) {
    if (sessionTypes.has(e.type) && e.subjectId) activeLearnerIds.add(e.subjectId);
  }
  const eventsByType: Record<string, number> = {};
  for (const t of ENGAGEMENT_EVENT_TYPES) eventsByType[t] = 0;
  for (const e of windowEvents) eventsByType[e.type] = (eventsByType[e.type] ?? 0) + 1;

  // Audited read (Phase E) — the single write performed by this read-only aggregation.
  await appendAudit(db, {
    tenantId,
    actorId: actor.id,
    actorRole: actor.role,
    action: "view_district_analytics",
    resource: "analytics/district",
  });

  return {
    tenantId,
    generatedAt: now.toISOString(),
    learners: {
      total: learnerRows.length,
      byFunctioningLevel: tallyBy(learnerRows, (r) => r.functioningLevel),
    },
    brains: {
      total: brainRows.length,
      byApprovalStatus,
      pendingReview: byApprovalStatus[PENDING_REVIEW_STATUS] ?? 0,
    },
    consent: {
      active: activeConsents.length,
      learnersWithoutActiveConsent,
    },
    engagement: {
      windowDays: ENGAGEMENT_WINDOW_DAYS,
      activeLearners: activeLearnerIds.size,
      eventsByType,
    },
  };
}
