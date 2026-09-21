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
import { TUTOR_KEY_TO_SKU, type TutorKey } from "@aivo/billing-entitlements";
import {
  SCENE_SERVER_HELD_ANSWER_FIELDS,
  correctAnswerFor,
  correctSceneResponse,
  evaluateSceneAnswer,
  getTemplatesForTutor,
  projectSceneForClient,
  revealFor,
  sceneKeyPaths,
  type ClientLesson,
  type ClientStep,
  type Lesson,
  type SceneAnswer,
  type SceneResponse,
  type SceneSpec,
  type Step,
} from "@aivo/lesson-shell";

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

/**
 * Seed a family with an approved brain, completed baseline and a premium
 * plan. `mastery`/`theta` steer the adaptation band (default on_grade); the
 * band decides which authored templates are exact matches for selection.
 */
async function seedFamily(opts: { mastery?: number; theta?: number } = {}): Promise<Family> {
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const mastery = opts.mastery ?? 0.62;
  const theta = opts.theta ?? 0.1;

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
    masteryLevels: { math: mastery },
    functioningLevelProfile: { level: "STANDARD" },
    activeAccommodations: [],
    curriculumAlignment: { grade_band: "3" },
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
  return [...stepLevel(value, path), ...sceneKeyPaths(value, path)];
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

interface SceneRoute {
  kind: SceneAnswer["kind"];
  tutor: TutorKey;
  band?: { mastery: number; theta: number };
}

/** One authored path per answer kind (see the template inventory in templates/*.ts). */
const SCENE_ROUTES: SceneRoute[] = [
  { kind: "choice", tutor: "nova" }, // nova.stage-handoff.v1 (after the three earlier on-grade templates)
  { kind: "count", tutor: "nova" }, // nova.fractions-number-line.v1 (band interface)
  { kind: "range", tutor: "nova" }, // nova.right-angles.v1 (band interface)
  { kind: "values", tutor: "nova", band: { mastery: 0.9, theta: 1.2 } }, // nova.balance-equations.v1 (above_grade)
  { kind: "placement", tutor: "spark" }, // spark.sink-or-float-lab.v1
  { kind: "goal", tutor: "pixel" }, // pixel.fix-the-bug-square.v1
  { kind: "echo", tutor: "cadence" }, // cadence.eight-count-beat.v1
  { kind: "none", tutor: "muse" }, // muse.morning-picture.v1 (ink, unscored)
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
  const fam = await seedFamily(route.band);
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
  return { fam, sessionId, prep, stored, storedStep: storedStep as Step & { scene: SceneSpec }, wire, wireStep };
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
    case "none":
      return {};
  }
}

test("C03: every scene answer kind is served keyless on prepare/GET/resume/list while the stored row keeps the scene rule", { skip: SKIP }, async () => {
  for (const route of SCENE_ROUTES) {
    const { fam, sessionId, prep, stored, storedStep, wireStep } = await prepareSceneRoute(route);
    const label = `${route.tutor}/${route.kind}/${storedStep.id}`;

    // The wire carries no key anywhere — ordinary steps AND scene subtrees.
    assert.deepEqual(keyLeaks(prep.body.lesson), [], `${label}: prepare wire lesson`);
    // …and exactly the projection of the stored scene (stimulus intact).
    assert.deepEqual(wireStep.scene, projectSceneForClient(storedStep.scene), `${label}: wire scene = projection`);
    for (const field of SCENE_SERVER_HELD_ANSWER_FIELDS[route.kind]) {
      assert.equal(field in wireStep.scene!.answer, false, `${label}: answer.${field} must not be on the wire`);
    }
    // The stored copy still holds the scene rule the answer route grades from.
    const storedScenePaths = sceneKeyPaths({ steps: [storedStep] });
    for (const field of SCENE_SERVER_HELD_ANSWER_FIELDS[route.kind]) {
      assert.ok(storedScenePaths.includes(`steps[0].scene.answer.${field}`), `${label}: stored scene keeps answer.${field}`);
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
