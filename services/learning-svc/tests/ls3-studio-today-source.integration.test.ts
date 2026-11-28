/**
 * today-lesson-studio-source/v1: the Today composer's read of which Today
 * occurrences the served Studio opens, over the real route and Postgres.
 *
 * LABEL: ci-local-synthetic. Synthetic learners only; no model is called.
 *
 * Pinned:
 *   - the signed-in learner reads exactly the ACTIVE assignments launched
 *     from a Today occurrence — an assignment authorized without one never
 *     appears, so Today cannot route a task to a studio assignment the host
 *     never bound to it;
 *   - the learner comes from the verified token: a parent token is refused,
 *     and a sibling reads an empty source, never this learner's;
 *   - the shape is the protocol's: TodayLessonStudioSourceSchema parses it.
 */
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { TodayLessonStudioSourceSchema } from "@aivo/tutor-surface-protocol";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import {
  BASE,
  authorize,
  bootLs3,
  call,
  growthAssignment,
  learner,
  siblingLearner,
  type Ls3Harness,
} from "./helpers/ls3-harness.js";

const SKIP = dbSuiteSkip();

let t: Ls3Harness;
before(async () => {
  if (!SKIP) t = await bootLs3();
});
after(async () => {
  if (t) await t.h.close();
});

test("today-source: the learner's own Today-bound active assignments, and nothing else", { skip: SKIP }, async () => {
  const fam = await learner(t.h);
  const todayOccurrence = randomUUID();

  // One assignment launched from a Today occurrence…
  const bound = await authorize(t, growthAssignment(fam, "growth-table", { taskOccurrenceId: todayOccurrence }));
  assert.equal(bound.status, 200, JSON.stringify(bound.body).slice(0, 300));
  // …and one the host authorized without a Today occurrence.
  const unbound = await authorize(t, growthAssignment(fam, "growth-pieces", { assignmentId: "asg-plant-growth-2", occurrenceId: "occ-plant-growth-free" }));
  assert.equal(unbound.status, 200, JSON.stringify(unbound.body).slice(0, 300));

  const read = await call(t.h, fam.learnerToken, "GET", `${BASE}/today-source`);
  assert.equal(read.status, 200, JSON.stringify(read.body).slice(0, 300));
  const parsed = TodayLessonStudioSourceSchema.parse(read.body);
  assert.equal(parsed.learnerId, fam.learnerId);
  assert.deepEqual(parsed.taskOccurrenceIds, [todayOccurrence]);

  // The learner comes from the token: an adult token is refused outright.
  const adult = await call(t.h, fam.parentToken, "GET", `${BASE}/today-source`);
  assert.equal(adult.status, 403, JSON.stringify(adult.body).slice(0, 300));

  // A sibling reads an EMPTY source of their own, never this learner's.
  const sib = await siblingLearner(t.h, fam);
  const sibRead = await call(t.h, sib.learnerToken, "GET", `${BASE}/today-source`);
  assert.equal(sibRead.status, 200, JSON.stringify(sibRead.body).slice(0, 300));
  const sibParsed = TodayLessonStudioSourceSchema.parse(sibRead.body);
  assert.equal(sibParsed.learnerId, sib.learnerId);
  assert.deepEqual(sibParsed.taskOccurrenceIds, []);
});

test("STU-01: under authored_only Today keeps the lesson-shell target and prepare refuses without a retry or a new assignment", { skip: SKIP }, async () => {
  const fam = await learner(t.h);
  const bound = await authorize(t, growthAssignment(fam, "growth-table", { taskOccurrenceId: randomUUID() }));
  assert.equal(bound.status, 200, JSON.stringify(bound.body).slice(0, 300));
  const prevMode = process.env.AIVO_LESSON_SCRIPT_MODE;
  process.env.AIVO_LESSON_SCRIPT_MODE = "authored_only";
  try {
    const read = await call(t.h, fam.learnerToken, "GET", `${BASE}/today-source`);
    assert.equal(read.status, 200, JSON.stringify(read.body).slice(0, 300));
    assert.deepEqual(TodayLessonStudioSourceSchema.parse(read.body).taskOccurrenceIds, [], "no studio target the studio cannot serve");

    const unboundOccurrence = randomUUID();
    const prep = await call(t.h, fam.parentToken, "POST", `${BASE}/prepare`, { learnerId: fam.learnerId, taskOccurrenceId: unboundOccurrence });
    assert.equal(prep.status, 503, JSON.stringify(prep.body).slice(0, 300));
    const body = prep.body as { code: string; reason: string; retryable: boolean };
    assert.equal(body.code, "lesson_generation_unavailable");
    assert.equal(body.reason, "authored_only_no_studio_equivalent");
    assert.equal(body.retryable, false, "a deployment with no studio equivalent is never offered a retry");
    const created = await t.h.db.execute(sql`SELECT count(*)::int AS n FROM lesson_studio_assignments WHERE task_occurrence_id = ${unboundOccurrence}::uuid`);
    assert.equal(Number((created.rows ?? created)[0]!.n), 0, "prepare creates no studio assignment it cannot serve");
  } finally {
    if (prevMode === undefined) delete process.env.AIVO_LESSON_SCRIPT_MODE;
    else process.env.AIVO_LESSON_SCRIPT_MODE = prevMode;
  }
  const back = await call(t.h, fam.learnerToken, "GET", `${BASE}/today-source`);
  assert.equal(TodayLessonStudioSourceSchema.parse(back.body).taskOccurrenceIds.length, 1, "a studio-serving mode attaches it again");
});

test("STU-02 + SUB-05: a Today studio assignment takes its objective from the skill graph and its subject from the skill; another tutor's skill gets none", { skip: SKIP }, async () => {
  const { learnerPlanTaskOccurrences } = await import("@aivo/db");
  const { ensureStudioAssignmentForOccurrence } = await import("../src/services/lesson-studio-plan.js");
  const fam = await learner(t.h);
  const occurrence = async (tutorSlug: string, graphSkillId: string) => {
    const [row] = await t.h.db
      .insert(learnerPlanTaskOccurrences)
      .values({ tenantId: fam.tenantId, learnerId: fam.learnerId, planId: `plan-stu02-${randomUUID()}`, civilDay: "2026-11-18", slotKey: `slot-${randomUUID()}`, category: "required", targetKind: "lesson", tutorSlug, graphSkillId, evidenceMode: "scored", state: "ready" })
      .returning();
    return row!.id as string;
  };
  const made = await ensureStudioAssignmentForOccurrence(t.h.db, { tenantId: fam.tenantId, learnerId: fam.learnerId, taskOccurrenceId: await occurrence("sage", "prek.writing.make-a-mark") });
  assert.ok(made);
  const objective = made.assignment.objective as { text: string; graphSkillId: string };
  assert.equal(objective.text, "Use marks to share an idea: " + objective.text.split(": ").slice(1).join(": "));
  assert.ok(!objective.text.includes("prek.writing.make-a-mark"), "never the raw skill id");
  assert.equal((made.assignment.plan as { subjectSlug: string }).subjectSlug, "writing", "Sage's second subject, not its first");
  const foreign = await ensureStudioAssignmentForOccurrence(t.h.db, { tenantId: fam.tenantId, learnerId: fam.learnerId, taskOccurrenceId: await occurrence("nova", "prek.writing.make-a-mark") });
  assert.equal(foreign, null, "a writing skill is not a math studio lesson");
});
