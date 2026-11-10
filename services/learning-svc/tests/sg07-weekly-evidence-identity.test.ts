/**
 * SG07 — weekly revisions can no longer reuse old positional completion.
 *
 * Completion evidence used to be keyed by (plan id, objective INDEX). A
 * correction that reordered, inserted or replaced objectives under the same
 * plan id made a completion earned at position N count for whatever sat at
 * position N afterwards, so a brand-new objective could be skipped.
 *
 * Evidence is now bound to the objective's stable id + wording under the
 * revision it was earned in, and reconciled onto the CURRENT revision:
 *  - an unchanged objective keeps its evidence wherever it moves;
 *  - a replaced / reworded objective starts with none (the old evidence stays
 *    historical on its session);
 *  - evidence written before ids existed is matched by the wording the
 *    session recorded — never by position across a revision;
 *  - repeating a session adds nothing.
 *
 * Pure cases pin the policy; the Postgres cases run the real evidence query
 * over `lesson_sessions.curriculum_provenance` and revise the plan with the
 * same `assignWeeklyObjectiveIds` family-svc uses. Skipped without DATABASE_URL.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { assignWeeklyObjectiveIds, weeklyObjectiveContentHash } from "@aivo/db";
import {
  currentObjectiveForEvidence,
  currentObjectiveIndexForEvidence,
  reconcileWeeklyEvidence,
  selectWeeklyObjective,
  weeklyPlanEvidenceBinding,
  type ActiveWeeklyPlan,
  type WeeklyEvidenceRow,
} from "../src/services/weekly-plan-target.js";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";

const SKIP = dbSuiteSkip();
const RUN = randomUUID().slice(0, 8);

function planOf(revision: number, objectives: Array<{ id?: string | null; text: string; sinceRevision?: number }>): ActiveWeeklyPlan {
  return {
    id: "plan-sg07",
    revision,
    scopeType: "LEARNER",
    subject: "math",
    curriculumVersionId: null,
    weekStart: "2026-11-09",
    weekEnd: "2026-11-15",
    timezone: "UTC",
    objectives: objectives.map((o, orderIndex) => ({ ...o, orderIndex })),
  };
}

/** Evidence exactly as the lesson shell persists it for `selected`. */
function evidenceFor(plan: ActiveWeeklyPlan, index: number, bindingState: string | null = null): WeeklyEvidenceRow {
  const o = plan.objectives.find((x) => x.orderIndex === index)!;
  return {
    planRevision: plan.revision,
    planObjectiveId: o.id ?? null,
    objectiveIndex: index,
    objectiveText: o.text,
    objectiveContentHash: weeklyObjectiveContentHash(o.text),
    bindingState,
  };
}

/** Pre-0394 evidence: plan + revision + position + wording, no objective id. */
function legacyEvidence(revision: number, index: number, text: string | null): WeeklyEvidenceRow {
  return {
    planRevision: revision,
    planObjectiveId: null,
    objectiveIndex: index,
    objectiveText: text,
    objectiveContentHash: null,
    bindingState: null,
  };
}

const A = "Add fractions with like denominators";
const B = "Subtract fractions with like denominators";
const C = "Compare fractions using number lines";
const ids = { a: randomUUID(), b: randomUUID(), c: randomUUID() };
const r1 = planOf(1, [
  { id: ids.a, text: A, sinceRevision: 1 },
  { id: ids.b, text: B, sinceRevision: 1 },
  { id: ids.c, text: C, sinceRevision: 1 },
]);

test("SG07: an unchanged objective keeps its evidence when a revision moves it", () => {
  const earned = [evidenceFor(r1, 0)]; // A, completed at position 0
  const r2 = planOf(2, [
    { id: ids.c, text: C, sinceRevision: 1 },
    { id: ids.a, text: A, sinceRevision: 1 },
    { id: ids.b, text: B, sinceRevision: 1 },
  ]);
  const evidence = reconcileWeeklyEvidence(r2, earned);
  assert.deepEqual([...evidence.completed], [1], "the credit followed A to position 1");
  assert.deepEqual([...evidence.completedObjectiveIds], [ids.a]);
  assert.equal(evidence.historical, 0);
  // C now sits where A was: it is NOT skipped.
  const next = selectWeeklyObjective(r2, evidence.completed, evidence.deferred);
  assert.equal(next.text, C);
  assert.equal(next.planObjectiveId, ids.c);
  assert.equal(next.index, 0);
});

test("SG07: a replacement at the same position does not inherit the old objective's completion", () => {
  const earned = [evidenceFor(r1, 0)];
  const replacement = "Multiply a fraction by a whole number";
  const newId = randomUUID();
  const r2 = planOf(2, [
    { id: newId, text: replacement, sinceRevision: 2 },
    { id: ids.b, text: B, sinceRevision: 1 },
    { id: ids.c, text: C, sinceRevision: 1 },
  ]);
  const evidence = reconcileWeeklyEvidence(r2, earned);
  assert.deepEqual([...evidence.completed], []);
  assert.equal(evidence.historical, 1, "the old completion is kept as history, not re-used");
  const next = selectWeeklyObjective(r2, evidence.completed, evidence.deferred);
  assert.equal(next.index, 0);
  assert.equal(next.text, replacement);
  assert.equal(next.allCompleted, false);
});

test("SG07: an objective inserted at position 0 is served even though position 0 was completed before", () => {
  const earned = [evidenceFor(r1, 0), evidenceFor(r1, 1)]; // A and B done
  const inserted = "Recognise equivalent fractions";
  const r2 = planOf(2, [
    { id: randomUUID(), text: inserted, sinceRevision: 2 },
    { id: ids.a, text: A, sinceRevision: 1 },
    { id: ids.b, text: B, sinceRevision: 1 },
    { id: ids.c, text: C, sinceRevision: 1 },
  ]);
  const evidence = reconcileWeeklyEvidence(r2, earned);
  assert.deepEqual([...evidence.completed].sort(), [1, 2]);
  assert.equal(selectWeeklyObjective(r2, evidence.completed, evidence.deferred).text, inserted);
});

test("SG07: an id whose wording changed underneath it is not trusted", () => {
  const earned = [evidenceFor(r1, 0)];
  // A writer that (wrongly) kept the id while rewriting the objective.
  const r2 = planOf(2, [
    { id: ids.a, text: "Add fractions with UNLIKE denominators", sinceRevision: 1 },
    { id: ids.b, text: B, sinceRevision: 1 },
  ]);
  assert.equal(currentObjectiveForEvidence(r2, earned[0]!), null);
  assert.equal(reconcileWeeklyEvidence(r2, earned).completed.size, 0);
});

test("SG07: pre-id evidence is matched by the wording it recorded, never by position across a revision", () => {
  // Earned under revision 1 at position 0 for A, before objective ids existed.
  const moved = planOf(3, [
    { id: ids.c, text: C },
    { id: ids.a, text: `  ${A.toUpperCase()}  ` }, // same wording modulo case/whitespace
  ]);
  assert.deepEqual([...reconcileWeeklyEvidence(moved, [legacyEvidence(1, 0, A)]).completed], [1]);

  const replaced = planOf(3, [{ id: randomUUID(), text: "Something new" }, { id: ids.b, text: B }]);
  const none = reconcileWeeklyEvidence(replaced, [legacyEvidence(1, 0, A)]);
  assert.deepEqual([...none.completed], []);
  assert.equal(none.historical, 1);

  // No wording recorded: the position means something only in the SAME revision.
  assert.deepEqual([...reconcileWeeklyEvidence(r1, [legacyEvidence(1, 2, null)]).completed], [2]);
  assert.deepEqual([...reconcileWeeklyEvidence(planOf(2, r1.objectives), [legacyEvidence(1, 2, null)]).completed], []);
  assert.deepEqual(
    [...reconcileWeeklyEvidence(r1, [{ ...legacyEvidence(1, 2, null), planRevision: null }]).completed],
    [],
    "a position with no revision at all is not evidence",
  );
  assert.equal(currentObjectiveIndexForEvidence(moved, { planRevision: "1", objectiveIndex: "0", objectiveText: A }), "1");
  assert.equal(currentObjectiveIndexForEvidence(replaced, { planRevision: "1", objectiveIndex: "0", objectiveText: A }), null);
});

test("SG07: repeats add nothing; bridge credits nothing; unbound only defers; bound wins", () => {
  const twice = reconcileWeeklyEvidence(r1, [evidenceFor(r1, 0), evidenceFor(r1, 0), evidenceFor(r1, 0)]);
  assert.deepEqual([...twice.completed], [0]);
  assert.deepEqual([...twice.completedObjectiveIds], [ids.a]);

  const mixed = reconcileWeeklyEvidence(r1, [
    evidenceFor(r1, 0, "bridge"),
    evidenceFor(r1, 1, "unbound"),
    evidenceFor(r1, 2, "unbound"),
    evidenceFor(r1, 2, "bound"),
    evidenceFor(r1, 0, "something_new"),
  ]);
  assert.deepEqual([...mixed.completed], [2]);
  assert.deepEqual([...mixed.deferred], [1]);
  // 0 has no evidence → it goes first; the deferred one stays selectable.
  assert.equal(selectWeeklyObjective(r1, mixed.completed, mixed.deferred).index, 0);
});

test("SG07: the binding a session persists is the objective's id and wording digest", () => {
  const selected = selectWeeklyObjective(r1, new Set([0]));
  assert.equal(selected.index, 1);
  assert.deepEqual(weeklyPlanEvidenceBinding(selected), {
    planObjectiveId: ids.b,
    objectiveContentHash: weeklyObjectiveContentHash(B),
  });
  // A plan written before ids existed still selects; it just has no id to bind.
  const legacyPlan = planOf(1, [{ text: A }, { text: B }]);
  assert.equal(selectWeeklyObjective(legacyPlan, new Set()).planObjectiveId, null);
});

// ── real Postgres: the evidence query over persisted provenance ─────────────
let db: any;
let closeDbFn: any;
let fx: Record<string, string> = {};

function isoDay(offset: number): string {
  return new Date(Date.now() + offset * 24 * 3600_000).toISOString().slice(0, 10);
}

async function boot() {
  if (db) return;
  const d = (await import("@aivo/db")) as any;
  closeDbFn = d.closeDb;
  db = d.createDb(process.env.DATABASE_URL!);
  const [tenant] = await db.insert(d.tenants).values({ name: `SG07 ${RUN}`, type: "B2B_DISTRICT" }).returning();
  const mkUser = async (role: string, tag: string) => {
    const [row] = await db
      .insert(d.users)
      .values({ tenantId: tenant.id, name: `SG07 ${tag}`, role, email: `sg07-${tag}-${RUN}@test.local` })
      .returning();
    return row;
  };
  const teacher = await mkUser("TEACHER", "t");
  const parent = await mkUser("PARENT", "p");
  const learnerUser = await mkUser("LEARNER", "l");
  const [learner] = await db
    .insert(d.learners)
    .values({ tenantId: tenant.id, userId: learnerUser.id, parentId: parent.id, name: "SG07 Learner", gradeLevel: "4" })
    .returning();
  await db.insert(d.learnerTeachers).values({
    tenantId: tenant.id,
    learnerId: learner.id,
    teacherEmail: `sg07-t-${RUN}@test.local`,
    teacherUserId: teacher.id,
    invitedBy: parent.id,
    status: "ACCEPTED",
  });
  fx = { tenantId: tenant.id, teacherId: teacher.id, learnerId: learner.id };
}

after(async () => {
  if (!db) return;
  const d = (await import("@aivo/db")) as any;
  const { eq } = await import("drizzle-orm");
  await db.delete(d.lessonSessions).where(eq(d.lessonSessions.tenantId, fx.tenantId));
  await db.delete(d.weeklyPlans).where(eq(d.weeklyPlans.tenantId, fx.tenantId));
  await db.delete(d.learnerTeachers).where(eq(d.learnerTeachers.tenantId, fx.tenantId));
  await db.delete(d.learners).where(eq(d.learners.tenantId, fx.tenantId));
  await db.delete(d.users).where(eq(d.users.tenantId, fx.tenantId));
  await db.delete(d.tenants).where(eq(d.tenants.id, fx.tenantId));
  await closeDbFn(db);
});

test("SG07 (Postgres): a revised plan re-reads the learner's persisted evidence by objective identity", { skip: SKIP }, async () => {
  await boot();
  const d = (await import("@aivo/db")) as any;
  const { eq } = await import("drizzle-orm");
  const { fetchActiveWeeklyPlan, fetchWeeklyObjectiveEvidence } = await import("../src/services/weekly-plan-target.js");

  // Revision 1, written the way family-svc writes it.
  const rev1 = assignWeeklyObjectiveIds([{ text: A }, { text: B }, { text: C }], null, 1);
  const [row] = await db
    .insert(d.weeklyPlans)
    .values({
      tenantId: fx.tenantId,
      createdBy: fx.teacherId,
      scopeType: "LEARNER",
      scopeId: fx.learnerId,
      subject: "math",
      weekStart: isoDay(-2),
      weekEnd: isoDay(4),
      objectives: rev1,
      state: "READY",
      revision: 1,
    })
    .returning();

  const served1 = await fetchActiveWeeklyPlan(db, fx.learnerId, "math", isoDay(0));
  assert.equal(served1?.id, row.id);
  assert.deepEqual(served1!.objectives.map((o) => o.id), rev1.map((o) => o.id), "the resolver carries the stable ids");

  // The learner completes the first objective (A): persist what the lesson
  // shell persists for the objective the resolver selected.
  const first = selectWeeklyObjective(served1!, new Set());
  assert.equal(first.text, A);
  const complete = async (plan: ActiveWeeklyPlan, selected: ReturnType<typeof selectWeeklyObjective>, status = "COMPLETED") =>
    db.insert(d.lessonSessions).values({
      tenantId: fx.tenantId,
      learnerId: fx.learnerId,
      tutorSku: "math-tutor",
      subject: "math",
      status,
      curriculumProvenance: {
        weeklyPlan: {
          id: plan.id,
          revision: plan.revision,
          objectiveIndex: selected.index,
          ...weeklyPlanEvidenceBinding(selected),
          objectiveText: selected.text,
        },
      },
    });
  await complete(served1!, first);
  await complete(served1!, first); // the same lesson reloaded/finished twice
  await complete(served1!, selectWeeklyObjective(served1!, new Set([0])), "IN_PROGRESS"); // B started, not finished

  const e1 = await fetchWeeklyObjectiveEvidence(db, fx.learnerId, served1!);
  assert.deepEqual([...e1.completed], [0]);
  assert.deepEqual([...e1.completedObjectiveIds], [rev1[0]!.id]);

  // The teacher corrects the plan under the SAME plan id: a new objective
  // takes position 0, A moves to position 2, B is reworded in place.
  const reworded = "Subtract fractions and mixed numbers";
  const inserted = "Recognise equivalent fractions";
  const rev2 = assignWeeklyObjectiveIds(
    [{ text: inserted }, { id: rev1[1]!.id, text: reworded }, { text: A }, { text: C }],
    rev1,
    2,
  );
  await db.update(d.weeklyPlans).set({ objectives: rev2, revision: 2 }).where(eq(d.weeklyPlans.id, row.id));

  const served2 = await fetchActiveWeeklyPlan(db, fx.learnerId, "math", isoDay(0));
  assert.equal(served2?.revision, 2);
  const e2 = await fetchWeeklyObjectiveEvidence(db, fx.learnerId, served2!);
  // A's completion followed A to position 2; nothing was inherited by the
  // new objective at position 0 or by the reworded one at position 1.
  assert.deepEqual([...e2.completed], [2]);
  assert.deepEqual([...e2.completedObjectiveIds], [rev1[0]!.id]);
  assert.equal(e2.historical, 0);
  const next = selectWeeklyObjective(served2!, e2.completed, e2.deferred);
  assert.equal(next.text, inserted, "the new objective at the old position is served, not skipped");
  assert.equal(next.index, 0);
  assert.notEqual(next.planObjectiveId, rev1[0]!.id);

  // The bare-id call reads the current row and reaches the same answer.
  const byId = await fetchWeeklyObjectiveEvidence(db, fx.learnerId, row.id);
  assert.deepEqual([...byId.completed], [2]);

  // A is then replaced outright: its completion becomes history and the
  // replacement is open. The evidence row itself is untouched.
  const rev3 = assignWeeklyObjectiveIds(
    [{ text: inserted }, { text: reworded }, { text: "Add fractions with unlike denominators" }, { text: C }],
    rev2,
    3,
  );
  assert.notEqual(rev3[2]!.id, rev1[0]!.id);
  await db.update(d.weeklyPlans).set({ objectives: rev3, revision: 3 }).where(eq(d.weeklyPlans.id, row.id));
  const served3 = await fetchActiveWeeklyPlan(db, fx.learnerId, "math", isoDay(0));
  const e3 = await fetchWeeklyObjectiveEvidence(db, fx.learnerId, served3!);
  assert.deepEqual([...e3.completed], []);
  assert.equal(e3.historical, 2, "both completed sessions are retained as history");
  const kept = await db
    .select({ prov: d.lessonSessions.curriculumProvenance })
    .from(d.lessonSessions)
    .where(eq(d.lessonSessions.learnerId, fx.learnerId));
  assert.equal(
    kept.filter((k: any) => k.prov?.weeklyPlan?.revision === 1 && k.prov?.weeklyPlan?.planObjectiveId === rev1[0]!.id).length,
    2,
    "historical evidence still names the revision and objective it was earned for",
  );
});

test("SG07 (Postgres): evidence persisted before objective ids existed follows the wording, not the position", { skip: SKIP }, async () => {
  await boot();
  const d = (await import("@aivo/db")) as any;
  const { eq } = await import("drizzle-orm");
  const { fetchWeeklyObjectiveEvidence, normalizeWeeklyPlan } = await import("../src/services/weekly-plan-target.js");

  // A pre-0394 plan (no ids) at revision 2, and the block the lesson shell
  // wrote back then: plan, revision, position, wording.
  const [row] = await db
    .insert(d.weeklyPlans)
    .values({
      tenantId: fx.tenantId,
      createdBy: fx.teacherId,
      scopeType: "LEARNER",
      scopeId: fx.learnerId,
      subject: "science",
      weekStart: isoDay(-2),
      weekEnd: isoDay(4),
      objectives: [
        { orderIndex: 0, text: "Plant life cycles" },
        { orderIndex: 1, text: "Food chains" },
      ],
      state: "READY",
      revision: 2,
    })
    .returning();
  await db.insert(d.lessonSessions).values({
    tenantId: fx.tenantId,
    learnerId: fx.learnerId,
    tutorSku: "science-tutor",
    subject: "science",
    status: "COMPLETED",
    curriculumProvenance: {
      weeklyPlan: { id: row.id, revision: 2, objectiveIndex: 0, objectiveId: null, objectiveText: "Plant life cycles" },
    },
  });
  const before = await fetchWeeklyObjectiveEvidence(db, fx.learnerId, normalizeWeeklyPlan(row));
  assert.deepEqual([...before.completed], [0]);

  // The correction swaps position 0 for something else and moves the old one.
  const rev3 = assignWeeklyObjectiveIds(
    [{ text: "States of matter" }, { text: "Food chains" }, { text: "Plant life cycles" }],
    row.objectives,
    3,
  );
  const [updated] = await db
    .update(d.weeklyPlans)
    .set({ objectives: rev3, revision: 3 })
    .where(eq(d.weeklyPlans.id, row.id))
    .returning();
  const after = await fetchWeeklyObjectiveEvidence(db, fx.learnerId, normalizeWeeklyPlan(updated));
  assert.deepEqual([...after.completed], [2], "credited where the same wording now sits");
  assert.equal(selectWeeklyObjective(normalizeWeeklyPlan(updated), after.completed, after.deferred).text, "States of matter");
});
