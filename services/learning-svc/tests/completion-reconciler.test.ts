/**
 * F05 — completion reconciler, DB-backed.
 *
 * Plants a COMPLETED lesson-shell session WITHOUT its learning effects (the
 * exact wound the pre-atomic completion path left behind: COMPLETED row,
 * no outbox rows, no adult-dashboard summary) and proves:
 *   1. one reconcile pass back-fills the deterministic outbox keys
 *      (mastery-signals / brain fold command / scaffold command) and the
 *      lesson_session_summaries row;
 *   2. the pass is idempotent by construction — a second run adds NOTHING
 *      (row counts stay exactly 1 per key);
 *   3. a session that already has its rows is left untouched;
 *   4. completionBacklog reports the gap before and not after.
 *
 * Skipped when DATABASE_URL is unset (CI runs these in the DB-backed job).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import {
  composeLesson,
  deriveAdaptationProfile,
  initShellState,
  selectLesson,
  type LessonShellState,
} from "@aivo/lesson-shell";

import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

// This suite asserts the OFF-flag shape of a back-filled completion (no
// mastery-observations row). Pin the flag for the suite so a shell that
// exports AIVO_MASTERY_MODEL_ENABLED=1 for other suites cannot change what
// `expectedOutboxKeys` (which honours the flag) is expected to produce.
const PRIOR_MASTERY_FLAG = process.env.AIVO_MASTERY_MODEL_ENABLED;
delete process.env.AIVO_MASTERY_MODEL_ENABLED;
process.on("exit", () => {
  if (PRIOR_MASTERY_FLAG !== undefined) process.env.AIVO_MASTERY_MODEL_ENABLED = PRIOR_MASTERY_FLAG;
});

let db: any;
let closeDb: any;
let reconcileCompletedSessionsOnce: any;
let completionBacklog: any;

const log = { info() {}, warn() {}, error() {} };

before(async () => {
  if (SKIP) return;
  const dbmod = await import("@aivo/db");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  ({ reconcileCompletedSessionsOnce, completionBacklog } = await import(
    "../src/services/completion-reconciler.js"
  ));
});
after(async () => {
  if (SKIP) return;
  if (db && closeDb) await closeDb(db);
});

async function seedLearner() {
  const { tenants, users, learners, brainStates, learnerProfiles } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `recon-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Recon Parent", email: `recon-p-${stamp}@test.local`, role: "PARENT" } as any)
    .returning();
  const [child] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Rio Recon", email: `recon-l-${stamp}@test.local`, role: "LEARNER" } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Rio Recon", gradeLevel: "3" } as any)
    .returning();
  await db.insert(brainStates).values({
    tenantId: t.id,
    learnerId: learner.id,
    masteryLevels: { math: 0.62 },
    functioningLevelProfile: { level: "STANDARD" },
    activeAccommodations: [],
    curriculumAlignment: { grade_band: "3" },
    approvalStatus: "approved",
    version: 1,
  } as any);
  await db.insert(learnerProfiles).values({
    learnerId: learner.id,
    tenantId: t.id,
    thetaPlacement: 0.1,
    subjectThetas: { math: 0.1 },
  } as any);
  return { tenantId: t.id, learnerId: learner.id };
}

/** A COMPLETED shell session row exactly as the completion route persists it. */
async function plantCompletedShellSession(fam: { tenantId: string; learnerId: string }) {
  const { lessonSessions } = await import("@aivo/db");
  const startedAt = new Date(Date.now() - 20 * 60 * 1000);
  // Planted 72h back and scanned with a 96h window: sibling suites that run
  // the reconciler with its 48h default (in their own process, with their
  // own flag state) never see this session, so the "exactly once" counts
  // below are this suite's alone.
  const completedAt = new Date(Date.now() - 72 * 60 * 60 * 1000);
  const adaptation = deriveAdaptationProfile({
    learnerTenantId: fam.tenantId,
    tutorSlug: "nova",
    brain: null as never,
    baseline: null,
    gradeLevel: "3",
  });
  const selection = selectLesson({ tutorSlug: "nova", adaptation, mode: "lesson", recentTemplateIds: [] })!;
  const composed = composeLesson({ template: selection.template, adaptation });
  const scored = composed.lesson.steps.filter((s) => ["mcq", "order", "speak", "draw", "type"].includes(s.kind));
  const state: LessonShellState = {
    ...initShellState({ now: startedAt, mode: "lesson", masteryStart: 50 }),
    stars: 2,
    completedAt: completedAt.toISOString(),
    outcomes: scored.slice(0, 2).map((step, i) => ({
      stepId: step.id,
      kind: step.kind,
      stage: step.stage,
      result: i === 0 ? ("correct" as const) : ("incorrect" as const),
      attempts: 1,
      hintsUsed: 0,
      masteryDelta: i === 0 ? 8 : 0,
      starsDelta: i === 0 ? 1 : 0,
      response: {},
      isCheck: false,
      skillCode: composed.lesson.skillCode,
    })),
  };
  const [row] = await db
    .insert(lessonSessions)
    .values({
      tenantId: fam.tenantId,
      learnerId: fam.learnerId,
      tutorSku: "ADDON_TUTOR_MATH",
      subject: "Mathematics",
      status: "COMPLETED",
      contentType: "LESSON",
      startedAt,
      completedAt,
      durationSeconds: 600,
      masteryAfter: { [composed.lesson.skillCode]: 62 },
      sessionData: {
        lessonShell: {
          lesson: composed.lesson,
          state,
          renderProfile: adaptation.renderProfile,
          adaptation,
          tutorSlug: "nova",
          mode: "lesson",
          templateId: composed.templateId,
          lessonVersion: composed.lessonVersion,
          composer: composed.composer,
          selectionRationale: "reconciler fixture",
        },
      },
    } as any)
    .returning();
  return row as { id: string };
}

async function countRows(sessionId: string, learnerId: string) {
  const { adaptiveEventOutbox, lessonSessionSummaries } = await import("@aivo/db");
  const { eq, inArray } = await import("drizzle-orm");
  const keys = [
    `mastery-signals:${sessionId}`,
    `brain-cmd:mastery-fold:${sessionId}:math`,
    `brain-cmd:scaffold:${sessionId}`,
    `mastery-observations:${sessionId}:${learnerId}`,
  ];
  const outbox = await db
    .select({ idempotencyKey: adaptiveEventOutbox.idempotencyKey })
    .from(adaptiveEventOutbox)
    .where(inArray(adaptiveEventOutbox.idempotencyKey, keys));
  const summaries = await db
    .select({ id: lessonSessionSummaries.id })
    .from(lessonSessionSummaries)
    .where(eq(lessonSessionSummaries.lessonSessionId, sessionId));
  const byKey = new Map<string, number>();
  for (const r of outbox as Array<{ idempotencyKey: string }>) {
    byKey.set(r.idempotencyKey, (byKey.get(r.idempotencyKey) ?? 0) + 1);
  }
  return { byKey, summaries: summaries.length };
}

test("reconciler back-fills a planted completion gap exactly once, and a second run adds nothing", { skip: SKIP }, async () => {
  const fam = await seedLearner();
  const session = await plantCompletedShellSession(fam);

  const beforeCounts = await countRows(session.id, fam.learnerId);
  assert.equal(beforeCounts.byKey.size, 0, "planted gap: no outbox rows");
  assert.equal(beforeCounts.summaries, 0, "planted gap: no summary");

  const backlog = await completionBacklog(db, { windowHours: 96, limit: 500 });
  assert.ok(backlog.sessionsWithGaps >= 1, "backlog sees the planted gap");

  const stats = await reconcileCompletedSessionsOnce(db, log, { windowHours: 96, limit: 500 });
  assert.ok(stats.sessionsWithGaps >= 1, JSON.stringify(stats));
  assert.equal(stats.failed, 0, JSON.stringify(stats));

  const afterCounts = await countRows(session.id, fam.learnerId);
  assert.equal(afterCounts.byKey.get(`mastery-signals:${session.id}`), 1, "signals row back-filled");
  assert.equal(afterCounts.byKey.get(`brain-cmd:mastery-fold:${session.id}:math`), 1, "fold command back-filled");
  assert.equal(afterCounts.byKey.get(`brain-cmd:scaffold:${session.id}`), 1, "scaffold command back-filled");
  // Flag-gated sink stays gated: no observation row is invented while the
  // model flag is off (same behavior as the live completion path).
  assert.equal(afterCounts.byKey.has(`mastery-observations:${session.id}:${fam.learnerId}`), false);
  assert.equal(afterCounts.summaries, 1, "summary back-filled for the adult dashboards");

  // The fold command carries the durable server-graded evidence (1/2).
  const { adaptiveEventOutbox } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [foldRow] = await db
    .select({ payload: adaptiveEventOutbox.payload })
    .from(adaptiveEventOutbox)
    .where(eq(adaptiveEventOutbox.idempotencyKey, `brain-cmd:mastery-fold:${session.id}:math`));
  assert.equal((foldRow.payload as any).payload.source, "lesson_shell");
  assert.equal((foldRow.payload as any).payload.attempted, 2);
  assert.equal((foldRow.payload as any).payload.correct, 1);

  // Idempotent by construction: run again, nothing changes.
  const second = await reconcileCompletedSessionsOnce(db, log, { windowHours: 96, limit: 500 });
  assert.equal(second.failed, 0);
  const finalCounts = await countRows(session.id, fam.learnerId);
  assert.deepEqual([...finalCounts.byKey.values()], [...afterCounts.byKey.values()], "no duplicate outbox rows");
  assert.equal(finalCounts.summaries, 1, "still exactly one summary");

  const backlogAfter = await completionBacklog(db, { windowHours: 96, limit: 500 });
  assert.ok(
    backlogAfter.sessionsWithGaps <= backlog.sessionsWithGaps - 1 || backlogAfter.sessionsWithGaps === 0,
    `gap cleared from the backlog (before=${backlog.sessionsWithGaps}, after=${backlogAfter.sessionsWithGaps})`,
  );
});

test("a healthy COMPLETED session is left untouched", { skip: SKIP }, async () => {
  const fam = await seedLearner();
  const session = await plantCompletedShellSession(fam);

  // First pass heals it…
  await reconcileCompletedSessionsOnce(db, log, { windowHours: 96, limit: 500 });
  const healed = await countRows(session.id, fam.learnerId);
  assert.equal(healed.summaries, 1);
  const healedTotal = [...healed.byKey.values()].reduce((a, b) => a + b, 0);
  assert.ok(healedTotal >= 3);

  // …then it is no longer a gap: nothing further is written for it.
  const stats = await reconcileCompletedSessionsOnce(db, log, { windowHours: 96, limit: 500 });
  assert.equal(stats.failed, 0);
  const again = await countRows(session.id, fam.learnerId);
  assert.equal([...again.byKey.values()].reduce((a, b) => a + b, 0), healedTotal);
  assert.equal(again.summaries, 1);
});
