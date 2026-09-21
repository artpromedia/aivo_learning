/**
 * A06 — the answer key never leaves the server.
 *
 * Proves through the REAL prepare / answer / resume / GET routes against a
 * real Postgres (same harness as lesson-shell.test.ts):
 *   1. the lesson a learner client receives on prepare, resume, GET and the
 *      session list (`/api/learning/sessions?learnerId=`) carries no
 *      `correct` / `answer` / `masteryDelta` outside scene blocks, while the
 *      stored row (sessionData.lessonShell.lesson) still holds every key;
 *   2. the server grades from the stored copy: the stored key scores
 *      "correct", the best guess a client can derive from the wire lesson
 *      scores "incorrect" and moves mastery by exactly nothing;
 *   3. `reveal` is null on a correct verdict and on wrong #1, and on wrong #2
 *      (solve-together) it is exactly `revealFor(storedStep)`;
 *   4. a failed Show check triggers the reteach branch, and the
 *      `replacementSteps` it returns carry no keys while the stored lesson
 *      keeps them (the re-check still grades);
 *   5. an idempotent replay of the solve-together answer still carries the
 *      reveal; a replay of a correct answer never does.
 *
 * Skipped when DATABASE_URL is unset (CI runs these in the DB-backed job).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { signJWT } from "@aivo/security";
import { correctAnswerFor, revealFor, type Lesson, type Step } from "@aivo/lesson-shell";

const SKIP = !process.env.DATABASE_URL;

let app: any;
let db: any;
let closeDb: any;

async function boot() {
  const { initKeys } = await import("@aivo/security");
  await initKeys();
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
  /** The learner's OWN token — the least-privileged caller every read must stay keyless for. */
  learnerToken: string;
}

/** Seed a family with an approved brain, completed baseline and a premium plan. */
async function seedFamily(): Promise<Family> {
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;

  const [t] = await db.insert(tenants).values({ name: `keys-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Keys Parent", email: `keys-p-${stamp}@test.local`, role: "PARENT" } as any)
    .returning();
  const [child] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Ivy Keys", email: `keys-l-${stamp}@test.local`, role: "LEARNER" } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Ivy Keys", gradeLevel: "3" } as any)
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
  await db.insert(subscriptions).values({
    tenantId: t.id,
    userId: parent.id,
    plan: "premium",
    stripeStatus: "active",
    currentPeriodEnd: new Date(Date.now() + 30 * 24 * 3600 * 1000),
  } as any);

  const parentToken = await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" });
  const learnerToken = await signJWT({ sub: child.id, tenantId: t.id, role: "LEARNER" });
  return { tenantId: t.id, learnerId: learner.id, parentToken, learnerToken };
}

async function listSessions(fam: Family, token: string) {
  const res = await app.inject({
    method: "GET",
    url: `/api/learning/sessions?learnerId=${encodeURIComponent(fam.learnerId)}`,
    headers: { authorization: `Bearer ${token}` },
  });
  return { status: res.statusCode, body: res.json() as Array<Record<string, any>> };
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

async function getSession(fam: Family, sessionId: string) {
  const res = await app.inject({
    method: "GET",
    url: `/api/learning/lesson-shell/${sessionId}`,
    headers: { authorization: `Bearer ${fam.parentToken}` },
  });
  return { status: res.statusCode, body: res.json() };
}

async function answer(
  fam: Family,
  sessionId: string,
  step: Pick<Step, "id">,
  response: Record<string, unknown>,
  clientEventId: string,
  hintsUsed = 0,
) {
  const res = await app.inject({
    method: "POST",
    url: `/api/learning/lesson-shell/${sessionId}/answer`,
    headers: { authorization: `Bearer ${fam.parentToken}` },
    payload: { stepId: step.id, response, hintsUsed, inputMode: "tap", clientEventId },
  });
  return { status: res.statusCode, body: res.json() };
}

/** The STORED (keyed) lesson + cursor — the copy the answer route grades from. */
async function storedShell(sessionId: string): Promise<{ lesson: Lesson; stepIndex: number }> {
  const { lessonSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
  const shell = (row.sessionData as any).lessonShell;
  return { lesson: shell.lesson as Lesson, stepIndex: shell.state.stepIndex as number };
}

async function storedLesson(sessionId: string): Promise<Lesson> {
  return (await storedShell(sessionId)).lesson;
}

/** From the stored cursor, answer every step before the first matching `until` correctly; returns that step. */
async function advanceTo(fam: Family, sessionId: string, tag: string, until: (s: Step) => boolean): Promise<Step> {
  const { lesson, stepIndex } = await storedShell(sessionId);
  for (const step of lesson.steps.slice(stepIndex)) {
    if (until(step)) return step;
    const r = await answer(fam, sessionId, step, correctAnswerFor(step) as Record<string, unknown>, `${tag}-${step.id}`);
    assert.equal(r.status, 200, `advance ${step.id} -> ${JSON.stringify(r.body)}`);
    assert.equal(r.body.advance, true, `advance ${step.id} must advance`);
  }
  assert.fail("no stored step matched from the cursor");
}

const SERVER_HELD_KEYS = new Set(["correct", "answer", "masteryDelta"]);

/**
 * Every path ("steps[4].choices[1].correct") at which a server-held key
 * appears, ignoring scene blocks (scene.answer is the documented Stage
 * exception; see answer-key.ts).
 */
function keyLeaks(value: unknown, path = ""): string[] {
  if (Array.isArray(value)) return value.flatMap((v, i) => keyLeaks(v, `${path}[${i}]`));
  if (!value || typeof value !== "object") return [];
  return Object.entries(value as Record<string, unknown>).flatMap(([k, v]) => {
    if (k === "scene") return [];
    const here = path ? `${path}.${k}` : k;
    return SERVER_HELD_KEYS.has(k) ? [here, ...keyLeaks(v, here)] : keyLeaks(v, here);
  });
}

/** A choice index the stored step marks wrong (the first one). */
function wrongChoiceOf(step: Step): number {
  const idx = (step.choices ?? []).findIndex((c) => !c.correct);
  assert.ok(idx >= 0, `${step.id} has no wrong choice`);
  return idx;
}

const gradedChoiceStep = (s: Step) =>
  (s.kind === "mcq" || s.kind === "guided") && Boolean(s.choices?.some((c) => c.correct)) && s.hints.length >= 2;
const checkChoiceStep = (s: Step) =>
  s.kind === "mcq" && Boolean(s.isCheck) && Boolean(s.choices?.some((c) => c.correct));

before(async () => {
  if (SKIP) return;
  await boot();
});
after(async () => {
  if (SKIP) return;
  await app?.close?.();
  if (db && closeDb) await closeDb(db);
});

test("prepare, resume and GET serve a keyless lesson while the stored row keeps every key", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const prep = await prepare(fam);
  assert.equal(prep.body.status, "ready", JSON.stringify(prep.body));
  const sessionId = prep.body.sessionId as string;

  const stored = await storedLesson(sessionId);
  const storedLeaks = keyLeaks(stored);
  assert.ok(storedLeaks.some((p) => /choices\[\d+\]\.correct$/.test(p)), "stored lesson keeps choice keys");
  assert.ok(storedLeaks.some((p) => /\.masteryDelta$/.test(p)), "stored lesson keeps step weights");

  assert.deepEqual(keyLeaks(prep.body.lesson), [], "prepare wire lesson");
  assert.equal(prep.body.lesson.steps.length, stored.steps.length, "projection keeps every step");
  assert.deepEqual(prep.body.lesson.steps.map((s: Step) => s.id), stored.steps.map((s) => s.id));
  // Scaffolds are not keys: the ladder still has hints to reveal.
  assert.ok(prep.body.lesson.steps.some((s: Step) => s.hints.length > 0), "hints survive the projection");

  const got = await getSession(fam, sessionId);
  assert.equal(got.status, 200);
  assert.deepEqual(keyLeaks(got.body.lesson), [], "GET wire lesson");

  // Move the cursor past the welcome step so the session is resumable, then
  // resume through the deep-link path.
  await advanceTo(fam, sessionId, "wire", (s) => s.kind === "mcq");
  const pause = await app.inject({
    method: "POST",
    url: `/api/learning/lesson-shell/${sessionId}/pause`,
    headers: { authorization: `Bearer ${fam.parentToken}` },
    payload: {},
  });
  assert.equal(pause.statusCode, 200);
  const resumed = await prepare(fam, { resumeSessionId: sessionId });
  assert.equal(resumed.body.status, "ready", JSON.stringify(resumed.body));
  assert.equal(resumed.body.sessionId, sessionId);
  assert.deepEqual(keyLeaks(resumed.body.lesson), [], "resume wire lesson");

  // The stored copy is untouched by serving it.
  assert.deepEqual(keyLeaks(await storedLesson(sessionId)), storedLeaks);
});

test("the session list serves the shell lesson keyless to the learner's own token; the stored row keeps every key", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const prep = await prepare(fam);
  assert.equal(prep.body.status, "ready", JSON.stringify(prep.body));
  const sessionId = prep.body.sessionId as string;

  const stored = await storedLesson(sessionId);
  const storedLeaks = keyLeaks(stored);
  assert.ok(storedLeaks.length > 0, "stored lesson is keyed");

  // The learner's own token is the caller the key must never reach; the
  // parent token is what the adult session views actually use.
  for (const [who, token] of [["learner", fam.learnerToken], ["parent", fam.parentToken]] as const) {
    const list = await listSessions(fam, token);
    assert.equal(list.status, 200, `${who}: ${JSON.stringify(list.body)}`);
    const row = list.body.find((r) => r.id === sessionId);
    assert.ok(row, `${who}: the prepared session is listed`);
    assert.deepEqual(keyLeaks(row.sessionData), [], `${who}: listed sessionData carries no keys`);
    // A projection, not a truncation: the shell blob (script + cursor state)
    // is still there for the views that read it.
    const listed = row.sessionData?.lessonShell?.lesson as Lesson | undefined;
    assert.ok(listed, `${who}: the shell lesson is still listed`);
    assert.deepEqual(listed.steps.map((s) => s.id), stored.steps.map((s) => s.id));
    assert.ok(row.sessionData.lessonShell.state, `${who}: durable shell state survives the projection`);
  }

  assert.deepEqual(keyLeaks(await storedLesson(sessionId)), storedLeaks, "listing does not touch the stored row");
});

test("the server grades from the stored key; a wire-derived guess earns nothing", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const prep = await prepare(fam);
  assert.equal(prep.body.status, "ready", JSON.stringify(prep.body));
  const sessionId = prep.body.sessionId as string;
  const wire = prep.body.lesson as Lesson;

  // The stored key scores full credit.
  const first = await advanceTo(fam, sessionId, "key", gradedChoiceStep);
  const right = await answer(fam, sessionId, first, correctAnswerFor(first) as Record<string, unknown>, "key-right");
  assert.equal(right.body.result, "correct", JSON.stringify(right.body));
  assert.ok(right.body.masteryDelta > 0);
  const masteryAfterRight = right.body.masteryEst as number;

  // The best a client can do from the wire is guess; here the guess is wrong.
  const target = await advanceTo(fam, sessionId, "key", gradedChoiceStep);
  assert.notEqual(target.id, first.id);
  const wireStep = wire.steps.find((s) => s.id === target.id)!;
  assert.equal(wireStep.choices!.every((c) => c.correct === undefined), true, "wire step carries no key");
  const guess = correctAnswerFor(wireStep) as Record<string, unknown>;
  assert.notDeepEqual(guess, correctAnswerFor(target), "the wire-derived guess differs from the stored key");

  const guessed = await answer(fam, sessionId, target, guess, "key-guess");
  assert.equal(guessed.body.result, "incorrect", JSON.stringify(guessed.body));
  assert.equal(guessed.body.masteryDelta, 0);
  assert.equal(guessed.body.masteryEst, masteryAfterRight, "a wrong guess moves mastery by nothing");
  assert.equal(guessed.body.advance, false);
});

test("reveal: null on correct and wrong #1, exactly revealFor(storedStep) on solve-together; replays match", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const prep = await prepare(fam);
  assert.equal(prep.body.status, "ready", JSON.stringify(prep.body));
  const sessionId = prep.body.sessionId as string;
  const wire = prep.body.lesson as Lesson;

  const first = await advanceTo(fam, sessionId, "rev", gradedChoiceStep);
  const right = await answer(fam, sessionId, first, correctAnswerFor(first) as Record<string, unknown>, "rev-right");
  assert.equal(right.body.result, "correct");
  assert.equal(right.body.reveal, null, "a correct verdict reveals nothing");

  const target = await advanceTo(fam, sessionId, "rev", gradedChoiceStep);
  assert.notEqual(target.id, first.id);
  const wrong = { choiceIndex: wrongChoiceOf(target) };
  assert.equal(revealFor(wire.steps.find((s) => s.id === target.id)!), null, "the wire step has nothing to reveal");
  const expected = revealFor(target);
  assert.ok(expected && expected.choiceIndexes && expected.choiceIndexes.length > 0, "the stored step has a reveal");

  const miss1 = await answer(fam, sessionId, target, wrong, "rev-miss-1");
  assert.equal(miss1.body.result, "incorrect");
  assert.ok(miss1.body.revealHint, "wrong #1 auto-reveals hint 1");
  assert.equal(miss1.body.reveal, null, "wrong #1 reveals no answer");

  const miss2 = await answer(fam, sessionId, target, wrong, "rev-miss-2", 1);
  assert.equal(miss2.body.result, "support");
  assert.deepEqual(miss2.body.reveal, expected, "solve-together reveals the stored key, renderer-shaped");
  assert.ok(miss2.body.masteryDelta > 0, "quarter credit");

  // Offline retry of the solve-together answer: same verdict, same reveal.
  const replaySupport = await answer(fam, sessionId, target, wrong, "rev-miss-2", 1);
  assert.equal(replaySupport.status, 200);
  assert.equal(replaySupport.body.result, "support");
  assert.deepEqual(replaySupport.body.reveal, expected, "the replay still carries the reveal");
  assert.equal(replaySupport.body.stars, miss2.body.stars, "replay awards nothing twice");

  // Offline retry of the earlier correct answer (cursor has moved on): its
  // own verdict, never a reveal.
  const replayRight = await answer(fam, sessionId, first, correctAnswerFor(first) as Record<string, unknown>, "rev-right");
  assert.equal(replayRight.status, 200);
  assert.equal(replayRight.body.result, "correct");
  assert.equal(replayRight.body.reveal, null, "a correct replay never reveals");
});

test("a failed Show check reteaches with keyless replacementSteps; the stored copy still grades the re-check", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const prep = await prepare(fam);
  assert.equal(prep.body.status, "ready", JSON.stringify(prep.body));
  const sessionId = prep.body.sessionId as string;

  const check = await advanceTo(fam, sessionId, "rt", checkChoiceStep);
  const wrong = { choiceIndex: wrongChoiceOf(check) };
  const miss1 = await answer(fam, sessionId, check, wrong, "rt-miss-1");
  assert.equal(miss1.body.result, "incorrect");
  const miss2 = await answer(fam, sessionId, check, wrong, "rt-miss-2", 1);
  assert.equal(miss2.body.result, "support", JSON.stringify(miss2.body));
  assert.deepEqual(miss2.body.reveal, revealFor(check));

  const replacement = miss2.body.replacementSteps as Step[] | null;
  assert.ok(Array.isArray(replacement) && replacement.length > 0, "a failed check produces the reteach branch");
  const recheckId = `${check.id}~recheck`;
  assert.ok(replacement.some((s) => s.id === recheckId), "the branch re-checks the same objective");
  assert.deepEqual(keyLeaks(replacement), [], "replacementSteps carry no keys");

  // The stored lesson now holds the branch WITH its keys, so the re-check
  // grades from the server copy like every other step.
  const stored = await storedLesson(sessionId);
  const storedRecheck = stored.steps.find((s) => s.id === recheckId);
  assert.ok(storedRecheck?.choices?.some((c) => c.correct), "stored re-check keeps its key");
  const recheck = await advanceTo(fam, sessionId, "rt", (s) => s.id === recheckId);
  const passed = await answer(fam, sessionId, recheck, correctAnswerFor(storedRecheck!) as Record<string, unknown>, "rt-recheck");
  assert.equal(passed.body.result, "correct", JSON.stringify(passed.body));
  assert.equal(passed.body.reveal, null);
});
