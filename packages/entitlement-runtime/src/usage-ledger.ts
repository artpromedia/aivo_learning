/**
 * Server-authoritative weekly usage ledger.
 *
 * Reservations and heartbeats are the only things that move the ledger — a
 * client-provided duration never does. Concurrency is handled with a
 * SELECT ... FOR UPDATE on the (learner, week, pool) row so simultaneous
 * devices cannot collectively exceed the weekly pool.
 *
 * Shared by learning-svc (lesson sessions), tutor-svc (tutor chat/agent/
 * homework sessions), and billing-svc (dashboard reads).
 */

import { and, eq, lt, sql } from "drizzle-orm";
import {
  learnerWeeklyUsage,
  learningUsageSessions,
  learningUsageEvents,
  usageReservations,
} from "@aivo/db";
import {
  quotaWarningLevel,
  remainingSeconds,
  weeklyAllowanceSeconds,
  type PlanId,
  type QuotaWarningLevel,
  type SubjectId,
  type TutorKey,
} from "@aivo/billing-entitlements";

export const POOL_KEY = "__pooled__";
export const RESERVATION_TTL_MS = 2 * 60 * 60 * 1000;
/** Default upfront reservation (one session chunk). */
export const DEFAULT_RESERVE_SECONDS = 15 * 60;
/** Max active seconds a single heartbeat may report (anti-abuse clamp). */
export const MAX_HEARTBEAT_SECONDS = 5 * 60;
/** A usage session with no heartbeat for this long is abandoned. */
export const SESSION_ABANDON_MS = RESERVATION_TTL_MS;

export interface WeeklyUsageSnapshot {
  committedSeconds: number;
  reservedSeconds: number;
}

export async function readWeeklyUsage(
  db: any,
  learnerId: string,
  week: string,
  poolingKey: string = POOL_KEY,
): Promise<WeeklyUsageSnapshot> {
  const [row] = await db
    .select()
    .from(learnerWeeklyUsage)
    .where(
      and(
        eq(learnerWeeklyUsage.learnerId, learnerId),
        eq(learnerWeeklyUsage.usageWeek, week),
        eq(learnerWeeklyUsage.poolingKey, poolingKey),
      ),
    )
    .limit(1);
  return {
    committedSeconds: row?.committedSeconds ?? 0,
    reservedSeconds: row?.reservedSeconds ?? 0,
  };
}

export interface ReserveArgs {
  learnerId: string;
  tenantId: string | null;
  planId: PlanId;
  planVersion: string;
  subjectId: SubjectId;
  tutorKey: TutorKey;
  week: string;
  requestedSeconds: number;
  sourcePlatform: string | null;
  /** Lesson/tutor session this usage session meters, when known. */
  lessonSessionId?: string | null;
}

export async function reserve(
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
        lessonSessionId: args.lessonSessionId ?? null,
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
  /**
   * The learner the caller was authorized for. When set, a session owned
   * by a different learner is rejected — a caller must not be able to
   * drain or unfreeze another learner's quota by guessing session UUIDs.
   */
  expectedLearnerId?: string | null;
}

export interface HeartbeatResult {
  ok: boolean;
  duplicate?: boolean;
  committedDelta?: number;
  /** Remaining pool seconds after this beat (`null` = unlimited plan). */
  remainingSeconds?: number | null;
  warningLevel?: QuotaWarningLevel;
  /** True when the weekly pool is spent; the session has been closed. */
  exhausted?: boolean;
}

/**
 * Record active time; moves seconds from reserved → committed. When the
 * weekly pool is exhausted mid-session the session is closed server-side
 * so a client cannot ride a single session past the limit — overrun is
 * bounded by one heartbeat interval.
 */
export async function recordHeartbeat(db: any, args: HeartbeatArgs): Promise<HeartbeatResult> {
  const run = async (tx: any): Promise<HeartbeatResult> => {
    const [s] = await tx
      .select()
      .from(learningUsageSessions)
      .where(eq(learningUsageSessions.id, args.sessionId))
      .limit(1);
    if (!s || s.status !== "active") return { ok: false };
    if (args.expectedLearnerId && s.learnerId !== args.expectedLearnerId) return { ok: false };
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
    const [pool] = await tx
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
      )
      .returning({
        committedSeconds: learnerWeeklyUsage.committedSeconds,
        reservedSeconds: learnerWeeklyUsage.reservedSeconds,
      });

    const limit = s.planId ? weeklyAllowanceSeconds(s.planId as PlanId) : null;
    const remaining =
      pool == null
        ? null
        : remainingSeconds(limit, {
            committedSeconds: pool.committedSeconds,
            // Reservations held by THIS session shouldn't hide its own
            // remaining time, but for the warning signal the pooled view
            // is what matters — keep it simple and conservative.
            reservedSeconds: 0,
          });

    let exhausted = false;
    if (limit != null && remaining != null && remaining <= 0) {
      exhausted = true;
      await closeSession(tx, s, "completed");
    }
    return {
      ok: true,
      committedDelta: delta,
      remainingSeconds: remaining,
      warningLevel: quotaWarningLevel(remaining),
      exhausted,
    };
  };
  return typeof db.transaction === "function" ? db.transaction(run) : run(db);
}

/** Release a session's still-held reservation and mark it `status`. */
async function closeSession(tx: any, s: any, status: "completed" | "abandoned"): Promise<void> {
  const ress = await tx
    .select()
    .from(usageReservations)
    .where(
      and(eq(usageReservations.sessionId, s.id), eq(usageReservations.status, "active")),
    );
  let held = 0;
  for (const r of ress) held += r.reservedSeconds ?? 0;
  const consumed = s.activeSeconds ?? 0;
  const toRelease = Math.max(0, held - consumed);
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
    .where(eq(usageReservations.sessionId, s.id));
  await tx
    .update(learningUsageSessions)
    .set({ status, completedAt: new Date(), updatedAt: new Date() })
    .where(eq(learningUsageSessions.id, s.id));
}

export interface CompleteArgs {
  sessionId: string;
  /** Optional final active-seconds total to reconcile against heartbeats. */
  finalActiveSeconds?: number;
  /** See HeartbeatArgs.expectedLearnerId. */
  expectedLearnerId?: string | null;
}

/** Finish a session: commit any tail, release the unused reservation. */
export async function completeUsage(
  db: any,
  args: CompleteArgs,
): Promise<{ ok: boolean; activeSeconds?: number }> {
  const run = async (tx: any) => {
    // FOR UPDATE: completion is retried by design (a double tap, a durable
    // client outbox flush racing the live request, a lost response). Without
    // the row lock every concurrent run read the session as still `active`
    // and committed the SAME tail — N deliveries charged the Free weekly pool
    // N times (P04, lesson-shell-p04-durable-completion / usage-ledger tests).
    // Locked, the later runs wait, re-read the committed `completed` row and
    // return without charging or releasing anything a second time.
    const [s] = await tx
      .select()
      .from(learningUsageSessions)
      .where(eq(learningUsageSessions.id, args.sessionId))
      .limit(1)
      .for("update");
    if (!s) return { ok: false };
    if (args.expectedLearnerId && s.learnerId !== args.expectedLearnerId) return { ok: false };
    if (s.status !== "active") return { ok: true, activeSeconds: s.activeSeconds ?? 0 };

    // Reconcile a final total if the client reported more than heartbeats,
    // capped by what this session actually reserved — a client cannot
    // inflate committed time past its own reservation.
    const ress = await tx
      .select()
      .from(usageReservations)
      .where(
        and(eq(usageReservations.sessionId, args.sessionId), eq(usageReservations.status, "active")),
      );
    let held = 0;
    for (const r of ress) held += r.reservedSeconds ?? 0;

    const current = s.activeSeconds ?? 0;
    if (typeof args.finalActiveSeconds === "number" && args.finalActiveSeconds > current) {
      const headroom = Math.max(0, held - current);
      const tail = Math.min(args.finalActiveSeconds - current, headroom);
      if (tail > 0) {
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
        await tx.insert(learningUsageEvents).values({
          sessionId: args.sessionId,
          learnerId: s.learnerId,
          usageWeek: s.usageWeek,
          kind: "commit",
          activeSecondsDelta: tail,
        });
        s.activeSeconds = current + tail;
      }
    }

    await closeSession(tx, s, "completed");
    return { ok: true, activeSeconds: s.activeSeconds ?? 0 };
  };
  return typeof db.transaction === "function" ? db.transaction(run) : run(db);
}

/** The active usage session metering a given lesson/tutor session, if any. */
export async function findActiveUsageSessionForLesson(
  db: any,
  lessonSessionId: string,
): Promise<{ id: string; learnerId: string; startedAt: Date; lastHeartbeatAt: Date | null } | null> {
  const [row] = await db
    .select({
      id: learningUsageSessions.id,
      learnerId: learningUsageSessions.learnerId,
      startedAt: learningUsageSessions.startedAt,
      lastHeartbeatAt: learningUsageSessions.lastHeartbeatAt,
    })
    .from(learningUsageSessions)
    .where(
      and(
        eq(learningUsageSessions.lessonSessionId, lessonSessionId),
        eq(learningUsageSessions.status, "active"),
      ),
    )
    .limit(1);
  return row ?? null;
}

/**
 * Server-side heartbeat derived from activity telemetry (stage beat
 * captures, tutor message turns): commits the elapsed time since the last
 * beat, clamped to the anti-abuse window, without trusting any
 * client-supplied duration.
 */
export async function heartbeatUsageForLessonSession(
  db: any,
  args: { lessonSessionId: string; expectedLearnerId?: string | null; at?: Date },
): Promise<HeartbeatResult | null> {
  const usageSession = await findActiveUsageSessionForLesson(db, args.lessonSessionId);
  if (!usageSession) return null;
  if (args.expectedLearnerId && usageSession.learnerId !== args.expectedLearnerId) return null;
  const at = args.at ?? new Date();
  const since = usageSession.lastHeartbeatAt ?? usageSession.startedAt;
  const elapsed = Math.round((at.getTime() - new Date(since).getTime()) / 1000);
  if (elapsed <= 0) return null;
  return recordHeartbeat(db, {
    sessionId: usageSession.id,
    activeSecondsDelta: Math.min(elapsed, MAX_HEARTBEAT_SECONDS),
    expectedLearnerId: args.expectedLearnerId ?? null,
  });
}

/** Complete the usage session metering a lesson/tutor session, if any. */
export async function completeUsageForLessonSession(
  db: any,
  args: {
    lessonSessionId: string;
    finalActiveSeconds?: number;
    expectedLearnerId?: string | null;
  },
): Promise<{ ok: boolean; activeSeconds?: number } | null> {
  const usageSession = await findActiveUsageSessionForLesson(db, args.lessonSessionId);
  if (!usageSession) return null;
  return completeUsage(db, {
    sessionId: usageSession.id,
    finalActiveSeconds: args.finalActiveSeconds,
    expectedLearnerId: args.expectedLearnerId ?? null,
  });
}

export interface SweepResult {
  expiredReservations: number;
  abandonedSessions: number;
}

/**
 * Expire overdue reservations and abandon stale sessions so an abandoned
 * device cannot hold reserved minutes against the weekly pool forever.
 * Run periodically (learning-svc registers a 60s interval).
 */
export async function sweepExpiredUsage(db: any, now: Date = new Date()): Promise<SweepResult> {
  const run = async (tx: any): Promise<SweepResult> => {
    // 1. Reservations past their TTL whose session never finished.
    const overdue = await tx
      .select()
      .from(usageReservations)
      .where(and(eq(usageReservations.status, "active"), lt(usageReservations.expiresAt, now)));

    let expiredReservations = 0;
    for (const r of overdue) {
      const [s] = r.sessionId
        ? await tx
            .select()
            .from(learningUsageSessions)
            .where(eq(learningUsageSessions.id, r.sessionId))
            .limit(1)
        : [null];
      const consumed = s?.activeSeconds ?? 0;
      const toRelease = Math.max(0, (r.reservedSeconds ?? 0) - consumed);
      if (toRelease > 0) {
        await tx
          .update(learnerWeeklyUsage)
          .set({
            reservedSeconds: sql`greatest(0, ${learnerWeeklyUsage.reservedSeconds} - ${toRelease})`,
            updatedAt: now,
          })
          .where(
            and(
              eq(learnerWeeklyUsage.learnerId, r.learnerId),
              eq(learnerWeeklyUsage.usageWeek, r.usageWeek),
              eq(learnerWeeklyUsage.poolingKey, r.poolingKey ?? POOL_KEY),
            ),
          );
      }
      await tx
        .update(usageReservations)
        .set({ status: "expired", updatedAt: now })
        .where(eq(usageReservations.id, r.id));
      if (s && s.status === "active") {
        await tx
          .update(learningUsageSessions)
          .set({ status: "abandoned", completedAt: now, updatedAt: now })
          .where(eq(learningUsageSessions.id, s.id));
        await tx.insert(learningUsageEvents).values({
          sessionId: s.id,
          learnerId: r.learnerId,
          usageWeek: r.usageWeek,
          kind: "expire",
          activeSecondsDelta: 0,
        });
      }
      expiredReservations += 1;
    }

    // 2. Active sessions with no heartbeat inside the abandon window and
    //    no live reservation left (e.g. unlimited-plan sessions, or ones
    //    whose reservation was already swept).
    const staleBefore = new Date(now.getTime() - SESSION_ABANDON_MS);
    const stale = await tx
      .select()
      .from(learningUsageSessions)
      .where(
        and(
          eq(learningUsageSessions.status, "active"),
          lt(learningUsageSessions.startedAt, staleBefore),
        ),
      );
    let abandonedSessions = 0;
    for (const s of stale) {
      const last = s.lastHeartbeatAt ?? s.startedAt;
      if (last && last.getTime?.() > staleBefore.getTime()) continue;
      await closeSession(tx, s, "abandoned");
      abandonedSessions += 1;
    }
    return { expiredReservations, abandonedSessions };
  };
  return typeof db.transaction === "function" ? db.transaction(run) : run(db);
}
