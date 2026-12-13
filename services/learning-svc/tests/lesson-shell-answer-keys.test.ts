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
import { P5_SCIENCE_SCENES, P7_SCENES } from "../../../packages/content-pack/src/scenes/index.js";
import { signJWT } from "@aivo/security";
import { TUTOR_KEY_TO_SKU, type TutorKey } from "@aivo/billing-entitlements";
import {
  SCENE_SERVER_HELD_ANSWER_FIELDS,
  correctAnswerFor,
  correctSceneResponse,
  evaluateSceneAnswer,
  getTemplatesForTutor,
  projectSceneForClient,
  revealFor,
  scoredAnswerTokens,
  normalizeTeachingAnswerToken,
  effectiveScaffolds,
  sceneKeyPaths,
  stepCopyPaths,
  type ClientLesson,
  type ClientStep,
  type Lesson,
  type SceneAnswer,
  type SceneResponse,
  type SceneSpec,
  type Step,
} from "@aivo/lesson-shell";

import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { authoredSkillsToMaster, masteryEvidenceRows } from "./helpers/authored-walk.js";
const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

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

/**
 * Seed a family with an approved brain, completed baseline and a premium
 * plan. `mastery`/`theta` steer the adaptation band (default on_grade); the
 * band decides which authored templates are exact matches for selection.
 */
async function seedFamily(opts: { mastery?: number; theta?: number; accommodations?: string[]; grade?: string } = {}): Promise<Family> {
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const mastery = opts.mastery ?? 0.62;
  const theta = opts.theta ?? 0.1;
  const grade = opts.grade ?? "3";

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
    .values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Ivy Keys", gradeLevel: grade } as any)
    .returning();

  await db.insert(brainStates).values({
    tenantId: t.id,
    learnerId: learner.id,
    masteryLevels: { math: mastery },
    functioningLevelProfile: { level: "STANDARD" },
    activeAccommodations: opts.accommodations ?? [],
    curriculumAlignment: { grade_band: grade },
    approvalStatus: "approved",
    version: 1,
  } as any);
  await db.insert(learnerProfiles).values({
    learnerId: learner.id,
    tenantId: t.id,
    thetaPlacement: theta,
    subjectThetas: { math: theta },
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
async function storedShell(sessionId: string): Promise<{ lesson: Lesson; stepIndex: number; masteryEst: number }> {
  const { lessonSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
  const shell = (row.sessionData as any).lessonShell;
  return {
    lesson: shell.lesson as Lesson,
    stepIndex: shell.state.stepIndex as number,
    masteryEst: shell.state.masteryEst as number,
  };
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
 * appears. Scene blocks are NOT exempt (C03): inside a scene the kind-aware
 * scanner from `@aivo/content-pack/scene-client` names the scoring fields
 * (`answer.correct` / `answer.target` for count / `answer.tolerance` /
 * `answer.expected` / `bandActivity.missing`) and leaves the visible
 * stimulus (options, echo pattern, range target, board) alone.
 */
function keyLeaks(value: unknown, path = ""): string[] {
  const stepLevel = (v: unknown, p: string): string[] => {
    if (Array.isArray(v)) return v.flatMap((x, i) => stepLevel(x, `${p}[${i}]`));
    if (!v || typeof v !== "object") return [];
    return Object.entries(v as Record<string, unknown>).flatMap(([k, x]) => {
      if (k === "scene") return []; // scanned below, kind-aware
      const here = p ? `${p}.${k}` : k;
      return SERVER_HELD_KEYS.has(k) ? [here, ...stepLevel(x, here)] : stepLevel(x, here);
    });
  };
  // C03 fix-3: the copy channels are scanned too — a step's feedbackRight /
  // anotherWay / hints and a scene's win / nudge / another never precede the
  // answer (they arrive on the verdict or through the server ladder).
  return [...stepLevel(value, path), ...stepCopyPaths(value, path), ...sceneKeyPaths(value, path)].filter(
    (p) => !TEACHING_PRACTICE_KEY.test(p),
  );
}

/**
 * teaching-segment/v1: a teach step's demonstration (`step.teaching.model`)
 * is unscored by contract and carries its OWN practice (guided pick, the
 * misconception check, the fresh pick after a reteach), checked by the studio
 * on the device, so those answers travel by design. Nothing in it is ever
 * sent for scoring. It is never a scored
 * answer: the generator refuses a practice answer whose label equals one
 * (`segmentConflictsWithAvoid`), and `teachingPracticeCollisions` pins that
 * same rule on the stored lesson. (A label that merely CONTAINS a scored
 * number, e.g. "1 and 5" in a make-5 lesson, is allowed by that rule.)
 */
const TEACHING_PRACTICE_KEY = /\]\.teaching\.model\./;

/** Teaching-practice answers that equal a scored answer in the same lesson (must be none). */
function teachingPracticeCollisions(lesson: Lesson): string[] {
  const scored = scoredAnswerTokens(lesson);
  const out: string[] = [];
  lesson.steps.forEach((step, i) => {
    const model = (step as { teaching?: { model?: Record<string, any> } }).teaching?.model;
    if (!model) return;
    for (const [where, task] of [["guided", model.guided], ["misconception.fresh", model.misconception?.fresh]] as const) {
      const choice = task?.choices?.[task?.correct];
      const label = typeof choice === "string" ? choice : choice?.label;
      if (typeof label !== "string") continue;
      if (scored.has(normalizeTeachingAnswerToken(label))) out.push(`steps[${i}].teaching.model.${where}: "${label}"`);
    }
  });
  return out;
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
  // This suite reads the answer keys of specific AUTHORED lessons. With
  // studio practice lessons on (the default), a learner whose objective no
  // authored lesson teaches is served an unscored practice lesson first,
  // which has no keyed scene step to inspect. Pin the authored rotation.
  process.env.AIVO_FEATURE_STUDIO_PRACTICE_LESSONS = "false";
  await boot();
});
after(async () => {
  delete process.env.AIVO_FEATURE_STUDIO_PRACTICE_LESSONS;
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
  // C03 fix-3: the scaffold LINES are server-served; the wire keeps the rung count for the ladder UI.
  assert.ok(prep.body.lesson.steps.some((s: ClientStep) => (s.hintCount ?? 0) > 0), "hint counts survive the projection");
  assert.ok(prep.body.lesson.steps.every((s: ClientStep) => !("hints" in s) && !("anotherWay" in s) && !("feedbackRight" in s)), "no scaffold copy on the wire");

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

test("handwriting turn-in projection is opt-in and kill-switchable", { skip: SKIP }, async () => {
  const flagEnv = process.env.AIVO_FEATURE_HANDWRITING_TURN_IN_V1;
  const killEnv = process.env.AIVO_KILL_HANDWRITING_TURN_IN_V1;
  try {
    delete process.env.AIVO_FEATURE_HANDWRITING_TURN_IN_V1;
    delete process.env.AIVO_KILL_HANDWRITING_TURN_IN_V1;

    const fam = await seedFamily();
    const off = await prepare(fam);
    assert.equal(off.body.status, "ready", JSON.stringify(off.body));
    assert.ok(off.body.lesson.steps.every((step: any) => !Object.hasOwn(step, "turnIn")));
    const offGet = await getSession(fam, off.body.sessionId);
    assert.equal(offGet.status, 200);
    assert.ok(offGet.body.lesson.steps.every((step: any) => !Object.hasOwn(step, "turnIn")));

    process.env.AIVO_FEATURE_HANDWRITING_TURN_IN_V1 = "true";
    const enabled = await prepare(fam, { startFresh: true });
    assert.equal(enabled.body.status, "ready", JSON.stringify(enabled.body));
    const offered = enabled.body.lesson.steps.filter((step: any) => step.workMode === "show_work");
    assert.ok(offered.length > 0, "prepared lesson includes show_work steps");
    assert.ok(offered.every((step: any) => step.turnIn?.offered === true));
    assert.ok(
      enabled.body.lesson.steps
        .filter((step: any) => step.workMode !== "show_work")
        .every((step: any) => !Object.hasOwn(step, "turnIn")),
    );
    const enabledGet = await getSession(fam, enabled.body.sessionId);
    assert.equal(enabledGet.status, 200);
    const enabledGetShowWork = enabledGet.body.lesson.steps.filter((step: any) => step.workMode === "show_work");
    assert.ok(enabledGetShowWork.length > 0, "GET lesson includes show_work steps");
    assert.ok(enabledGetShowWork.every((step: any) => step.turnIn?.offered === true));

    process.env.AIVO_KILL_HANDWRITING_TURN_IN_V1 = "true";
    const killed = await prepare(fam, { startFresh: true });
    assert.equal(killed.body.status, "ready", JSON.stringify(killed.body));
    assert.ok(killed.body.lesson.steps.every((step: any) => !Object.hasOwn(step, "turnIn")));
  } finally {
    if (flagEnv === undefined) delete process.env.AIVO_FEATURE_HANDWRITING_TURN_IN_V1;
    else process.env.AIVO_FEATURE_HANDWRITING_TURN_IN_V1 = flagEnv;
    if (killEnv === undefined) delete process.env.AIVO_KILL_HANDWRITING_TURN_IN_V1;
    else process.env.AIVO_KILL_HANDWRITING_TURN_IN_V1 = killEnv;
  }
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

  // The best a client can do from the wire is guess. Because choice-shuffle/v1
  // shuffles choices per serve, advance to a graded choice step whose shuffled
  // key is not index 0 when one exists (falling back to an explicit wrong
  // choice if every remaining step shuffled its key to index 0).
  const beforeTarget = await storedShell(sessionId);
  const nonZeroKeyStep = (s: Step) =>
    gradedChoiceStep(s) && (s.choices ?? []).findIndex((c) => c.correct) !== 0;
  const hasNonZeroKey = beforeTarget.lesson.steps.slice(beforeTarget.stepIndex).some(nonZeroKeyStep);
  const target = await advanceTo(fam, sessionId, "key", hasNonZeroKey ? nonZeroKeyStep : gradedChoiceStep);
  assert.notEqual(target.id, first.id);
  const wireStep = wire.steps.find((s) => s.id === target.id)!;
  assert.equal(wireStep.choices!.every((c) => c.correct === undefined), true, "wire step carries no key");
  const wireFallback = correctAnswerFor(wireStep) as Record<string, unknown>;
  const guess = hasNonZeroKey ? wireFallback : { choiceIndex: wrongChoiceOf(target) };
  assert.notDeepEqual(guess, correctAnswerFor(target), "the wire-derived guess differs from the stored key");
  const masteryBeforeGuess = (await storedShell(sessionId)).masteryEst;
  assert.ok(masteryBeforeGuess >= masteryAfterRight);

  const guessed = await answer(fam, sessionId, target, guess, "key-guess");
  assert.equal(guessed.body.result, "incorrect", JSON.stringify(guessed.body));
  assert.equal(guessed.body.masteryDelta, 0);
  assert.equal(guessed.body.masteryEst, masteryBeforeGuess, "a wrong guess moves mastery by nothing");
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

// ---------------------------------------------------------------------------
// C03 — scene-backed steps through the REAL routes, every scored answer kind
// ---------------------------------------------------------------------------

/**
 * Selection picks the first exact-band template not among the learner's 3
 * most recent COMPLETED sessions, so a seeded history steers prepare to the
 * authored template that carries the scene kind under test — a real prepare,
 * not an injected lesson.
 */
async function seedRecentCompleted(fam: Family, tutor: TutorKey, templateIds: string[]) {
  const { lessonSessions } = await import("@aivo/db");
  for (const [i, templateId] of templateIds.entries()) {
    const completedAt = new Date(Date.now() - (i + 1) * 3600_000);
    await db.insert(lessonSessions).values({
      tenantId: fam.tenantId,
      learnerId: fam.learnerId,
      tutorSku: TUTOR_KEY_TO_SKU[tutor],
      subject: "seeded",
      status: "COMPLETED",
      contentType: "LESSON",
      startedAt: new Date(completedAt.getTime() - 600_000),
      completedAt,
      durationSeconds: 600,
      sessionData: { lessonShell: { templateId, lesson: { skillCode: `seed-${templateId}` }, state: {} } },
    } as any);
  }
}

/**
 * skill-sequencer/4 (owner decision 2026-11-06): the band-interface routes
 * below exercise the BAND HEURISTIC, so the fixture records current mastery
 * of every skill the authored-lesson preference would pick in the learner's
 * window (tests/helpers/authored-walk.ts) — the walk then lands on an
 * unauthored target exactly as before the preference.
 */
async function masterAuthoredPreferredSkills(fam: Family, tutor: TutorKey, subject: string, grade: string) {
  const rows = masteryEvidenceRows(
    { tenantId: fam.tenantId, learnerId: fam.learnerId, tutorSku: TUTOR_KEY_TO_SKU[tutor] },
    authoredSkillsToMaster(tutor, subject, grade),
  );
  if (rows.length === 0) return;
  const { lessonSessions } = await import("@aivo/db");
  await db.insert(lessonSessions).values(rows as any);
}

interface SceneRoute {
  kind: SceneAnswer["kind"];
  tutor: TutorKey;
  band?: { mastery: number; theta: number };
  /** Brain-state accommodations (adaptation.ts ACCOMMODATION_FLAGS) for the seeded learner. */
  accommodations?: string[];
  /** Learner grade for the route (default "3") — the B23/C2 grade guard only
   *  serves templates within the learner's band group, so routes targeting
   *  K-2 content seed a K-2 learner. */
  grade?: string;
}

/** One authored path per answer kind (see the template inventory in templates/*.ts). */
const SCENE_ROUTES: SceneRoute[] = [
  { kind: "choice", tutor: "nova", grade: "K" }, // nova.stage-handoff.v1 (K-2 content: needs a K-2 learner)
  { kind: "count", tutor: "nova" }, // nova.fractions-number-line.v1 (band interface)
  // BX01: grade-3 Nova now BINDS objective-first to the 3.NF.A.1 templates,
  // outranking the recency steering — a grade-4 learner (target 4.NBT.B.4,
  // no authored lesson) keeps these routes on the band heuristic.
  { kind: "range", tutor: "nova", grade: "4" }, // nova.right-angles.v1 (band interface)
  { kind: "values", tutor: "nova", grade: "4", band: { mastery: 0.9, theta: 1.2 } }, // nova.balance-equations.v1 (above_grade)
  { kind: "placement", tutor: "spark", grade: "2" }, // spark.sink-or-float-lab.v1 (grade-2 content)
  { kind: "goal", tutor: "pixel" }, // pixel.fix-the-bug-square.v1
  { kind: "echo", tutor: "cadence", grade: "2" }, // cadence.eight-count-beat.v1 (grade-2 content)
  { kind: "none", tutor: "muse", grade: "2" }, // muse.morning-picture.v1 (K-2 content, ink, unscored)
];

/** The authored template for a route and the exact-band templates registered before it. */
function routeTemplates(route: SceneRoute, band: "on_grade" | "above_grade") {
  const templates = getTemplatesForTutor(route.tutor).filter((t) => t.difficultyBand === band);
  const index = templates.findIndex((t) => t.lesson.steps.some((s) => s.scene?.answer.kind === route.kind));
  assert.ok(index >= 0, `${route.tutor} has an authored ${band} template with a ${route.kind} scene`);
  assert.ok(index <= 3, `${route.tutor}/${route.kind}: reachable within the 3-session recency window`);
  return { target: templates[index], skip: templates.slice(0, index).map((t) => t.id) };
}

async function prepareSceneRoute(route: SceneRoute) {
  const band = route.band ? "above_grade" : "on_grade";
  const { target, skip } = routeTemplates(route, band);
  const authoredStep = target.lesson.steps.find((s) => s.scene?.answer.kind === route.kind);
  assert.ok(authoredStep?.scene, `${target.id}: authored ${route.kind} scene`);
  const fam = await seedFamily({ ...route.band, accommodations: route.accommodations, grade: route.grade });
  if (route.tutor === "nova" && route.grade === "4") await masterAuthoredPreferredSkills(fam, route.tutor, "math", route.grade);
  await seedRecentCompleted(fam, route.tutor, skip);
  const prep = await prepare(fam, { tutorSlug: route.tutor });
  assert.equal(prep.body.status, "ready", `${route.tutor}/${route.kind}: ${JSON.stringify(prep.body)}`);
  const sessionId = prep.body.sessionId as string;
  const stored = await storedLesson(sessionId);
  const storedStep = stored.steps.find((s) => s.scene?.answer.kind === route.kind);
  assert.ok(storedStep?.scene, `${route.tutor}/${route.kind}: prepare served template ${target.id} with the scene step`);
  const wire = prep.body.lesson as ClientLesson;
  const wireStep = wire.steps.find((s) => s.id === storedStep.id) as ClientStep;
  assert.ok(wireStep?.scene, "the scene step is on the wire");
  return { fam, sessionId, prep, stored, storedStep: storedStep as Step & { scene: SceneSpec }, authoredStep: authoredStep as Step & { scene: SceneSpec }, wire, wireStep };
}

/** A response a client could only build from the WIRE scene (no key), or from a self-report. */
function wireGuess(kind: SceneAnswer["kind"], wireScene: ClientStep["scene"]): SceneResponse {
  switch (kind) {
    case "choice":
    case "count":
    case "values":
      // The canonical inverse over the projected scene: the key fields are
      // absent, so the guess carries nothing the server accepts.
      return correctSceneResponse(wireScene as unknown as SceneSpec);
    case "goal":
      return { reachedGoal: true }; // the pre-C03 client self-report
    case "echo":
      return { echoed: [...(wireScene!.answer as { pattern: number[] }).pattern].reverse() };
    case "range":
      return { value: (wireScene!.answer as { target: number }).target + 1000 };
    case "placement":
      return { placements: [] };
    case "sequence":
      return { sequence: [] }; // P6: the accepted orders are server-held
    case "assignments":
      return { assignments: {} }; // P6: the accepted map is server-held
    case "assign":
      return { assigned: {} }; // P7
    case "path":
      return { path: [] }; // P7: from/to/mustVisit/maxSteps are server-held
    case "program":
      return { program: [{ op: "say", value: { bin: "/", l: 1, r: 0 } }] }; // P7: a debugging seed, never the solution
    case "none":
      return {};
  }
}

test("C03: all 41 P5 science scenes preserve their activity payload and reject wire-derived guesses", () => {
  assert.equal(P5_SCIENCE_SCENES.length, 41);
  for (const scene of P5_SCIENCE_SCENES) {
    const label = scene.sceneId;
    const wireScene = projectSceneForClient(scene);
    assert.deepEqual(wireScene.scienceActivity, scene.scienceActivity, `${label}: science payload remains on the wire`);
    assert.deepEqual(keyLeaks({ scene: wireScene }), [], `${label}: projected scene has no server-held keys`);
    for (const field of SCENE_SERVER_HELD_ANSWER_FIELDS[scene.answer.kind]) {
      assert.equal(field in wireScene.answer, false, `${label}: answer.${field} remains server-held`);
    }
    const guess = wireGuess(scene.answer.kind, wireScene);
    assert.equal(evaluateSceneAnswer(scene, guess), "incorrect", `${label}: a wire-derived guess earns no credit`);
  }
});

test("P7: registered scene keys grade correctly and projected guesses fail without a database", () => {
  const kinds = new Set(P7_SCENES.map((scene) => scene.answer.kind));
  for (const kind of ["assign", "path", "program"]) assert.ok(kinds.has(kind as SceneAnswer["kind"]), `P7_SCENES covers ${kind}`);
  for (const scene of P7_SCENES) {
    const wire = projectSceneForClient(scene);
    assert.deepEqual(sceneKeyPaths({ scene: wire }), [], scene.sceneId);
    assert.equal(evaluateSceneAnswer(scene, correctSceneResponse(scene)), "correct", scene.sceneId);
    assert.equal(evaluateSceneAnswer(scene, wireGuess(scene.answer.kind, wire)), "incorrect", scene.sceneId);
    if (scene.answer.kind === "program") {
      assert.ok(scene.answer.solution, scene.sceneId);
      assert.equal("solution" in wire.answer, false, scene.sceneId);
      assert.equal("hiddenTests" in wire.answer, false, scene.sceneId);
    }
  }
});

/** Every path at which a `reduced` option-index subset appears (ordinary steps and choice scenes). */
function reducedPaths(value: unknown, path = ""): string[] {
  if (Array.isArray(value)) return value.flatMap((v, i) => reducedPaths(v, `${path}[${i}]`));
  if (!value || typeof value !== "object") return [];
  const record = value as Record<string, unknown>;
  const found: string[] = [];
  if (Array.isArray(record.reduced)) found.push(`${path}.reduced`);
  for (const [k, v] of Object.entries(record)) found.push(...reducedPaths(v, path ? `${path}.${k}` : k));
  return found;
}

test("C03: reduced-choice subsets travel ONLY for a learner whose render profile has the reducedChoices accommodation (prepare/GET/resume)", { skip: SKIP }, async () => {
  // nova.fractions-number-line.v1 authors `reduced` subsets on its mcq steps.
  // A subset is guaranteed to contain the key, so for a learner without the
  // accommodation it is an elimination hint and must not be served.
  const route: SceneRoute = { kind: "count", tutor: "nova" };

  const plain = await prepareSceneRoute(route);
  const storedReduced = reducedPaths(plain.stored);
  assert.ok(storedReduced.length > 0, "the served template authors reduced subsets (stored copy)");
  assert.equal(plain.prep.body.renderProfile.reducedChoices, false, "no accommodation → flag off");
  assert.deepEqual(reducedPaths(plain.prep.body.lesson), [], "no accommodation → no reduced subset on prepare");
  const plainGot = await getSession(plain.fam, plain.sessionId);
  assert.deepEqual(reducedPaths(plainGot.body.lesson), [], "no accommodation → none on GET");
  const plainList = await listSessions(plain.fam, plain.fam.learnerToken);
  for (const row of plainList.body) assert.deepEqual(reducedPaths(row.sessionData), [], "no accommodation → none on the session list");

  const accommodated = await prepareSceneRoute({ ...route, accommodations: ["reduced_choices"] });
  assert.equal(accommodated.prep.body.renderProfile.reducedChoices, true, "reduced_choices accommodation → flag on");
  assert.deepEqual(
    reducedPaths(accommodated.prep.body.lesson),
    reducedPaths(accommodated.stored),
    "accommodation → exactly the stored subsets travel (prepare)",
  );
  assert.deepEqual(keyLeaks(accommodated.prep.body.lesson), [], "…and still no key");
  const accGot = await getSession(accommodated.fam, accommodated.sessionId);
  assert.deepEqual(reducedPaths(accGot.body.lesson), reducedPaths(accommodated.stored), "accommodation → subsets on GET");
  await advanceTo(accommodated.fam, accommodated.sessionId, "reduced", (s) => s.kind === "mcq");
  const pause = await app.inject({
    method: "POST",
    url: `/api/learning/lesson-shell/${accommodated.sessionId}/pause`,
    headers: { authorization: `Bearer ${accommodated.fam.parentToken}` },
    payload: {},
  });
  assert.equal(pause.statusCode, 200);
  const resumed = await prepare(accommodated.fam, { resumeSessionId: accommodated.sessionId });
  assert.equal(resumed.body.status, "ready", JSON.stringify(resumed.body));
  assert.deepEqual(reducedPaths(resumed.body.lesson), reducedPaths(accommodated.stored), "accommodation → subsets on resume");
  assert.deepEqual(keyLeaks(resumed.body.lesson), []);
});

test("C03: every scene answer kind is served keyless on prepare/GET/resume/list while the stored row keeps the scene rule", { skip: SKIP }, async () => {
  for (const route of SCENE_ROUTES) {
    const { fam, sessionId, prep, stored, storedStep, authoredStep, wireStep } = await prepareSceneRoute(route);
    const label = `${route.tutor}/${route.kind}/${storedStep.id}`;

    // The wire carries no key anywhere — ordinary steps AND scene subtrees.
    assert.deepEqual(keyLeaks(prep.body.lesson), [], `${label}: prepare wire lesson`);
    // A teaching segment's practice answer (on the wire by design) is never a scored answer.
    assert.deepEqual(teachingPracticeCollisions(stored), [], `${label}: teaching practice reuses a scored answer`);
    // …and exactly the projection of the stored scene (stimulus intact).
    assert.deepEqual(wireStep.scene, projectSceneForClient(storedStep.scene), `${label}: wire scene = projection`);
    for (const field of SCENE_SERVER_HELD_ANSWER_FIELDS[route.kind]) {
      assert.equal(field in wireStep.scene!.answer, false, `${label}: answer.${field} must not be on the wire`);
    }
    // The stored copy still holds the scene rule the answer route grades from.
    const storedScenePaths = sceneKeyPaths({ steps: [storedStep] });
    const authoredAnswer = authoredStep.scene.answer as unknown as Record<string, unknown>;
    for (const field of SCENE_SERVER_HELD_ANSWER_FIELDS[route.kind]) {
      if (field in authoredAnswer) {
        assert.ok(storedScenePaths.includes(`steps[0].scene.answer.${field}`), `${label}: stored scene keeps authored answer.${field}`);
      }
    }
    if (storedStep.scene.bandActivity?.kind === "coordplot") assert.ok(storedScenePaths.includes("steps[0].scene.bandActivity.missing"));

    // GET, the session list (learner token), then pause → resume.
    const got = await getSession(fam, sessionId);
    assert.equal(got.status, 200);
    assert.deepEqual(keyLeaks(got.body.lesson), [], `${label}: GET wire lesson`);
    const list = await listSessions(fam, fam.learnerToken);
    assert.equal(list.status, 200);
    const row = list.body.find((r) => r.id === sessionId);
    assert.ok(row, `${label}: listed`);
    assert.deepEqual(keyLeaks(row.sessionData), [], `${label}: listed sessionData carries no scene key`);
    await advanceTo(fam, sessionId, `c03-${route.kind}`, (s) => s.id === storedStep.id);
    const pause = await app.inject({ method: "POST", url: `/api/learning/lesson-shell/${sessionId}/pause`, headers: { authorization: `Bearer ${fam.parentToken}` }, payload: {} });
    assert.equal(pause.statusCode, 200);
    const resumed = await prepare(fam, { tutorSlug: route.tutor, resumeSessionId: sessionId });
    assert.equal(resumed.body.status, "ready", `${label}: ${JSON.stringify(resumed.body)}`);
    assert.equal(resumed.body.sessionId, sessionId);
    assert.deepEqual(keyLeaks(resumed.body.lesson), [], `${label}: resume wire lesson`);
    assert.deepEqual(keyLeaks(await storedLesson(sessionId)), keyLeaks(stored), `${label}: serving never touches the stored row`);
  }
});

test("C03: a wire-derived guess (or a self-reported verdict) never earns credit; the stored key still grades correct after a miss", { skip: SKIP }, async () => {
  for (const route of SCENE_ROUTES) {
    const { fam, sessionId, storedStep, wireStep } = await prepareSceneRoute(route);
    const label = `${route.tutor}/${route.kind}/${storedStep.id}`;
    await advanceTo(fam, sessionId, `c03g-${route.kind}`, (s) => s.id === storedStep.id);
    const guess = wireGuess(route.kind, wireStep.scene) as Record<string, unknown>;

    if (route.kind === "none") {
      const any = await answer(fam, sessionId, storedStep, { sceneResponse: guess }, `c03g-${route.kind}-any`);
      assert.equal(any.body.result, "accepted", `${label}: unscored scenes accept every response`);
      assert.equal(any.body.reveal, null);
      assert.equal(any.body.advance, true);
      continue;
    }

    // The guess is what the STORED rule rejects.
    assert.equal(evaluateSceneAnswer(storedStep.scene, guess), "incorrect", `${label}: the guess is wrong against the stored scene`);
    const miss = await answer(fam, sessionId, storedStep, { sceneResponse: guess }, `c03g-${route.kind}-miss`);
    assert.equal(miss.status, 200, `${label}: ${JSON.stringify(miss.body)}`);
    assert.equal(miss.body.result, "incorrect", `${label}: wire-derived guess → incorrect`);
    assert.equal(miss.body.masteryDelta, 0);
    assert.equal(miss.body.advance, false);
    assert.equal(miss.body.reveal, null, `${label}: wrong #1 reveals nothing`);

    // Assisted attempt: the stored key scores correct at half credit (a
    // prior miss), and still reveals nothing.
    const right = await answer(fam, sessionId, storedStep, correctAnswerFor(storedStep) as Record<string, unknown>, `c03g-${route.kind}-right`, 1);
    assert.equal(right.status, 200, `${label}: ${JSON.stringify(right.body)}`);
    assert.equal(right.body.result, "correct", `${label}: the stored key grades correct`);
    assert.ok(right.body.masteryDelta > 0, `${label}: assisted correct still earns (half) credit`);
    assert.equal(right.body.reveal, null);
    assert.equal(right.body.advance, true);
    if (route.kind === "goal") {
      assert.ok(Array.isArray((correctAnswerFor(storedStep) as { sceneResponse: SceneResponse }).sceneResponse.plan), "the goal key is a raw PLAN, not a self-report");
    }
  }
});

test("C03: two wrong scene attempts reach solve-together; the reveal is revealFor(storedStep) and satisfies the stored rule", { skip: SKIP }, async () => {
  for (const route of SCENE_ROUTES) {
    if (route.kind === "none") continue;
    const { fam, sessionId, storedStep, wireStep } = await prepareSceneRoute(route);
    const label = `${route.tutor}/${route.kind}/${storedStep.id}`;
    await advanceTo(fam, sessionId, `c03s-${route.kind}`, (s) => s.id === storedStep.id);
    const guess = wireGuess(route.kind, wireStep.scene) as Record<string, unknown>;

    // The wire step has nothing honest to reveal; the stored step does.
    const expected = revealFor(storedStep);
    assert.ok(expected?.sceneResponse, `${label}: the stored step has a scene reveal`);
    assert.equal(evaluateSceneAnswer(storedStep.scene, expected!.sceneResponse!), "correct", `${label}: the reveal satisfies the stored rule`);
    if (route.kind === "choice" || route.kind === "count" || route.kind === "values") {
      assert.equal(
        evaluateSceneAnswer(storedStep.scene, revealFor(wireStep as unknown as Step)!.sceneResponse!),
        "incorrect",
        `${label}: nothing derivable from the wire step passes`,
      );
    }

    const miss1 = await answer(fam, sessionId, storedStep, { sceneResponse: guess }, `c03s-${route.kind}-1`);
    assert.equal(miss1.body.result, "incorrect", `${label}: ${JSON.stringify(miss1.body)}`);
    assert.equal(miss1.body.reveal, null);
    const miss2 = await answer(fam, sessionId, storedStep, { sceneResponse: guess }, `c03s-${route.kind}-2`, 1);
    assert.equal(miss2.body.result, "support", `${label}: ${JSON.stringify(miss2.body)}`);
    assert.equal(miss2.body.advance, true);
    assert.deepEqual(miss2.body.reveal, expected, `${label}: solve-together reveals the stored scene answer, renderer-shaped`);
    assert.ok(miss2.body.masteryDelta > 0, `${label}: quarter credit`);
    // Offline retry of the support answer: same verdict, same reveal, no double award.
    const replay = await answer(fam, sessionId, storedStep, { sceneResponse: guess }, `c03s-${route.kind}-2`, 1);
    assert.equal(replay.body.result, "support");
    assert.deepEqual(replay.body.reveal, expected);
    assert.equal(replay.body.stars, miss2.body.stars);
    // The reveal never leaks INTO the lesson: a fresh GET is still keyless.
    assert.deepEqual(keyLeaks((await getSession(fam, sessionId)).body.lesson), [], `${label}: GET after support`);
  }
});

/** POST a support event (hint_requested / another_way_requested) and return the server's rung. */
async function supportEvent(fam: Family, sessionId: string, step: Pick<Step, "id">, eventType: string, clientEventId: string) {
  const res = await app.inject({
    method: "POST",
    url: `/api/learning/lesson-shell/${sessionId}/event`,
    headers: { authorization: `Bearer ${fam.parentToken}` },
    payload: { eventType, stepId: step.id, clientEventId },
  });
  return { status: res.statusCode, body: res.json() as { accepted: boolean; support: { kind: string; text: string } | null } };
}

async function storedHintLevel(sessionId: string): Promise<number> {
  const { lessonSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
  return (row.sessionData as any).lessonShell.state.hintLevel as number;
}

test("C03 fix-3: scene copy never precedes the answer, and scene hint credit is SERVER-owned (hint_requested serves the stored nudge and records the level; a hint-free claim still lands at half credit)", { skip: SKIP }, async () => {
  // The balance scene (above_grade nova): its authored win states "x = 4",
  // its nudge / another are the scaffold copy the client used to hold.
  const route = SCENE_ROUTES.find((r) => r.kind === "values")!;
  const { fam, sessionId, storedStep, wireStep, wire } = await prepareSceneRoute(route);
  const label = `${route.tutor}/${route.kind}/${storedStep.id}`;

  // 1. The wire carries none of the copy — on the scene step or any step.
  assert.deepEqual(keyLeaks({ steps: wire.steps }), [], `${label}: wire lesson`);
  for (const field of ["win", "nudge", "another"]) assert.equal(field in (wireStep.scene as object), false, `${label}: scene.${field} on the wire`);
  for (const field of ["feedbackRight", "anotherWay", "hints"]) assert.equal(field in wireStep, false, `${label}: ${field} on the wire`);
  const served = effectiveScaffolds(storedStep);
  assert.equal(wireStep.hintCount, served.hints.length, "the client keeps the rung count (the scene's nudge counts as a rung)");
  assert.equal(wireStep.hasAnotherWay, Boolean(served.anotherWay), "…and whether another way exists");
  assert.ok(storedStep.scene.win && storedStep.scene.nudge, `${label}: the stored scene authors win + nudge`);

  // 2. "I'm stuck" on the scene step: the SERVER serves the stored nudge and
  //    records hint level 1 — the client never had the line to show locally.
  await advanceTo(fam, sessionId, `c03h-${route.kind}`, (s) => s.id === storedStep.id);
  assert.equal(await storedHintLevel(sessionId), 0);
  const hint = await supportEvent(fam, sessionId, storedStep, "hint_requested", `c03h-${route.kind}-hint`);
  assert.equal(hint.status, 200, JSON.stringify(hint.body));
  assert.deepEqual(hint.body.support, { kind: "hint", text: storedStep.scene.nudge }, `${label}: the served rung is the stored scene's nudge`);
  assert.equal(await storedHintLevel(sessionId), 1, `${label}: the hint level is recorded server-side`);

  // 3. A correct answer that CLAIMS hintsUsed 0 lands at half credit — the
  //    server's own hint level is the floor, whatever the client reports —
  //    and the win copy arrives only now, as the verdict's feedback.
  const full = storedStep.masteryDelta ?? 8;
  const right = await answer(fam, sessionId, storedStep, correctAnswerFor(storedStep) as Record<string, unknown>, `c03h-${route.kind}-right`, 0);
  assert.equal(right.status, 200, JSON.stringify(right.body));
  assert.equal(right.body.result, "correct");
  assert.equal(right.body.masteryDelta, Math.round(full * 0.5), `${label}: half credit (server hint level 1), not the full ${full}`);
  // The step's own feedbackRight wins over the scene's win when both are authored (`effectiveScaffolds`); either way it arrives only now.
  assert.equal(right.body.feedback, served.feedbackRight, `${label}: the win copy is the verdict's feedback`);
  assert.ok(served.feedbackRight && /x\s*=\s*4/.test(served.feedbackRight), "the copy that states x = 4 arrives AFTER the verdict, never before");

  // 4. Another way is served — and charged — by the server too (fresh session).
  const again = await prepareSceneRoute(route);
  await advanceTo(again.fam, again.sessionId, `c03a-${route.kind}`, (s) => s.id === again.storedStep.id);
  assert.ok(again.storedStep.scene.another, "the stored scene authors an another-way line");
  const another = await supportEvent(again.fam, again.sessionId, again.storedStep, "another_way_requested", `c03a-${route.kind}-another`);
  assert.equal(another.status, 200, JSON.stringify(another.body));
  assert.deepEqual(another.body.support, { kind: "another_way", text: again.storedStep.scene.another });
  assert.equal(await storedHintLevel(again.sessionId), 1, "another way is one charged rung");
  // The event acts on the session's CURRENT step: a fresh session sits on
  // its opening step, which authors no another-way → nothing served, nothing charged.
  const third = await prepareSceneRoute(route);
  const opening = third.stored.steps[0];
  assert.equal(effectiveScaffolds(opening).anotherWay, undefined, `${opening.id} authors no another-way`);
  const none = await supportEvent(third.fam, third.sessionId, opening, "another_way_requested", `c03a-${route.kind}-none`);
  assert.equal(none.status, 200, JSON.stringify(none.body));
  assert.equal(none.body.support, null);
  assert.equal(await storedHintLevel(third.sessionId), 0);

  // 5. Wrong #1 reveals the stored nudge on the verdict (the auto-hint the
  //    renderers show) and records the level; the wire copy was never needed.
  await advanceTo(third.fam, third.sessionId, `c03w-${route.kind}`, (s) => s.id === third.storedStep.id);
  const miss = await answer(third.fam, third.sessionId, third.storedStep, { sceneResponse: wireGuess(route.kind, third.wireStep.scene) }, `c03w-${route.kind}-miss`);
  assert.equal(miss.body.result, "incorrect", JSON.stringify(miss.body));
  assert.equal(miss.body.revealHint, third.storedStep.scene.nudge, "wrong #1 reveals the stored nudge");
  assert.equal(await storedHintLevel(third.sessionId), 1);
});
