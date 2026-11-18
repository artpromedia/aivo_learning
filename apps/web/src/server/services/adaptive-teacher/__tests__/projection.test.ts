/**
 * Day-One teacher projection acceptance (TEACHER-CLASS-01 / TEACHER-QUEUE-02 /
 * TEACHER-REPORTS-07 core).
 *
 * Pinned rules:
 *   • every strip count / queue row / report cell derives from REAL rows
 *     (sessions, retention checks, summaries) — same rows + same clock ⇒
 *     identical output (deterministic replay);
 *   • urgency thresholds are deterministic functions of evidence age + count;
 *   • Unknown stays unknown: a dimension without evidence carries an explicit
 *     no-evidence state, never a zero;
 *   • roster scoping: unlinked same-tenant learners and other-tenant learners
 *     NEVER appear (F-15 negatives), and a dismissal write is refused off-roster;
 *   • dismissals are durable ONLY via the existing append-only plan-event
 *     ledger anchored to a real plan row — no plan row ⇒ typed unavailable,
 *     never a fake receipt; newer evidence deterministically reopens a
 *     dismissed row.
 */
import { beforeEach, describe, expect, it } from "vitest";
import type { Step } from "@aivo/lesson-shell";
import { createTestDb, type Db } from "../../../db/client";
import * as s from "../../../db/schema";
import type { Actor } from "../../../core/rbac";
import {
  classOverviewStrip,
  gatherRosterSignals,
  interventionQueue,
  queueRowId,
  readClassOverview,
  readTeacherQueue,
  readTeacherReport,
  recordQueueDismiss,
  teacherReport,
  type RosterSignals,
} from "../projection";

const NOW = new Date("2026-08-27T12:00:00.000Z");
const DAY = 86_400_000;
const daysAgo = (n: number) => new Date(NOW.getTime() - n * DAY);

const TENANT_A = "tenant-a";
const TENANT_B = "tenant-b";
const TEACH_A = "teacher-a";
const TEACH_B = "teacher-b";
const L1 = "learner-1";
const L2 = "learner-2";
const L3 = "learner-3"; // same tenant, NOT on TEACH_A's roster
const L4 = "learner-4"; // other tenant

const teacherA: Actor = { id: TEACH_A, role: "teacher", tenantId: TENANT_A };
const teacherB: Actor = { id: TEACH_B, role: "teacher", tenantId: TENANT_B };

const mcqCheck: Step = {
  id: "check-1",
  stage: "show",
  kind: "mcq",
  prompt: "Where does the water in clouds mostly come from?",
  choices: [{ t: "Evaporation", correct: true }, { t: "Rain falling up" }],
  hints: ["Think of a puddle on a sunny day."],
  anotherWay: "Water rises as vapor and gathers into clouds.",
  isCheck: true,
} as Step;

function lessonWith(steps: Step[]) {
  return {
    title: "The water cycle",
    objective: "Explain where cloud water comes from.",
    why: "Weather starts with the water cycle.",
    already: [],
    byEnd: "You can explain how clouds get their water.",
    skillCode: "SCI.5.WC",
    steps,
    nextUp: "Precipitation",
    homeworkTie: null,
  };
}

async function seedLearner(db: Db, tenantId: string, id: string, firstName: string) {
  await db.insert(s.learners).values({ id, tenantId, firstName, lastName: "Q", grade: "5" });
}

async function linkTeacher(db: Db, tenantId: string, teacherId: string, learnerId: string, status = "ACCEPTED") {
  await db.insert(s.learnerTeachers).values({ tenantId, teacherId, learnerId, status });
}

async function seedCompletedLesson(
  db: Db,
  opts: { tenantId: string; learnerId: string; completedAt: Date; id?: string },
) {
  const [row] = await db
    .insert(s.webLessonShellSessions)
    .values({
      ...(opts.id ? { id: opts.id } : {}),
      tenantId: opts.tenantId,
      learnerId: opts.learnerId,
      tutorSlug: "spark",
      subject: "Science",
      mode: "lesson",
      status: "completed",
      startedAt: new Date(opts.completedAt.getTime() - 600_000),
      completedAt: opts.completedAt,
      sessionData: { lesson: lessonWith([mcqCheck]), state: { stepIndex: 1 } },
    })
    .returning();
  return row;
}

async function seedAnsweredCheck(
  db: Db,
  opts: {
    tenantId: string;
    learnerId: string;
    outcome: "remembered" | "almost" | "restored";
    respondedAt: Date;
    sessionId: string;
    stepId?: string;
  },
) {
  const [row] = await db
    .insert(s.webRetentionChecks)
    .values({
      tenantId: opts.tenantId,
      learnerId: opts.learnerId,
      sessionId: opts.sessionId,
      tutorSlug: "spark",
      subject: "Science",
      stepId: opts.stepId ?? "step-" + opts.outcome,
      skillCode: "SCI.5.WC",
      stepJson: mcqCheck,
      cycle: 1,
      scheduledFor: new Date(opts.respondedAt.getTime() - DAY),
      attemptCount: 1,
      outcome: opts.outcome,
      respondedAt: opts.respondedAt,
      // Future next review so the lazy scheduler never spawns a follow-up
      // cycle mid-test (that behavior is pinned in composer.test.ts).
      nextReviewAt: new Date(NOW.getTime() + 30 * DAY),
      policyVersion: "test",
    })
    .returning();
  return row;
}

async function seedDueCheck(
  db: Db,
  opts: {
    tenantId: string;
    learnerId: string;
    scheduledFor: Date;
    sessionId: string;
    stepId: string;
    createdAt?: Date;
  },
) {
  const [row] = await db
    .insert(s.webRetentionChecks)
    .values({
      tenantId: opts.tenantId,
      learnerId: opts.learnerId,
      sessionId: opts.sessionId,
      tutorSlug: "spark",
      subject: "Science",
      stepId: opts.stepId,
      skillCode: "SCI.5.WC",
      stepJson: mcqCheck,
      cycle: 1,
      scheduledFor: opts.scheduledFor,
      ...(opts.createdAt ? { createdAt: opts.createdAt } : {}),
      policyVersion: "test",
    })
    .returning();
  return row;
}

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await seedLearner(db, TENANT_A, L1, "Amara");
  await seedLearner(db, TENANT_A, L2, "Bem");
  await seedLearner(db, TENANT_A, L3, "Chidi");
  await seedLearner(db, TENANT_B, L4, "Dana");
  await linkTeacher(db, TENANT_A, TEACH_A, L1);
  await linkTeacher(db, TENANT_A, TEACH_A, L2);
  await linkTeacher(db, TENANT_B, TEACH_B, L4);
});

/** L1: completed lesson 5d ago (⇒ due check via the scheduler), one restored
 *  (5d ago) + one remembered (2d ago) answered check from earlier lessons, one
 *  summary. L2: no evidence at all. The answered checks keep their own source
 *  session ids: the scheduler gives each lesson at most one cycle-1 check, so
 *  attaching them to the 5d lesson would suppress its due check. */
async function seedClassFixture() {
  const session = await seedCompletedLesson(db, { tenantId: TENANT_A, learnerId: L1, completedAt: daysAgo(5) });
  await seedAnsweredCheck(db, {
    tenantId: TENANT_A,
    learnerId: L1,
    outcome: "restored",
    respondedAt: daysAgo(5),
    sessionId: "earlier-lesson-restored",
    stepId: "answered-restored",
  });
  await seedAnsweredCheck(db, {
    tenantId: TENANT_A,
    learnerId: L1,
    outcome: "remembered",
    respondedAt: daysAgo(2),
    sessionId: "earlier-lesson-remembered",
    stepId: "answered-remembered",
  });
  await db.insert(s.webLessonShellSummaries).values({
    tenantId: TENANT_A,
    sessionId: session.id,
    learnerId: L1,
    tutorSlug: "spark",
    subject: "Science",
    skillCode: "SCI.5.WC",
    summary: { stars: 2, independent: { solo: 3, supported: 1 } },
  });
  return session;
}

describe("classOverviewStrip", () => {
  it("counts learners per real signal, keeping no-evidence apart from stale", async () => {
    await seedClassFixture();
    const strip = await readClassOverview(db, teacherA, NOW);
    expect(strip).toEqual({
      rosterCount: 2,
      reviewsOverdue: 1, // L1: cycle-1 check due since completedAt+3d
      fragileRetention: 1, // L1: restored 5d ago (within 21d window)
      staleEvidence: 0, // L1 completed 5d ago (< 7d)
      noEvidenceYet: 1, // L2: zero sessions — unknown, NOT stale, NOT zero-mastery
      positiveSignals: 1, // L1: remembered 2d ago
    });
  });

  it("marks stale once the last completed session ages past the window", async () => {
    await seedCompletedLesson(db, { tenantId: TENANT_A, learnerId: L2, completedAt: daysAgo(20) });
    const strip = await readClassOverview(db, teacherA, NOW);
    expect(strip.staleEvidence).toBe(1); // L2: last session 20d ago
    expect(strip.noEvidenceYet).toBe(1); // L1: still no sessions in this fixture
  });
});

describe("interventionQueue derivation", () => {
  it("derives every row from real rows with deep-linkable check ids — deterministically", async () => {
    await seedClassFixture();
    const first = await readTeacherQueue(db, teacherA, NOW);
    const second = await readTeacherQueue(db, teacherA, NOW);
    expect(second).toEqual(first); // deterministic replay

    const byId = new Map(first.rows.map((r) => [r.id, r]));
    const overdue = byId.get(queueRowId("review-overdue", L1));
    expect(overdue).toBeDefined();
    // Evidence points at the REAL scheduler-created check row.
    const due = await db.select().from(s.webRetentionChecks);
    const dueRow = due.find((c) => c.outcome == null && c.learnerId === L1);
    expect(overdue?.evidence.checkIds).toEqual([dueRow?.id]);
    expect(overdue?.evidence.dueCount).toBe(1);
    expect(overdue?.evidence.overdueDays).toBe(2); // completed 5d ago + 3d delay
    expect(overdue?.urgency).toBe("low"); // 2d overdue, 1 due
    expect(overdue?.status).toBe("open");

    const fragile = byId.get(queueRowId("fragile-retention", L1));
    expect(fragile?.urgency).toBe("medium");
    expect(fragile?.evidence.restoredCount).toBe(1);

    const stale = byId.get(queueRowId("stale-evidence", L2));
    expect(stale?.urgency).toBe("medium");
    expect(stale?.reasonCodes).toEqual(["no-sessions-yet"]);
    expect(stale?.evidence.daysSinceLastSession).toBeNull(); // unknown ≠ 0 days

    const positive = byId.get(queueRowId("support-effective", L1));
    expect(positive?.urgency).toBe("info");
    expect(positive?.evidence.rememberedCount).toBe(1);

    expect(first.rows).toHaveLength(4);
  });

  it("applies the documented deterministic urgency thresholds", () => {
    const ref = { id: L1, name: "Amara Q", grade: "5" };
    const base: RosterSignals["learners"][number] = {
      ref,
      dueChecks: [],
      answered: [],
      sessionsCompleted: 0,
      lastCompletedAt: null,
      summaries: [],
      dismissals: new Map<string, { at: Date; reason: string | null }>(),
    };
    const sig = (over: Partial<typeof base>): RosterSignals => ({ learners: [{ ...base, ...over }] });
    const urgencyOf = (signals: RosterSignals, type: string) =>
      interventionQueue(signals, NOW).rows.find((r) => r.type === type)?.urgency;

    const due = (scheduledFor: Date, id: string) => ({ id, createdAt: scheduledFor, scheduledFor });
    // review-overdue: high ⇐ oldest ≥7d or ≥3 due; medium ⇐ ≥3d or ≥2 due; else low.
    expect(urgencyOf(sig({ dueChecks: [due(daysAgo(8), "c1")] }), "review-overdue")).toBe("high");
    expect(urgencyOf(sig({ dueChecks: [due(daysAgo(1), "c1"), due(daysAgo(1), "c2"), due(daysAgo(1), "c3")] }), "review-overdue")).toBe("high");
    expect(urgencyOf(sig({ dueChecks: [due(daysAgo(3), "c1")] }), "review-overdue")).toBe("medium");
    expect(urgencyOf(sig({ dueChecks: [due(daysAgo(1), "c1"), due(daysAgo(1), "c2")] }), "review-overdue")).toBe("medium");
    expect(urgencyOf(sig({ dueChecks: [due(daysAgo(2), "c1")] }), "review-overdue")).toBe("low");
    // fragile: ≥2 restored in window ⇒ high, else medium; outside window ⇒ no row.
    const restored = (at: Date, id: string) => ({ id, outcome: "restored", respondedAt: at });
    expect(urgencyOf(sig({ answered: [restored(daysAgo(5), "r1")] }), "fragile-retention")).toBe("medium");
    expect(urgencyOf(sig({ answered: [restored(daysAgo(5), "r1"), restored(daysAgo(6), "r2")] }), "fragile-retention")).toBe("high");
    expect(urgencyOf(sig({ answered: [restored(daysAgo(25), "r1")] }), "fragile-retention")).toBeUndefined();
    // stale: ≥14d ⇒ high; 7–13d ⇒ low; fresh ⇒ no row.
    expect(urgencyOf(sig({ sessionsCompleted: 1, lastCompletedAt: daysAgo(15) }), "stale-evidence")).toBe("high");
    expect(urgencyOf(sig({ sessionsCompleted: 1, lastCompletedAt: daysAgo(8) }), "stale-evidence")).toBe("low");
    expect(urgencyOf(sig({ sessionsCompleted: 1, lastCompletedAt: daysAgo(2) }), "stale-evidence")).toBeUndefined();
  });
});

describe("teacherReport — Unknown stays unknown", () => {
  it("separates activity / immediate / retention and never zeroes a missing dimension", async () => {
    await seedClassFixture();
    const report = await readTeacherReport(db, teacherA, NOW);
    expect(report.rows).toHaveLength(2);
    const [amara, bem] = report.rows; // sorted by name

    expect(amara.learnerRef.id).toBe(L1);
    expect(amara.activity).toEqual({
      state: "known",
      sessionsCompleted: 1,
      lastCompletedAt: daysAgo(5).toISOString(),
    });
    expect(amara.immediate).toEqual({
      state: "known",
      lessonsWithOutcome: 1,
      starsEarned: 2,
      independentSolo: 3,
      independentSupported: 1,
    });
    expect(amara.retention.state).toBe("known");
    expect(amara.retention.remembered).toBe(1);
    expect(amara.retention.restored).toBe(1);
    expect(amara.retention.almost).toBe(0);
    expect(amara.retention.dueNow).toBe(1);
    expect(amara.freshestAt).not.toBeNull();

    // L2 has NO evidence: explicit no-evidence states, no zeroed values.
    expect(bem.learnerRef.id).toBe(L2);
    expect(bem.activity).toEqual({ state: "no-evidence" });
    expect(bem.immediate).toEqual({ state: "no-evidence" });
    expect(bem.retention.state).toBe("no-evidence");
    expect(bem.retention.remembered).toBeUndefined();
    expect(bem.retention.dueNow).toBe(0); // zero checks scheduled is a real count
    expect(bem.freshestAt).toBeNull();
  });
});

describe("tenant + roster scoping negatives", () => {
  it("never projects unlinked same-tenant or other-tenant learners", async () => {
    // L3 (same tenant, no link) and L4 (other tenant) both have rich data.
    const s3 = await seedCompletedLesson(db, { tenantId: TENANT_A, learnerId: L3, completedAt: daysAgo(10) });
    await seedAnsweredCheck(db, { tenantId: TENANT_A, learnerId: L3, outcome: "restored", respondedAt: daysAgo(2), sessionId: s3.id });
    const s4 = await seedCompletedLesson(db, { tenantId: TENANT_B, learnerId: L4, completedAt: daysAgo(10) });
    await seedAnsweredCheck(db, { tenantId: TENANT_B, learnerId: L4, outcome: "restored", respondedAt: daysAgo(2), sessionId: s4.id });

    const strip = await readClassOverview(db, teacherA, NOW);
    expect(strip.rosterCount).toBe(2);
    expect(strip.fragileRetention).toBe(0); // L3/L4 signals invisible

    const queue = await readTeacherQueue(db, teacherA, NOW);
    const learnerIds = new Set(queue.rows.map((r) => r.learnerRef.id));
    expect(learnerIds.has(L3)).toBe(false);
    expect(learnerIds.has(L4)).toBe(false);

    const report = await readTeacherReport(db, teacherA, NOW);
    expect(report.rows.map((r) => r.learnerRef.id).sort()).toEqual([L1, L2]);

    // Teacher B sees exactly their own roster — and L4's real signals.
    const stripB = await readClassOverview(db, teacherB, NOW);
    expect(stripB.rosterCount).toBe(1);
    expect(stripB.fragileRetention).toBe(1);
  });

  it("refuses to record a dismissal off-roster or cross-tenant", async () => {
    expect(
      await recordQueueDismiss(db, teacherA, {
        rowId: queueRowId("fragile-retention", L3),
        learnerId: L3,
        rowType: "fragile-retention",
        reason: "handled offline",
      }),
    ).toBe("forbidden");
    expect(
      await recordQueueDismiss(db, teacherA, {
        rowId: queueRowId("fragile-retention", L4),
        learnerId: L4,
        rowType: "fragile-retention",
        reason: "handled offline",
      }),
    ).toBe("forbidden");
  });

  it("an empty roster projects an empty class — never tenant-wide data", async () => {
    const stranger: Actor = { id: "teacher-nobody", role: "teacher", tenantId: TENANT_A };
    await seedClassFixture();
    const strip = await readClassOverview(db, stranger, NOW);
    expect(strip.rosterCount).toBe(0);
    expect(strip.reviewsOverdue).toBe(0);
    expect((await readTeacherQueue(db, stranger, NOW)).rows).toEqual([]);
  });
});

describe("queue dismissals — durable only where a real ledger exists", () => {
  it("answers a typed unavailable when the learner has no plan row (nothing fake-saves)", async () => {
    await seedClassFixture();
    const outcome = await recordQueueDismiss(db, teacherA, {
      rowId: queueRowId("review-overdue", L1),
      learnerId: L1,
      rowType: "review-overdue",
      reason: "reviewed together in class",
    });
    expect(outcome).toEqual({ recorded: false, state: "unavailable", reason: "no-durable-ledger" });
    expect(await db.select().from(s.webAdaptivePlanEvents)).toHaveLength(0);
  });

  it("records into the append-only ledger, folds status into the queue, and reopens on newer evidence", async () => {
    await seedClassFixture();
    await db.insert(s.webAdaptiveDailyPlans).values({
      tenantId: TENANT_A,
      learnerId: L1,
      planDate: "2026-08-27",
      itemsJson: [],
      policyVersion: "test",
    });
    // Materialize the scheduler's due check BEFORE dismissing, so the
    // dismissal is newer than the evidence it dismisses (the real flow: a
    // teacher can only dismiss a row they were shown).
    await readTeacherQueue(db, teacherA, NOW);

    const rowId = queueRowId("review-overdue", L1);
    const outcome = await recordQueueDismiss(db, teacherA, {
      rowId,
      learnerId: L1,
      rowType: "review-overdue",
      reason: "reviewed together in class",
      clientOpId: "op-1",
    });
    if (outcome === "forbidden" || !outcome.recorded) throw new Error("expected a recorded dismissal");
    expect(outcome.receipt.id).toMatch(/^OP-/);
    expect(outcome.receipt.kind).toBe("teacher.queue.dismiss");

    // Idempotent replay returns the SAME durable event.
    const replay = await recordQueueDismiss(db, teacherA, {
      rowId,
      learnerId: L1,
      rowType: "review-overdue",
      reason: "reviewed together in class",
      clientOpId: "op-1",
    });
    if (replay === "forbidden" || !replay.recorded) throw new Error("expected replay receipt");
    expect(replay.receipt.id).toBe(outcome.receipt.id);
    expect(await db.select().from(s.webAdaptivePlanEvents)).toHaveLength(1);

    const dismissedQueue = await readTeacherQueue(db, teacherA, NOW);
    const row = dismissedQueue.rows.find((r) => r.id === rowId);
    expect(row?.status).toBe("dismissed");
    expect(row?.dismissedReason).toBe("reviewed together in class");

    // NEW evidence (a later-created due check) deterministically reopens.
    await seedDueCheck(db, {
      tenantId: TENANT_A,
      learnerId: L1,
      scheduledFor: daysAgo(1),
      sessionId: "another-session",
      stepId: "new-check",
      createdAt: new Date(Date.now() + 3_600_000),
    });
    const reopened = await readTeacherQueue(db, teacherA, NOW);
    expect(reopened.rows.find((r) => r.id === rowId)?.status).toBe("open");
  });
});

describe("pure projections stay pure", () => {
  it("classOverviewStrip / teacherReport are stable over gathered signals", async () => {
    await seedClassFixture();
    const signals = await gatherRosterSignals(db, teacherA, NOW);
    expect(classOverviewStrip(signals, NOW)).toEqual(classOverviewStrip(signals, NOW));
    expect(teacherReport(signals)).toEqual(teacherReport(signals));
  });
});
