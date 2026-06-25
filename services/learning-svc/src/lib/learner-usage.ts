/**
 * Per-learner usage metering + session authorization for learning-svc.
 *
 * Server-authoritative: reservations and heartbeats are the only things
 * that move the ledger — a client-provided duration never does. The
 * authorization decision routes through the shared
 * `resolveLearnerTutorAccess` so learning-svc, tutor-svc, and billing-svc
 * agree, and the Free weekly pooled quota is enforced here at session
 * start (the tenant-level SKU gate could not express Free or per-learner
 * plans).
 */

import { and, desc, eq, sql } from "drizzle-orm";
import {
  learnerPlanAssignments,
  learnerSubjectSelections,
  subscriptions,
  learnerWeeklyUsage,
  learningUsageSessions,
  learningUsageEvents,
  usageReservations,
} from "@aivo/db";
import {
  resolveLearnerTutorAccess,
  normalizeStoredPlan,
  usageWeekKey,
  weeklyAllowanceSeconds,
  remainingSeconds,
  isSubjectId,
  PLAN_CATALOG,
  type LearnerTutorAccess,
  type PlanId,
  type SubjectId,
  type SubscriptionStatus,
  type TutorKey,
} from "@aivo/billing-entitlements";

const ACTIVE_ASSIGNMENT_STATUSES = ["active", "trialing", "grace", "past_due"];
const POOL_KEY = "__pooled__";
const RESERVATION_TTL_MS = 2 * 60 * 60 * 1000;
/** Default upfront reservation (one session chunk). */
export const DEFAULT_RESERVE_SECONDS = 15 * 60;
/** Max active seconds a single heartbeat may report (anti-abuse clamp). */
const MAX_HEARTBEAT_SECONDS = 5 * 60;

interface EffectivePlan {
  planId: PlanId;
  planVersion: string;
  storedPlan: string | null;
  status: string;
  sponsorshipType: "free" | "consumer" | "enterprise";
  selectedSubjects: SubjectId[];
  source: "assignment" | "tenant" | "none";
}

const VALID_STATUSES = new Set([
  "trialing",
  "active",
  "past_due",
  "unpaid",
  "canceled",
  "incomplete",
  "incomplete_expired",
  "inactive",
]);

function toSubscriptionStatus(raw: string): SubscriptionStatus | "missing" {
  const s = (raw ?? "").toLowerCase();
  if (s === "cancelled") return "canceled";
  return (VALID_STATUSES.has(s) ? s : "inactive") as SubscriptionStatus;
}

async function loadActiveSelections(db: any, learnerId: string): Promise<SubjectId[]> {
  const rows = await db
    .select({ subjectId: learnerSubjectSelections.subjectId })
    .from(learnerSubjectSelections)
    .where(
      and(
        eq(learnerSubjectSelections.learnerId, learnerId),
        eq(learnerSubjectSelections.status, "active"),
      ),
    );
  const out: SubjectId[] = [];
  for (const r of rows) if (isSubjectId(r.subjectId)) out.push(r.subjectId);
  return out;
}

/**
 * The learner's effective plan: per-learner assignment, else the tenant
 * subscription (grandfathered all-access), else Free.
 */
export async function loadLearnerPlan(
  db: any,
  learnerId: string,
  tenantId: string | null,
): Promise<EffectivePlan> {
  const selectedSubjects = await loadActiveSelections(db, learnerId);

  const [assignment] = await db
    .select()
    .from(learnerPlanAssignments)
    .where(eq(learnerPlanAssignments.learnerId, learnerId))
    .orderBy(desc(learnerPlanAssignments.createdAt))
    .limit(1);
  if (assignment && ACTIVE_ASSIGNMENT_STATUSES.includes(assignment.status)) {
    return {
      planId: assignment.planId as PlanId,
      planVersion: assignment.planVersion,
      storedPlan: assignment.planId,
      status: assignment.status,
      sponsorshipType: (assignment.sponsorshipType ?? "consumer") as EffectivePlan["sponsorshipType"],
      selectedSubjects,
      source: "assignment",
    };
  }

  if (tenantId) {
    const [sub] = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.tenantId, tenantId))
      .orderBy(desc(subscriptions.updatedAt))
      .limit(1);
    if (sub) {
      const norm = normalizeStoredPlan(sub.plan);
      return {
        planId: norm.planId,
        planVersion: PLAN_CATALOG[norm.planId].version,
        storedPlan: sub.plan ?? null,
        status: (sub.stripeStatus ?? sub.status ?? "inactive").toString().toLowerCase(),
        sponsorshipType: norm.sponsorshipType,
        selectedSubjects,
        source: "tenant",
      };
    }
  }

  return {
    planId: "free",
    planVersion: PLAN_CATALOG.free.version,
    storedPlan: null,
    status: "active",
    sponsorshipType: "free",
    selectedSubjects,
    source: "none",
  };
}

export interface AuthorizeArgs {
  learnerId: string;
  tenantId: string | null;
  tutorKey: TutorKey;
  subjectId: SubjectId;
  requestedAt: Date;
  timeZone?: string;
  sourcePlatform?: string;
  /** Seconds to reserve up front (capped by what remains). */
  reserveSeconds?: number;
}

export interface AuthorizeResult {
  access: LearnerTutorAccess;
  usageWeek: string;
  /** Present only when a reservation was opened (usage-limited + allowed). */
  reservation: { sessionId: string; reservedSeconds: number } | null;
}

/**
 * Resolve the entitlement + quota decision for a session WITHOUT reserving
 * time. Used by the session-start gate (a pure check); the reserve/heartbeat
 * lifecycle is driven by the dedicated usage endpoints.
 */
export async function resolveSessionAccess(
  db: any,
  args: Omit<AuthorizeArgs, "reserveSeconds">,
): Promise<{ access: LearnerTutorAccess; usageWeek: string; planId: PlanId }> {
  const plan = await loadLearnerPlan(db, args.learnerId, args.tenantId);
  const week = usageWeekKey(args.requestedAt, args.timeZone);
  const enterpriseContract =
    plan.sponsorshipType === "enterprise"
      ? {
          contractId: "tenant",
          status: "active" as const,
          allowedSubjects: null,
          allowedTutors: null,
        }
      : null;
  const snapshot = await readWeeklyUsage(db, args.learnerId, week);
  const access = resolveLearnerTutorAccess({
    learnerId: args.learnerId,
    tutorKey: args.tutorKey,
    subjectId: args.subjectId,
    requestedAt: args.requestedAt,
    storedPlan: plan.source === "none" ? null : plan.storedPlan,
    subscriptionStatus: toSubscriptionStatus(plan.status),
    selectedSubjects: plan.selectedSubjects,
    usage: snapshot,
    timeZone: args.timeZone,
    enterpriseContract,
  });
  return { access, usageWeek: week, planId: plan.planId };
}

/**
 * Authorize a learning session: resolve entitlement + quota, and (for
 * usage-limited Free learners) atomically reserve time so concurrent
 * devices cannot exceed the weekly pool.
 */
export async function authorizeSession(db: any, args: AuthorizeArgs): Promise<AuthorizeResult> {
  const plan = await loadLearnerPlan(db, args.learnerId, args.tenantId);
  const week = usageWeekKey(args.requestedAt, args.timeZone);

  const enterpriseContract =
    plan.sponsorshipType === "enterprise"
      ? {
          contractId: "tenant",
          status: "active" as const,
          allowedSubjects: null,
          allowedTutors: null,
        }
      : null;

  // Read current pooled usage for the decision.
  const snapshot = await readWeeklyUsage(db, args.learnerId, week);

  const access = resolveLearnerTutorAccess({
    learnerId: args.learnerId,
    tutorKey: args.tutorKey,
    subjectId: args.subjectId,
    requestedAt: args.requestedAt,
    storedPlan: plan.source === "none" ? null : plan.storedPlan,
    subscriptionStatus: toSubscriptionStatus(plan.status),
    selectedSubjects: plan.selectedSubjects,
    usage: snapshot,
    timeZone: args.timeZone,
    enterpriseContract,
  });

  if (!access.allowed || !access.usageLimited) {
    return { access, usageWeek: week, reservation: null };
  }

  // Usage-limited + allowed → open a reservation transactionally.
  const reserveSeconds = Math.max(60, args.reserveSeconds ?? DEFAULT_RESERVE_SECONDS);
  const reservation = await reserve(db, {
    learnerId: args.learnerId,
    tenantId: args.tenantId,
    planId: plan.planId,
    planVersion: plan.planVersion,
    subjectId: args.subjectId,
    tutorKey: args.tutorKey,
    week,
    requestedSeconds: reserveSeconds,
    sourcePlatform: args.sourcePlatform ?? null,
  });
  return { access, usageWeek: week, reservation };
}

async function readWeeklyUsage(
  db: any,
  learnerId: string,
  week: string,
): Promise<{ committedSeconds: number; reservedSeconds: number }> {
  const [row] = await db
    .select()
    .from(learnerWeeklyUsage)
    .where(
      and(
        eq(learnerWeeklyUsage.learnerId, learnerId),
        eq(learnerWeeklyUsage.usageWeek, week),
        eq(learnerWeeklyUsage.poolingKey, POOL_KEY),
      ),
    )
    .limit(1);
  return {
    committedSeconds: row?.committedSeconds ?? 0,
    reservedSeconds: row?.reservedSeconds ?? 0,
  };
}

interface ReserveArgs {
  learnerId: string;
  tenantId: string | null;
  planId: PlanId;
  planVersion: string;
  subjectId: SubjectId;
  tutorKey: TutorKey;
  week: string;
  requestedSeconds: number;
  sourcePlatform: string | null;
}

async function reserve(
  db: any,
  args: ReserveArgs,
): Promise<{ sessionId: string; reservedSeconds: number }> {
  const run = async (tx: any) => {
    await tx
      .insert(learnerWeeklyUsage)
      .values({
        learnerId: args.learnerId,
        tenantId: args.tenantId,
        usageWeek: args.week,
        poolingKey: POOL_KEY,
        planId: args.planId,
      })
      .onConflictDoNothing();
    const [row] = await tx
      .select()
      .from(learnerWeeklyUsage)
      .where(
        and(
          eq(learnerWeeklyUsage.learnerId, args.learnerId),
          eq(learnerWeeklyUsage.usageWeek, args.week),
          eq(learnerWeeklyUsage.poolingKey, POOL_KEY),
        ),
      )
      .for("update")
      .limit(1);

    const limit = weeklyAllowanceSeconds(args.planId);
    const remaining =
      remainingSeconds(limit, {
        committedSeconds: row?.committedSeconds ?? 0,
        reservedSeconds: row?.reservedSeconds ?? 0,
      }) ?? args.requestedSeconds;
    const toReserve = Math.max(0, Math.min(args.requestedSeconds, remaining));

    const [session] = await tx
      .insert(learningUsageSessions)
      .values({
        learnerId: args.learnerId,
        tenantId: args.tenantId,
        subjectId: args.subjectId,
        tutorKey: args.tutorKey,
        usageWeek: args.week,
        planId: args.planId,
        planVersion: args.planVersion,
        sourcePlatform: args.sourcePlatform,
        activeSeconds: 0,
        status: "active",
      })
      .returning({ id: learningUsageSessions.id });

    if (toReserve > 0) {
      await tx.insert(usageReservations).values({
        learnerId: args.learnerId,
        sessionId: session.id,
        usageWeek: args.week,
        poolingKey: POOL_KEY,
        reservedSeconds: toReserve,
        status: "active",
        expiresAt: new Date(Date.now() + RESERVATION_TTL_MS),
      });
      await tx
        .update(learnerWeeklyUsage)
        .set({
          reservedSeconds: sql`${learnerWeeklyUsage.reservedSeconds} + ${toReserve}`,
          updatedAt: new Date(),
        })
        .where(eq(learnerWeeklyUsage.id, row.id));
      await tx.insert(learningUsageEvents).values({
        sessionId: session.id,
        learnerId: args.learnerId,
        usageWeek: args.week,
        kind: "reserve",
        activeSecondsDelta: 0,
        sourcePlatform: args.sourcePlatform,
      });
    }
    return { sessionId: session.id, reservedSeconds: toReserve };
  };
  return typeof db.transaction === "function" ? db.transaction(run) : run(db);
}

export interface HeartbeatArgs {
  sessionId: string;
  activeSecondsDelta: number;
  idempotencyKey?: string | null;
  sourcePlatform?: string | null;
}

/** Record active-time; moves seconds from reserved → committed. */
export async function recordHeartbeat(
  db: any,
  args: HeartbeatArgs,
): Promise<{ ok: boolean; duplicate?: boolean; committedDelta?: number }> {
  const run = async (tx: any) => {
    const [s] = await tx
      .select()
      .from(learningUsageSessions)
      .where(eq(learningUsageSessions.id, args.sessionId))
      .limit(1);
    if (!s || s.status !== "active") return { ok: false };
    if (args.idempotencyKey) {
      const dup = await tx
        .select({ id: learningUsageEvents.id })
        .from(learningUsageEvents)
        .where(eq(learningUsageEvents.idempotencyKey, args.idempotencyKey))
        .limit(1);
      if (dup[0]) return { ok: true, duplicate: true };
    }
    const delta = Math.max(0, Math.min(Math.round(args.activeSecondsDelta), MAX_HEARTBEAT_SECONDS));
    await tx
      .insert(learningUsageEvents)
      .values({
        sessionId: args.sessionId,
        learnerId: s.learnerId,
        usageWeek: s.usageWeek,
        kind: "heartbeat",
        activeSecondsDelta: delta,
        idempotencyKey: args.idempotencyKey ?? null,
        sourcePlatform: args.sourcePlatform ?? null,
      })
      .onConflictDoNothing();
    await tx
      .update(learningUsageSessions)
      .set({
        activeSeconds: sql`${learningUsageSessions.activeSeconds} + ${delta}`,
        lastHeartbeatAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(learningUsageSessions.id, args.sessionId));
    await tx
      .update(learnerWeeklyUsage)
      .set({
        committedSeconds: sql`${learnerWeeklyUsage.committedSeconds} + ${delta}`,
        reservedSeconds: sql`greatest(0, ${learnerWeeklyUsage.reservedSeconds} - ${delta})`,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(learnerWeeklyUsage.learnerId, s.learnerId),
          eq(learnerWeeklyUsage.usageWeek, s.usageWeek),
          eq(learnerWeeklyUsage.poolingKey, POOL_KEY),
        ),
      );
    return { ok: true, committedDelta: delta };
  };
  return typeof db.transaction === "function" ? db.transaction(run) : run(db);
}

export interface CompleteArgs {
  sessionId: string;
  /** Optional final active-seconds total to reconcile against heartbeats. */
  finalActiveSeconds?: number;
}

/** Finish a session: commit any tail, release the unused reservation. */
export async function completeUsage(
  db: any,
  args: CompleteArgs,
): Promise<{ ok: boolean; activeSeconds?: number }> {
  const run = async (tx: any) => {
    const [s] = await tx
      .select()
      .from(learningUsageSessions)
      .where(eq(learningUsageSessions.id, args.sessionId))
      .limit(1);
    if (!s) return { ok: false };

    // Reconcile a final total if the client reported more than heartbeats.
    const current = s.activeSeconds ?? 0;
    if (typeof args.finalActiveSeconds === "number" && args.finalActiveSeconds > current) {
      const tail = Math.min(args.finalActiveSeconds - current, MAX_HEARTBEAT_SECONDS * 4);
      await tx
        .update(learnerWeeklyUsage)
        .set({
          committedSeconds: sql`${learnerWeeklyUsage.committedSeconds} + ${tail}`,
          reservedSeconds: sql`greatest(0, ${learnerWeeklyUsage.reservedSeconds} - ${tail})`,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(learnerWeeklyUsage.learnerId, s.learnerId),
            eq(learnerWeeklyUsage.usageWeek, s.usageWeek),
            eq(learnerWeeklyUsage.poolingKey, POOL_KEY),
          ),
        );
      await tx
        .update(learningUsageSessions)
        .set({ activeSeconds: sql`${learningUsageSessions.activeSeconds} + ${tail}` })
        .where(eq(learningUsageSessions.id, args.sessionId));
    }

    // Release any still-held reservation for this session.
    const ress = await tx
      .select()
      .from(usageReservations)
      .where(
        and(
          eq(usageReservations.sessionId, args.sessionId),
          eq(usageReservations.status, "active"),
        ),
      );
    let release = 0;
    for (const r of ress) release += r.reservedSeconds ?? 0;
    const consumed = (s.activeSeconds ?? 0);
    const toRelease = Math.max(0, release - consumed);
    if (toRelease > 0) {
      await tx
        .update(learnerWeeklyUsage)
        .set({
          reservedSeconds: sql`greatest(0, ${learnerWeeklyUsage.reservedSeconds} - ${toRelease})`,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(learnerWeeklyUsage.learnerId, s.learnerId),
            eq(learnerWeeklyUsage.usageWeek, s.usageWeek),
            eq(learnerWeeklyUsage.poolingKey, POOL_KEY),
          ),
        );
    }
    await tx
      .update(usageReservations)
      .set({ status: "released", updatedAt: new Date() })
      .where(eq(usageReservations.sessionId, args.sessionId));
    await tx
      .update(learningUsageSessions)
      .set({ status: "completed", completedAt: new Date(), updatedAt: new Date() })
      .where(eq(learningUsageSessions.id, args.sessionId));
    return { ok: true, activeSeconds: s.activeSeconds ?? 0 };
  };
  return typeof db.transaction === "function" ? db.transaction(run) : run(db);
}
