/**
 * Care-team adaptive overview projection (CARE-OVERVIEW-01,
 * design_handoff_aivo_day_one_intelligence — data contract "## Care team":
 * scope {relationship, goals[], evidence[]} read through the EXISTING
 * relationship seams).
 *
 * Rules enforced here, not in the route:
 *   · relationship scope — care roles read ONLY authorized learners, via the
 *     same `assertCanReadLearner` guard every learner-record service uses
 *     (guardianIds for caregivers, IEP-service caseload for therapists);
 *     tenancy is necessary but never sufficient (F-15);
 *   · aggregate-only truth — the projection carries counts, dates and
 *     subject labels derived from the REAL web-local stores
 *     (web_retention_checks, web_adaptive_daily_plans,
 *     web_lesson_shell_sessions). Prompts, choices, step content and
 *     per-response correctness never leave the server on this wire;
 *   · read-only — an adult reading the overview NEVER mutates learner state:
 *     no plan is composed, no retention check is scheduled by this read
 *     (the learner's own surfaces do that). Absent rows stay absent facts.
 */
import { and, desc, eq, gt, gte, isNotNull, isNull, lte } from "drizzle-orm";
import type {
  CareAdaptiveOverviewVM,
  CareRelationship,
} from "@/components/care-adaptive/contract";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { assertCanReadLearner } from "../../core/scope";

const DAY_MS = 86_400_000;
/** Recent-outcome / practice window (days). */
export const CARE_OVERVIEW_WINDOW_DAYS = 14;

export type CareOverviewRead =
  | { ok: true; overview: CareAdaptiveOverviewVM }
  | { ok: false; reason: "not-care-role" | "forbidden" };

const dayKey = (d: Date): string => d.toISOString().slice(0, 10);

/**
 * Build the relationship-scoped overview for one learner. Returns a typed
 * refusal — never a partially-filled VM — when the actor is not a care role
 * or holds no authorized relationship with this learner.
 */
export async function readCareAdaptiveOverview(
  db: Db,
  actor: Actor,
  learnerId: string,
  now: Date,
): Promise<CareOverviewRead> {
  if (actor.role !== "caregiver" && actor.role !== "therapist") {
    return { ok: false, reason: "not-care-role" };
  }
  const relationship: CareRelationship = actor.role;
  if (!(await assertCanReadLearner(db, actor, learnerId))) {
    return { ok: false, reason: "forbidden" };
  }
  const tenantId = actor.tenantId;
  const windowStart = new Date(now.getTime() - CARE_OVERVIEW_WINDOW_DAYS * DAY_MS);

  const [learner] = await db
    .select({ firstName: s.learners.firstName })
    .from(s.learners)
    .where(and(eq(s.learners.tenantId, tenantId), eq(s.learners.id, learnerId)));

  // --- Review schedule (real web_retention_checks rows; read-only) ----------
  const openChecks = await db
    .select({
      scheduledFor: s.webRetentionChecks.scheduledFor,
    })
    .from(s.webRetentionChecks)
    .where(
      and(
        eq(s.webRetentionChecks.tenantId, tenantId),
        eq(s.webRetentionChecks.learnerId, learnerId),
        isNull(s.webRetentionChecks.outcome),
      ),
    );
  const dueNow = openChecks.filter((c) => c.scheduledFor.getTime() <= now.getTime()).length;
  const ahead = openChecks.filter((c) => c.scheduledFor.getTime() > now.getTime());
  // Answered checks carry the next spaced review too — the earliest of either.
  const [nextAnswered] = await db
    .select({ nextReviewAt: s.webRetentionChecks.nextReviewAt })
    .from(s.webRetentionChecks)
    .where(
      and(
        eq(s.webRetentionChecks.tenantId, tenantId),
        eq(s.webRetentionChecks.learnerId, learnerId),
        isNotNull(s.webRetentionChecks.nextReviewAt),
        gt(s.webRetentionChecks.nextReviewAt, now),
      ),
    )
    .orderBy(s.webRetentionChecks.nextReviewAt)
    .limit(1);
  const nextScheduled = ahead
    .map((c) => c.scheduledFor.getTime())
    .sort((a, b) => a - b)[0];
  const candidates = [
    ...(nextScheduled != null ? [nextScheduled] : []),
    ...(nextAnswered?.nextReviewAt ? [nextAnswered.nextReviewAt.getTime()] : []),
  ];
  const nextReviewAt = candidates.length > 0 ? new Date(Math.min(...candidates)).toISOString() : null;

  // --- Recent outcomes (window; counts per learner-safe outcome) ------------
  const responded = await db
    .select({
      outcome: s.webRetentionChecks.outcome,
      respondedAt: s.webRetentionChecks.respondedAt,
    })
    .from(s.webRetentionChecks)
    .where(
      and(
        eq(s.webRetentionChecks.tenantId, tenantId),
        eq(s.webRetentionChecks.learnerId, learnerId),
        isNotNull(s.webRetentionChecks.respondedAt),
        gte(s.webRetentionChecks.respondedAt, windowStart),
        lte(s.webRetentionChecks.respondedAt, now),
      ),
    )
    .orderBy(desc(s.webRetentionChecks.respondedAt));
  const count = (o: string) => responded.filter((r) => r.outcome === o).length;
  const remembered = count("remembered");
  const almost = count("almost");
  const restored = count("restored");

  // --- Today-Plan presence (a fact about composition, never invented) -------
  const [planRow] = await db
    .select({ itemsJson: s.webAdaptiveDailyPlans.itemsJson, planDate: s.webAdaptiveDailyPlans.planDate })
    .from(s.webAdaptiveDailyPlans)
    .where(
      and(
        eq(s.webAdaptiveDailyPlans.tenantId, tenantId),
        eq(s.webAdaptiveDailyPlans.learnerId, learnerId),
        eq(s.webAdaptiveDailyPlans.planDate, dayKey(now)),
      ),
    );
  const planItems = Array.isArray(planRow?.itemsJson) ? (planRow.itemsJson as unknown[]) : null;

  // --- Recent practice (completed lessons in the window, aggregate) ---------
  const completed = await db
    .select({
      subject: s.webLessonShellSessions.subject,
      completedAt: s.webLessonShellSessions.completedAt,
    })
    .from(s.webLessonShellSessions)
    .where(
      and(
        eq(s.webLessonShellSessions.tenantId, tenantId),
        eq(s.webLessonShellSessions.learnerId, learnerId),
        eq(s.webLessonShellSessions.mode, "lesson"),
        eq(s.webLessonShellSessions.status, "completed"),
        gte(s.webLessonShellSessions.completedAt, windowStart),
      ),
    )
    .orderBy(desc(s.webLessonShellSessions.completedAt));
  const subjects = [...new Set(completed.map((c) => c.subject).filter(Boolean))];

  return {
    ok: true,
    overview: {
      learnerFirstName: learner?.firstName ?? null,
      relationship,
      review: {
        dueNow,
        scheduledAhead: ahead.length,
        nextReviewAt,
      },
      outcomes: {
        windowDays: CARE_OVERVIEW_WINDOW_DAYS,
        remembered,
        almost,
        restored,
        total: responded.length,
        lastRespondedAt: responded[0]?.respondedAt?.toISOString() ?? null,
      },
      plan: {
        present: planItems != null,
        itemCount: planItems != null ? planItems.length : null,
        planDate: planRow?.planDate ?? null,
      },
      practice: {
        windowDays: CARE_OVERVIEW_WINDOW_DAYS,
        completedLessons: completed.length,
        subjects,
        lastCompletedAt: completed[0]?.completedAt?.toISOString() ?? null,
      },
      asOf: now.toISOString(),
    },
  };
}
