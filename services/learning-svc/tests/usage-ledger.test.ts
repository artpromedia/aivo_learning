/**
 * Free-plan weekly usage metering — the enforcement layer (DB-backed).
 *
 * Proves against a real Postgres ledger (@aivo/entitlement-runtime):
 *   1. a Free learner's session authorize opens a reservation capped by the
 *      3600-second weekly pool, and the entitlement allows Sage/Nova only;
 *   2. heartbeats move reserved → committed, are idempotent per key, clamp
 *      a single beat to the 5-minute anti-abuse window, and refuse writes
 *      against another learner's session;
 *   3. exhausting the pool denies the NEXT authorize with quota_exhausted,
 *      and a session crossing the cap mid-flight is closed server-side;
 *   4. completion reconciles the tail (capped by the reservation) and
 *      releases the unused hold;
 *   5. a new usage week grants a fresh 60 minutes (weekly reset is the
 *      Monday-keyed week key, no reset job required);
 *   6. the sweeper expires overdue reservations so an abandoned device
 *      cannot hold pool time all week.
 *
 * Skipped when DATABASE_URL is unset.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

async function ctx() {
  const { createDb } = await import("@aivo/db");
  const runtime = await import("@aivo/entitlement-runtime");
  const db = createDb(process.env.DATABASE_URL!);
  return { db, ...runtime };
}

async function teardown(db: any) {
  const { closeDb } = await import("@aivo/db");
  await closeDb(db);
}

/** A Free family: tenant + parent + learner, NO subscription row. */
async function seedFreeLearner(db: any): Promise<{ tenantId: string; learnerId: string }> {
  const { tenants, users, learners } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db
    .insert(tenants)
    .values({ name: `usage-${stamp}`, type: "B2C_FAMILY" } as any)
    .returning();
  const [parent] = await db
    .insert(users)
    .values({
      tenantId: t.id,
      name: "Usage Parent",
      role: "PARENT",
      email: `usage-p-${stamp}@test.local`,
    } as any)
    .returning();
  const [child] = await db
    .insert(users)
    .values({
      tenantId: t.id,
      name: "Usage Learner",
      role: "LEARNER",
      email: `usage-l-${stamp}@test.local`,
    } as any)
    .returning();
  const [l] = await db
    .insert(learners)
    .values({
      tenantId: t.id,
      userId: child.id,
      parentId: parent.id,
      name: "Usage Learner",
    } as any)
    .returning();
  return { tenantId: t.id as string, learnerId: l.id as string };
}

const AT = new Date("2026-07-01T15:00:00.000Z"); // Wednesday; week key 2026-06-29

test("free learner: authorize reserves against the 3600s pool; core tutors only", { skip: SKIP }, async () => {
  const { db, authorizeSession, resolveSessionAccess, readWeeklyUsage } = await ctx();
  try {
    const { tenantId, learnerId } = await seedFreeLearner(db);

    // Nova (math) is a Free core tutor: allowed, usage-limited, reserved.
    const r = await authorizeSession(db, {
      learnerId,
      tenantId,
      tutorKey: "nova",
      subjectId: "math",
      requestedAt: AT,
    });
    assert.equal(r.access.allowed, true);
    assert.equal(r.access.planId, "free");
    assert.equal(r.access.usageLimited, true);
    assert.equal(r.access.weeklyLimitSeconds, 3600);
    assert.ok(r.reservation, "reservation opened");
    assert.equal(r.reservation!.reservedSeconds, 15 * 60);

    const snapshot = await readWeeklyUsage(db, learnerId, r.usageWeek);
    assert.equal(snapshot.reservedSeconds, 15 * 60);
    assert.equal(snapshot.committedSeconds, 0);

    // Spark (science) is NOT in the Free plan.
    const denied = await resolveSessionAccess(db, {
      learnerId,
      tenantId,
      tutorKey: "spark",
      subjectId: "science",
      requestedAt: AT,
    });
    assert.equal(denied.access.allowed, false);
    assert.equal(denied.access.denialReason, "subject_not_selected");
  } finally {
    await teardown(db);
  }
});

test("heartbeats commit time, clamp per beat, dedupe by key, and enforce ownership", { skip: SKIP }, async () => {
  const { db, authorizeSession, recordHeartbeat, readWeeklyUsage } = await ctx();
  try {
    const { tenantId, learnerId } = await seedFreeLearner(db);
    const other = await seedFreeLearner(db);
    const r = await authorizeSession(db, {
      learnerId,
      tenantId,
      tutorKey: "sage",
      subjectId: "reading",
      requestedAt: AT,
    });
    const sessionId = r.reservation!.sessionId;

    // Clamp: a 900s beat commits at most 300s (MAX_HEARTBEAT_SECONDS).
    const beat1 = await recordHeartbeat(db, {
      sessionId,
      activeSecondsDelta: 900,
      idempotencyKey: `beat-${sessionId}-1`,
      expectedLearnerId: learnerId,
    });
    assert.equal(beat1.ok, true);
    assert.equal(beat1.committedDelta, 300);
    assert.equal(beat1.exhausted, false);

    // Idempotent replay of the same key commits nothing new.
    const replay = await recordHeartbeat(db, {
      sessionId,
      activeSecondsDelta: 900,
      idempotencyKey: `beat-${sessionId}-1`,
      expectedLearnerId: learnerId,
    });
    assert.equal(replay.duplicate, true);

    // Ownership: another learner's authorized caller cannot move this ledger.
    const foreign = await recordHeartbeat(db, {
      sessionId,
      activeSecondsDelta: 60,
      expectedLearnerId: other.learnerId,
    });
    assert.equal(foreign.ok, false);

    const snap = await readWeeklyUsage(db, learnerId, r.usageWeek);
    assert.equal(snap.committedSeconds, 300);
  } finally {
    await teardown(db);
  }
});

test("quota exhaustion denies the next session and closes an over-cap session mid-flight", { skip: SKIP }, async () => {
  const { db, authorizeSession, recordHeartbeat } = await ctx();
  try {
    const { tenantId, learnerId } = await seedFreeLearner(db);
    const r = await authorizeSession(db, {
      learnerId,
      tenantId,
      tutorKey: "nova",
      subjectId: "math",
      requestedAt: AT,
      reserveSeconds: 3600,
    });
    assert.equal(r.reservation!.reservedSeconds, 3600);
    const sessionId = r.reservation!.sessionId;

    // Burn the whole pool in 5-minute beats; the final beat reports the
    // exhaustion and closes the session server-side.
    let exhausted = false;
    for (let i = 0; i < 12; i++) {
      const beat = await recordHeartbeat(db, {
        sessionId,
        activeSecondsDelta: 300,
        idempotencyKey: `burn-${sessionId}-${i}`,
        expectedLearnerId: learnerId,
      });
      if (!beat.ok) break; // session already closed at the cap
      if (beat.exhausted) {
        exhausted = true;
        assert.equal(beat.remainingSeconds, 0);
        break;
      }
    }
    assert.equal(exhausted, true, "the cap-crossing beat reports exhaustion");

    // A further beat is refused: the session was closed at the cap.
    const afterClose = await recordHeartbeat(db, {
      sessionId,
      activeSecondsDelta: 300,
      expectedLearnerId: learnerId,
    });
    assert.equal(afterClose.ok, false);

    // The NEXT authorize is denied with quota_exhausted + reset date.
    const next = await authorizeSession(db, {
      learnerId,
      tenantId,
      tutorKey: "sage",
      subjectId: "reading",
      requestedAt: AT,
    });
    assert.equal(next.access.allowed, false);
    assert.equal(next.access.denialReason, "quota_exhausted");
    assert.ok(next.access.resetsAt, "reset date surfaces to the learner UI");
  } finally {
    await teardown(db);
  }
});

test("completion reconciles the tail capped by the reservation and releases the hold", { skip: SKIP }, async () => {
  const { db, authorizeSession, completeUsage, readWeeklyUsage } = await ctx();
  try {
    const { tenantId, learnerId } = await seedFreeLearner(db);
    const r = await authorizeSession(db, {
      learnerId,
      tenantId,
      tutorKey: "nova",
      subjectId: "math",
      requestedAt: AT,
    });
    const sessionId = r.reservation!.sessionId;

    // Client claims 2 hours; the commit is capped by the 900s reservation.
    const done = await completeUsage(db, {
      sessionId,
      finalActiveSeconds: 7200,
      expectedLearnerId: learnerId,
    });
    assert.equal(done.ok, true);

    const snap = await readWeeklyUsage(db, learnerId, r.usageWeek);
    assert.equal(snap.committedSeconds, 900, "tail capped by reservation");
    assert.equal(snap.reservedSeconds, 0, "hold released");
  } finally {
    await teardown(db);
  }
});

test("concurrent completions of ONE session commit its tail once (double submit / retry storm never double-charges the Free pool)", { skip: SKIP }, async () => {
  // P04: a lesson completion retried while the first delivery is still in
  // flight (a double tap, a background outbox flush racing the live
  // request, a lost response retried) reaches completeUsage concurrently.
  // Each run read the session WITHOUT a row lock, saw it still active and
  // committed the same tail — 6 deliveries charged the weekly pool 6x.
  const { db, authorizeSession, completeUsage, readWeeklyUsage } = await ctx();
  try {
    const { tenantId, learnerId } = await seedFreeLearner(db);
    const r = await authorizeSession(db, {
      learnerId,
      tenantId,
      tutorKey: "nova",
      subjectId: "math",
      requestedAt: AT,
    });
    const sessionId = r.reservation!.sessionId;

    const results = await Promise.all(
      Array.from({ length: 6 }, () =>
        completeUsage(db, { sessionId, finalActiveSeconds: 600, expectedLearnerId: learnerId }),
      ),
    );
    for (const done of results) assert.equal(done.ok, true);

    const snap = await readWeeklyUsage(db, learnerId, r.usageWeek);
    assert.equal(snap.committedSeconds, 600, "the 600 s tail is charged exactly once");
    assert.equal(snap.reservedSeconds, 0, "the hold is released exactly once, never below zero");
    const { learningUsageEvents } = await import("@aivo/db");
    const { and, eq } = await import("drizzle-orm");
    const commits = await db
      .select()
      .from(learningUsageEvents)
      .where(and(eq(learningUsageEvents.sessionId, sessionId), eq(learningUsageEvents.kind, "commit")));
    assert.equal(commits.length, 1, "one commit event per usage session");
  } finally {
    await teardown(db);
  }
});

test("a new usage week grants a fresh 60 minutes (Monday-keyed reset)", { skip: SKIP }, async () => {
  const { db, authorizeSession } = await ctx();
  try {
    const { tenantId, learnerId } = await seedFreeLearner(db);
    const { learnerWeeklyUsage } = await import("@aivo/db");
    const { usageWeekKey } = await import("@aivo/billing-entitlements");

    // Exhaust week N directly in the ledger.
    const weekN = usageWeekKey(AT);
    await db.insert(learnerWeeklyUsage).values({
      learnerId,
      tenantId,
      usageWeek: weekN,
      poolingKey: "__pooled__",
      planId: "free",
      committedSeconds: 3600,
      reservedSeconds: 0,
    });
    const deniedNow = await authorizeSession(db, {
      learnerId,
      tenantId,
      tutorKey: "nova",
      subjectId: "math",
      requestedAt: AT,
    });
    assert.equal(deniedNow.access.allowed, false);
    assert.equal(deniedNow.access.denialReason, "quota_exhausted");

    // Next Monday: same learner, fresh pool.
    const nextWeek = new Date("2026-07-06T09:00:00.000Z");
    const fresh = await authorizeSession(db, {
      learnerId,
      tenantId,
      tutorKey: "nova",
      subjectId: "math",
      requestedAt: nextWeek,
    });
    assert.equal(fresh.access.allowed, true);
    assert.equal(fresh.access.remainingSeconds, 3600);
    assert.notEqual(fresh.usageWeek, weekN);
  } finally {
    await teardown(db);
  }
});

test("the sweeper releases overdue reservations from abandoned sessions", { skip: SKIP }, async () => {
  const { db, authorizeSession, sweepExpiredUsage, readWeeklyUsage, RESERVATION_TTL_MS } =
    await ctx();
  try {
    const { tenantId, learnerId } = await seedFreeLearner(db);
    const r = await authorizeSession(db, {
      learnerId,
      tenantId,
      tutorKey: "sage",
      subjectId: "writing",
      requestedAt: AT,
    });
    assert.equal((await readWeeklyUsage(db, learnerId, r.usageWeek)).reservedSeconds, 900);

    // Sweep "after" the TTL: the reservation expires, the hold is released,
    // and the abandoned session is closed.
    const later = new Date(Date.now() + RESERVATION_TTL_MS + 60_000);
    const swept = await sweepExpiredUsage(db, later);
    assert.ok(swept.expiredReservations >= 1);

    const snap = await readWeeklyUsage(db, learnerId, r.usageWeek);
    assert.equal(snap.reservedSeconds, 0, "abandoned hold no longer counts against the pool");
  } finally {
    await teardown(db);
  }
});
