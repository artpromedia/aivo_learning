/**
 * LS4 choice-shuffle/v1 — DB-backed route tests.
 *
 * Proves against a real Postgres that prepare stores keyed choices in a
 * per-serve seeded order, that the answer route grades the stored (shuffled)
 * key, that a resumed session keeps its order, and that an always-first
 * tapping strategy no longer scores well.
 *
 * Skipped when DATABASE_URL is unset (CI runs these in the DB-backed job).
 */
process.env.LESSON_CHOICE_SHUFFLE = "on";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { signJWT, initKeys } from "@aivo/security";
import { correctAnswerFor, type Step } from "@aivo/lesson-shell";

import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

let app: any;
let db: any;
let closeDb: any;

async function boot() {
  const { initKeys: init } = await import("@aivo/security");
  await init();
  const dbmod = await import("@aivo/db");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
}

interface Family {
  tenantId: string;
  learnerId: string;
  parentToken: string;
}

/** Seed a family with an approved brain, completed baseline and (optionally) a premium subscription. */
async function seedFamily(
  opts: { brain?: "approved" | "pending" | "none"; baseline?: boolean; plan?: "premium" | "free" } = {},
): Promise<Family> {
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions } = await import("@aivo/db");
  const brain = opts.brain ?? "approved";
  const baseline = opts.baseline ?? true;
  const plan = opts.plan ?? "premium";
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;

  const [t] = await db.insert(tenants).values({ name: `shell-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Shell Parent", email: `shell-p-${stamp}@test.local`, role: "PARENT" } as any)
    .returning();
  const [child] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Maya Shell", email: `shell-l-${stamp}@test.local`, role: "LEARNER" } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Maya Shell", gradeLevel: "3" } as any)
    .returning();

  if (brain !== "none") {
    await db.insert(brainStates).values({
      tenantId: t.id,
      learnerId: learner.id,
      masteryLevels: { math: 0.62 },
      functioningLevelProfile: { level: "STANDARD" },
      activeAccommodations: [],
      curriculumAlignment: { grade_band: "3" },
      approvalStatus: brain === "approved" ? "approved" : "pending_parent_review",
      version: 1,
    } as any);
  }
  if (baseline) {
    await db.insert(learnerProfiles).values({
      learnerId: learner.id,
      tenantId: t.id,
      thetaPlacement: 0.1,
      subjectThetas: { math: 0.1 },
    } as any);
  }
  if (plan === "premium") {
    await db.insert(subscriptions).values({
      tenantId: t.id,
      userId: parent.id,
      plan: "premium",
      stripeStatus: "active",
      currentPeriodEnd: new Date(Date.now() + 30 * 24 * 3600 * 1000),
    } as any);
  }

  const parentToken = await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" });
  return { tenantId: t.id, learnerId: learner.id, parentToken };
}

async function prepare(fam: Family, body: Record<string, unknown> = {}) {
  const res = await app.inject({
    method: "POST",
    url: "/api/learning/lesson-shell/prepare",
    headers: { authorization: `Bearer ${fam.parentToken}` },
    payload: { learnerId: fam.learnerId, tutorSlug: "nova", ...body },
  });
  return { status: res.statusCode, body: res.json() };
}

async function answer(fam: Family, sessionId: string, payload: Record<string, unknown>) {
  const res = await app.inject({
    method: "POST",
    url: `/api/learning/lesson-shell/${sessionId}/answer`,
    headers: { authorization: `Bearer ${fam.parentToken}` },
    payload,
  });
  return { status: res.statusCode, body: res.json() };
}

/**
 * The STORED (keyed) lesson. The wire lesson a client receives is projected
 * through `projectLessonForClient` (A06): no `choices[].correct`, no
 * `answer`, so a correct response can only be derived from the row.
 */
async function storedLesson(sessionId: string): Promise<any> {
  const { lessonSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
  return (row.sessionData as any).lessonShell.lesson;
}

/** Answer every remaining step correctly until the lesson completes. */
async function playThrough(fam: Family, sessionId: string, fromIndex: number) {
  const lesson = await storedLesson(sessionId);
  for (let i = fromIndex; i < lesson.steps.length; i++) {
    const step = lesson.steps[i];
    const payload = responseFor(step);
    const { status, body } = await answer(fam, sessionId, {
      stepId: step.id,
      response: payload,
      hintsUsed: 0,
      inputMode: "tap",
      clientEventId: `play-${sessionId}-${step.id}`,
    });
    assert.equal(status, 200, `answer ${step.id} -> ${JSON.stringify(body)}`);
    if (body.completed) return body;
  }
  assert.fail("lesson never completed");
}

/**
 * A correct answer, from the shell's OWN inverse of its scoring rules, for a
 * STORED step (on a projected wire step it degrades to a guess).
 *
 * This used to be a local approximation that knew nothing about
 * scene-backed steps or `move`: a scene step fell through to
 * `{ acknowledged: true }`, which the answer route rejects, surfacing as an
 * unexplained 409 step_out_of_order several steps later. Deriving it from
 * `@aivo/lesson-shell` means a new step kind cannot silently degrade this
 * suite into submitting empty responses.
 */
function responseFor(step: any): Record<string, unknown> {
  return correctAnswerFor(step as Step) as Record<string, unknown>;
}

before(async () => {
  if (SKIP) return;
  await boot();
});
after(async () => {
  if (SKIP) return;
  await app?.close?.();
  if (db && closeDb) await closeDb(db);
});

const keyedSteps = (lesson: any) =>
  lesson.steps.filter((s: any) => ["mcq", "guided", "exit", "game"].includes(s.kind) && (s.choices ?? []).some((c: any) => c.correct === true));

test("ls4: prepare stores a per-serve shuffled order and never sends the key", { skip: SKIP }, async () => {
  const orders = new Set<string>();
  let receipts = 0;
  for (let i = 0; i < 6; i++) {
    const fam = await seedFamily();
    const prep = await prepare(fam);
    assert.equal(prep.body.status, "ready", JSON.stringify(prep.body));
    assert.ok(!JSON.stringify(prep.body.lesson).includes('"correct":true'), "wire lesson carries no key");
    const { lessonSessions } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, prep.body.sessionId));
    const shell = (row.sessionData as any).lessonShell;
    assert.equal(shell.choiceShuffle?.version, "choice-shuffle/v1");
    if (shell.choiceShuffle?.attempt) receipts += 1;
    orders.add(keyedSteps(shell.lesson).map((s: any) => s.choices.map((c: any) => c.t).join("|")).join("/"));
    // The wire lists the stored order.
    for (const stored of keyedSteps(shell.lesson)) {
      const wire = prep.body.lesson.steps.find((s: any) => s.id === stored.id);
      assert.deepEqual(wire.choices.map((c: any) => c.t), stored.choices.map((c: any) => c.t));
    }
  }
  assert.equal(receipts, 6);
  assert.ok(orders.size > 1, "different serves get different orders");
});

test("ls4: the answer route grades the stored key and a resume keeps the order", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const prep = await prepare(fam);
  const sessionId = prep.body.sessionId;
  const before = await storedLesson(sessionId);
  const first = keyedSteps(before)[0];
  assert.ok(first, "the lesson has a keyed step");
  // Play up to the keyed step, then answer it with the stored key.
  const idx = before.steps.findIndex((s: any) => s.id === first.id);
  for (let i = 0; i < idx; i++) {
    const step = before.steps[i];
    const r = await answer(fam, sessionId, { stepId: step.id, response: responseFor(step), hintsUsed: 0, inputMode: "tap", clientEventId: `pre-${i}` });
    assert.equal(r.status, 200, JSON.stringify(r.body));
  }
  const key = first.choices.findIndex((c: any) => c.correct === true);
  const r = await answer(fam, sessionId, { stepId: first.id, response: { choiceIndex: key }, hintsUsed: 0, inputMode: "tap", clientEventId: "key" });
  assert.equal(r.body.result, "correct", JSON.stringify(r.body));

  const pause = await app.inject({ method: "POST", url: `/api/learning/lesson-shell/${sessionId}/pause`, headers: { authorization: `Bearer ${fam.parentToken}` }, payload: {} });
  assert.equal(pause.statusCode, 200);
  const after = await storedLesson(sessionId);
  assert.deepEqual(keyedSteps(after).map((s: any) => s.choices), keyedSteps(before).map((s: any) => s.choices));
});

test("ls4: an always-first bot scores about 1/n on first tries", { skip: SKIP }, async () => {
  let sets = 0;
  let first = 0;
  let expected = 0;
  for (let i = 0; i < 12; i++) {
    const fam = await seedFamily();
    const prep = await prepare(fam);
    for (const step of keyedSteps(await storedLesson(prep.body.sessionId))) {
      sets += 1;
      expected += 1 / step.choices.length;
      if (step.choices[0].correct === true) first += 1;
    }
  }
  assert.ok(sets >= 24, `keyed sets served: ${sets}`);
  // 87% before the shuffle; chance is about 1/n.
  assert.ok(first / sets < expected / sets + 0.25, `first-option share ${first}/${sets}, chance ${(expected / sets).toFixed(2)}`);
});
