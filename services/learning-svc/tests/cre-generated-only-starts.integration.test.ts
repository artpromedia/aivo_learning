/**
 * CR-E part 2 — no authored lesson as a fallback when generation is the
 * configured mode. The real prepare route over Postgres.
 *
 * Order C10 left three starts that still served authored content under
 * `llm_required`. This suite takes each through the route in the three
 * configurations a deployment can be in (`llm_required`, a pause over
 * `llm_required`, and an explicit `authored_only`):
 *
 *   1. a reviewed concept bundle's own lesson: under `llm_required` it is a
 *      GENERATED lesson for the concept's target, grounded in the bundle's
 *      reviewed content and pinned to its digest, or the typed 503. Under
 *      `authored_only` it is the bundle's lesson, unchanged. Under a pause it
 *      is paused;
 *   2. a lesson-mode start for which the planner returns no plan (the grade
 *      target cannot be resolved): under `llm_required` a typed unavailable
 *      state with its own reason code, never a band-selected authored
 *      template. Under `authored_only` unchanged. Under a pause, paused;
 *   3. homework mode: unchanged in all three, never generated, never paused,
 *      and labelled as the homework Socratic stage on its serving receipt.
 *
 * Also: in-flight sessions keep what they were served across a change of
 * configuration, and the hub projection and `prepare-request` describe
 * generated-lesson serving under `llm_required`.
 *
 * ai-svc is a fetch stub that returns a STUB GENERATION (canned content, no
 * model) of the plan each request carries. Skipped when DATABASE_URL is
 * unset (CI runs these in the DB-backed job).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { bootHarness, call, prepare, readiness, seedFamily, sessionCount, sessionRow, storedShell, planRow, type Family, type Harness } from "./helpers/k12-7-harness.js";
import { STUB_GENERATION_LABEL, stubLessonForWireBody } from "./helpers/c9-stub-lesson.js";
import { acquireContentReviewReadLock, type ContentReviewLockHandle } from "./helpers/content-review-lock.js";
import { SCIENCE_CELLS_BUNDLE, CELLS_TARGET_SKILL_ID } from "../src/services/concepts/science-cells-bundle.js";
import { CONCEPT_GROUNDING_LIMITS, conceptBundleGroundingMaterials } from "../src/services/concepts/grounding.js";
import { HOMEWORK_STAGE_NOTE } from "../src/services/lesson-serving-receipt.js";
import { GENERATED_LESSONS_KILL_ENV, LESSON_SCRIPT_MODE_ENV, GENERATED_LESSONS_FLAG_ENV } from "../src/services/lesson-script-mode.js";

assert.match(STUB_GENERATION_LABEL, /no model/);

const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1
process.env.NODE_ENV = "test";

const CELLS = "science.cells.plant-animal";
/** A grade this suite owns for its ordinary math cells. */
const MATH_GRADE = "11";

let h: Harness;
let reviewLock: ContentReviewLockHandle | undefined;
const realFetch = globalThis.fetch;
const aiRequests: any[] = [];
let aiBehavior: "ok" | "fail" = "ok";
const logLines: string[] = [];
let restoreLogger: () => void = () => {};
const SAVED_ENV: Record<string, string | undefined> = {};
const TOUCHED_ENV = [LESSON_SCRIPT_MODE_ENV, GENERATED_LESSONS_KILL_ENV, GENERATED_LESSONS_FLAG_ENV];

type Config = "llm_required" | "paused" | "authored_only" | "llm_preferred";
function configure(config: Config) {
  process.env[LESSON_SCRIPT_MODE_ENV] = config === "paused" ? "llm_required" : config;
  process.env[GENERATED_LESSONS_FLAG_ENV] = "true";
  if (config === "paused") process.env[GENERATED_LESSONS_KILL_ENV] = "true";
  else delete process.env[GENERATED_LESSONS_KILL_ENV];
}

async function clearSuiteCells() {
  const { generatedLessonScripts } = h.dbm;
  await h.db.delete(generatedLessonScripts).where(h.orm.eq(generatedLessonScripts.skillCode, CELLS_TARGET_SKILL_ID));
  await h.db.delete(generatedLessonScripts).where(h.orm.and(h.orm.eq(generatedLessonScripts.gradeTarget, MATH_GRADE), h.orm.eq(generatedLessonScripts.tutorSlug, "nova")));
}

before(async () => {
  if (SKIP) return;
  for (const key of TOUCHED_ENV) SAVED_ENV[key] = process.env[key];
  reviewLock = await acquireContentReviewReadLock();
  h = await bootHarness();
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = String(typeof input === "string" ? input : input?.url ?? input);
    if (url.includes("/api/ai/generate")) {
      const body = JSON.parse(init?.body ?? "{}");
      aiRequests.push(body);
      if (aiBehavior === "fail") return new Response(JSON.stringify({ error: "stub generation refused" }), { status: 503 });
      return new Response(
        JSON.stringify({
          content: JSON.stringify(stubLessonForWireBody(body)),
          model: "stub-generation", prompt_tokens: 10, completion_tokens: 200,
          quality_score: 0.95, quality_gate_passed: true, quality_gate_log: { gates: [] },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }
    // brain-svc, tutor-svc and every other downstream refuse → the route's own fallbacks.
    return new Response(JSON.stringify({ error: "stubbed-out" }), { status: 503 });
  }) as typeof fetch;
  const { learningRouteLog } = await import("../src/lib/route-log.js");
  const real = learningRouteLog.logger;
  learningRouteLog.logger = new Proxy(real, {
    get(target, prop, receiver) {
      if (prop === "info" || prop === "warn" || prop === "error" || prop === "debug") {
        return (...args: unknown[]) => {
          logLines.push(JSON.stringify(args, (_k, v) => (v instanceof Error ? { name: v.name, message: v.message } : v)));
        };
      }
      return Reflect.get(target, prop, receiver);
    },
  });
  restoreLogger = () => {
    learningRouteLog.logger = real;
  };
  await clearSuiteCells();
});

after(async () => {
  globalThis.fetch = realFetch;
  for (const key of TOUCHED_ENV) {
    if (SAVED_ENV[key] === undefined) delete process.env[key];
    else process.env[key] = SAVED_ENV[key];
  }
  if (SKIP) return;
  restoreLogger();
  try {
    await clearSuiteCells();
    await h?.close();
  } finally {
    await reviewLock?.release();
  }
});

function reset(config: Config, behavior: "ok" | "fail" = "ok") {
  configure(config);
  aiBehavior = behavior;
  aiRequests.length = 0;
  logLines.length = 0;
}

/** A learner the baseline gate lets through (a completed baseline). */
async function seedLearner(opts: Parameters<typeof seedFamily>[1] = {}): Promise<Family> {
  const fam = await seedFamily(h, { label: "cre", ...opts });
  await h.db.update(h.dbm.learnerProfiles).set({ baselineCompletedAt: new Date() } as any).where(h.orm.eq(h.dbm.learnerProfiles.learnerId, fam.learnerId));
  return fam;
}

const receiptOf = (row: any) => row.qualityGateResult.lessonServingDecision;
const BUNDLE_STEP_IDS = new Set(SCIENCE_CELLS_BUNDLE.template.lesson.steps.map((step) => step.id));
const BUNDLE_TITLE = SCIENCE_CELLS_BUNDLE.template.lesson.title;
const conceptStart = (fam: Family, extra: Record<string, unknown> = {}) => prepare(h, fam, { tutorSlug: "spark", conceptId: CELLS, startFresh: true, ...extra });

/* -------------------------------------------------------------------------- */
/* 1. A reviewed concept bundle's own lesson                                    */
/* -------------------------------------------------------------------------- */

test("[stub generation] concept bundle under llm_required: a generated lesson grounded in the bundle, never the bundle's authored lesson", { skip: SKIP }, async () => {
  reset("llm_required");
  const fam = await seedLearner({ grade: "7" });
  const res = await conceptStart(fam);
  assert.equal(res.status, 200, res.raw.slice(0, 500));
  assert.equal(res.body.status, "ready", res.raw.slice(0, 500));
  assert.equal(res.body.contentSource, "generated");
  assert.equal(res.body.serveState, "fresh");
  assert.equal(res.body.servedStage, "lesson");
  assert.equal(aiRequests.length, 1, "the lesson was generated for this request");

  // What was served is the generated lesson: none of the bundle's steps, not its title, not its template.
  const row = await sessionRow(h, res.body.sessionId);
  assert.equal(row.contentSource, "generated");
  assert.equal(row.generationMode, "llm_required");
  assert.ok(row.generatedScriptId, "the session points at the generated script");
  const shell = await storedShell(h, res.body.sessionId);
  assert.notEqual(res.body.lesson.title, BUNDLE_TITLE);
  assert.notEqual(shell.templateId, SCIENCE_CELLS_BUNDLE.template.id);
  for (const step of shell.lesson.steps) assert.equal(BUNDLE_STEP_IDS.has(String(step.id).split("~")[0]!), false, `bundle step ${step.id} was served`);
  assert.equal(shell.lesson.skillCode, CELLS_TARGET_SKILL_ID, "the generated lesson teaches the concept's target");
  // The session carries no binding to the bundle's authored step material; the grounding bundle is recorded beside it.
  assert.deepEqual(shell.concept, { conceptId: CELLS, bundleId: null, bundleVersion: null, groundedInBundle: { bundleId: SCIENCE_CELLS_BUNDLE.bundleId, version: SCIENCE_CELLS_BUNDLE.version } });
  assert.deepEqual([res.body.concept.conceptId, res.body.concept.bundleId, res.body.concept.reviewStatus, res.body.concept.diagrams], [CELLS, null, null, []]);

  // GROUNDING: the request pinned the bundle's digests as REQUIRED sources and carried its reviewed lines as source material.
  const sent = aiRequests[0];
  const pin = SCIENCE_CELLS_BUNDLE.sources.find((source) => source.kind === "authored_bundle")!;
  assert.equal(sent.curriculum_context.sourcesRequired, true);
  assert.deepEqual(sent.curriculum_context.pinnedSources.find((p: any) => p.sourceId === pin.sourceId), { sourceId: pin.sourceId, contentHash: pin.contentHash });
  const materials = sent.curriculum_context.sourceMaterials as Array<{ sourceId: string; label: string; text: string }>;
  assert.deepEqual(materials, conceptBundleGroundingMaterials(SCIENCE_CELLS_BUNDLE));
  assert.ok(materials.length > 0 && materials.length <= CONCEPT_GROUNDING_LIMITS.maxLines);
  assert.ok(materials.every((m) => m.sourceId === pin.sourceId && m.text.length <= CONCEPT_GROUNDING_LIMITS.maxLineChars));
  assert.ok(materials.reduce((n, m) => n + m.text.length, 0) <= CONCEPT_GROUNDING_LIMITS.maxTotalChars);
  for (const distinction of SCIENCE_CELLS_BUNDLE.essentialDistinctions) assert.ok(materials.some((m) => m.label === "essential distinction" && m.text === distinction), distinction);
  // The bundle's items, choices and keys are not sent: a generated lesson writes its own tasks.
  const sentText = JSON.stringify(sent);
  for (const step of [...SCIENCE_CELLS_BUNDLE.template.lesson.steps, ...SCIENCE_CELLS_BUNDLE.freshChecks]) {
    if (step.kind === "teach" || !step.prompt) continue;
    assert.equal(sentText.includes(step.prompt), false, `bundle item ${step.id} was sent to the generator`);
  }
  assert.equal(sent.topic.endsWith(`(skill ${CELLS_TARGET_SKILL_ID})`), true);

  // The stored script, the plan row and the receipt all name the bundle digest the lesson was generated from.
  const [script] = await h.db.select().from(h.dbm.generatedLessonScripts).where(h.orm.eq(h.dbm.generatedLessonScripts.id, row.generatedScriptId));
  assert.deepEqual(script.generationInputs.pinnedSources.find((p: any) => p.sourceId === pin.sourceId), { sourceId: pin.sourceId, contentHash: pin.contentHash });
  assert.equal(row.qualityGateResult.groundingReceipt.sourceDigests[pin.sourceId], pin.contentHash);
  const plan = await planRow(h, res.body.sessionId);
  assert.equal(plan.instructionContract.sources.required, true);
  assert.equal(plan.contractConformance.checks.find((c: any) => c.check === "required_sources").verdict, "pass", "the generated lesson cites the bundle digest it was grounded in");
  assert.equal(plan.instructionContract.curriculum.plannerTargetSource, "learner_concept_request");
  const receipt = receiptOf(row);
  assert.deepEqual([receipt.outcome, receipt.source, receipt.serving.state], ["served", "generated", "llm_required"]);
  assert.deepEqual(receipt.stage, { kind: "lesson", lessonServingMode: "governs", authoredLesson: false, note: null });

  // A second learner with the same profile is served the stored script: same grounding, no new generation.
  const twin = await seedLearner({ grade: "7" });
  const again = await conceptStart(twin);
  assert.deepEqual([again.body.status, again.body.contentSource, again.body.serveState, aiRequests.length], ["ready", "generated", "cached", 1]);
});

test("[stub generation] concept bundle under llm_required, generation fails: the typed 503, no session, never the bundle's lesson", { skip: SKIP }, async () => {
  const fam = await seedLearner({ grade: "7", deliveryLevel: "5" }); // another delivery level: a cell nothing has cached
  reset("llm_required", "fail");
  const res = await conceptStart(fam);
  assert.equal(res.status, 503, res.raw.slice(0, 400));
  assert.deepEqual([res.body.code, res.body.state, res.body.retryable, res.body.serveState], ["lesson_generation_unavailable", "preparing", true, "withheld"]);
  assert.equal(typeof res.body.reason, "string");
  assert.equal(aiRequests.length, 1, "generation was attempted");
  assert.equal(await sessionCount(h, fam.learnerId), 0, "nothing was served or stored");
  assert.equal(res.raw.includes(BUNDLE_TITLE), false);
  assert.ok(logLines.some((line) => line.includes('"event":"lesson_generation_unavailable"')), "the refusal was logged with its receipt");
});

test("concept bundle under an explicit authored_only deployment is unchanged: the bundle's own lesson, cited and labelled authored", { skip: SKIP }, async () => {
  reset("authored_only");
  const fam = await seedLearner({ grade: "7", deliveryLevel: "5" });
  const res = await conceptStart(fam);
  assert.equal(res.body.status, "ready", res.raw.slice(0, 500));
  assert.equal(res.body.contentSource, "authored");
  assert.equal(res.body.serveState, "authored");
  assert.equal(res.body.lesson.title, BUNDLE_TITLE);
  assert.deepEqual([res.body.concept.bundleId, res.body.concept.reviewStatus], [SCIENCE_CELLS_BUNDLE.bundleId, "draft_pending_review"]);
  assert.ok(res.body.concept.diagrams.length >= 3);
  assert.equal(aiRequests.length, 0, "an authored_only deployment generates nothing");
  const shell = await storedShell(h, res.body.sessionId);
  assert.deepEqual(shell.concept, { conceptId: CELLS, bundleId: SCIENCE_CELLS_BUNDLE.bundleId, bundleVersion: SCIENCE_CELLS_BUNDLE.version });
  const plan = await planRow(h, res.body.sessionId);
  assert.equal(plan.contractConformance.checks.find((c: any) => c.check === "required_sources").verdict, "pass");
  const receipt = receiptOf(await sessionRow(h, res.body.sessionId));
  assert.deepEqual([receipt.source, receipt.serving.state, receipt.serving.pendingCertification], ["authored", "authored_only", true]);
  assert.deepEqual(receipt.stage, { kind: "lesson", lessonServingMode: "governs", authoredLesson: true, note: null });
  // The kill switch changes nothing under authored_only.
  process.env[GENERATED_LESSONS_KILL_ENV] = "true";
  const withSwitch = await conceptStart(fam);
  assert.deepEqual([withSwitch.body.status, withSwitch.body.contentSource, withSwitch.body.lesson.title, aiRequests.length], ["ready", "authored", BUNDLE_TITLE, 0]);
});

test("concept bundle under a pause is paused: the typed 503, no model call, no session, no authored lesson", { skip: SKIP }, async () => {
  reset("paused");
  const fam = await seedLearner({ grade: "7" });
  const res = await conceptStart(fam);
  assert.equal(res.status, 503, res.raw.slice(0, 400));
  assert.deepEqual([res.body.code, res.body.state, res.body.reason, res.body.retryable], ["lesson_generation_paused", "paused", "generation_paused", true]);
  assert.equal(aiRequests.length, 0);
  assert.equal(await sessionCount(h, fam.learnerId), 0);
  assert.equal(res.raw.includes(BUNDLE_TITLE), false);
});

test("llm_preferred (development and tests only) keeps the bundle's bound authored lesson, as before", { skip: SKIP }, async () => {
  reset("llm_preferred");
  const fam = await seedLearner({ grade: "7", deliveryLevel: "5" });
  const res = await conceptStart(fam);
  assert.deepEqual([res.body.status, res.body.contentSource, res.body.lesson.title, aiRequests.length], ["ready", "authored", BUNDLE_TITLE, 0]);
});

/* -------------------------------------------------------------------------- */
/* 2. A lesson-mode start for which the planner returns no plan                 */
/* -------------------------------------------------------------------------- */

/** A stored grade the planner cannot resolve to a grade target: the one case in which it returns no plan. */
const noPlanLearner = () => seedLearner({ grade: "ungraded" });
const lessonStart = (fam: Family, extra: Record<string, unknown> = {}) => prepare(h, fam, { tutorSlug: "nova", mode: "lesson", startFresh: true, ...extra });

test("no-plan start under an explicit authored_only deployment is unchanged: a band-selected authored lesson is served", { skip: SKIP }, async () => {
  reset("authored_only");
  const fam = await noPlanLearner();
  const res = await lessonStart(fam);
  assert.equal(res.status, 200, res.raw.slice(0, 400));
  assert.equal(res.body.status, "ready", res.raw.slice(0, 400));
  assert.equal(res.body.contentSource, "authored");
  assert.equal(aiRequests.length, 0);
  assert.equal(await planRow(h, res.body.sessionId), null, "the planner built no plan for this start");
});

test("no-plan start under llm_required: a typed unavailable state that names what was missing, never an authored lesson", { skip: SKIP }, async () => {
  reset("llm_required");
  const fam = await noPlanLearner();
  const res = await lessonStart(fam);
  assert.equal(res.status, 200, res.raw.slice(0, 400));
  assert.equal(res.body.status, "empty_curriculum", res.raw.slice(0, 400));
  assert.deepEqual(res.body.stateContext, { reason: "lesson_plan_unavailable", reasonCode: "grade_target_unresolvable", missing: "grade_target", subject: res.body.stateContext.subject });
  assert.equal(res.body.lesson, undefined);
  assert.equal(res.body.sessionId, undefined);
  assert.equal(await sessionCount(h, fam.learnerId), 0, "no session row, so nothing authored was served");
  assert.equal(aiRequests.length, 0, "no objective was invented and nothing was sent to the generator");
  // The operator's record: the refusal with its receipt, and which inputs were present (presence only).
  const refusal = logLines.find((line) => line.includes('"event":"lesson_serving_refused"'));
  assert.ok(refusal, "the refusal was logged");
  const [fields] = JSON.parse(refusal!);
  assert.deepEqual([fields.missing, fields.alignmentGradeBandPresent, fields.learnerGradeLevelPresent], [["grade_target"], true, true]);
  assert.deepEqual([fields.receipt.outcome, fields.receipt.refusal, fields.receipt.serving.state], ["refused", { code: "lesson_plan_unavailable", reason: "grade_target_unresolvable" }, "llm_required"]);
  assert.equal(JSON.stringify(fields).includes("ungraded"), false, "the stored value is not logged");
  // The hub says the same thing about this learner: nothing to generate for, and no job that could never finish.
  const hub = await readiness(h, fam, "nova");
  // (`model_unqualified`: the serving-coverage matrix has no cell for a grade that is not a grade.)
  assert.deepEqual([hub.readinessV2.state, hub.readinessV2.inventory, hub.readinessV2.reasons, hub.nextLessonTitle], ["unavailable", "none", ["no_inventory", "model_unqualified"], null]);
  const job = await call(h, fam.parentToken, "POST", "/api/learning/lesson-shell/prepare-request", { learnerId: fam.learnerId, tutorSlug: "nova" });
  assert.deepEqual([job.status, job.body.code], [409, "preparation_unavailable"]);
});

test("no-plan start under a pause is paused, like every other lesson-mode start", { skip: SKIP }, async () => {
  reset("paused");
  const fam = await noPlanLearner();
  const res = await lessonStart(fam);
  assert.equal(res.status, 503, res.raw.slice(0, 400));
  assert.deepEqual([res.body.code, res.body.state], ["lesson_generation_paused", "paused"]);
  assert.equal(aiRequests.length, 0);
  assert.equal(await sessionCount(h, fam.learnerId), 0);
});

/* -------------------------------------------------------------------------- */
/* 3. Homework mode: unchanged, and labelled as the homework stage              */
/* -------------------------------------------------------------------------- */

async function homeworkStart(config: Config) {
  reset(config);
  const fam = await seedLearner({ grade: "4" });
  const intake = await call(h, fam.parentToken, "POST", "/api/learning/lesson-shell/homework/intake", { learnerId: fam.learnerId, subject: "math", text: "What is 3/4 + 1/8? Show how you know." });
  assert.equal(intake.status, 200, intake.raw.slice(0, 300));
  const confirmed = await call(h, fam.parentToken, "POST", `/api/learning/lesson-shell/homework/intake/${intake.body.intakeId}/confirm`, {});
  assert.equal(confirmed.status, 200, confirmed.raw.slice(0, 300));
  const res = await prepare(h, fam, { tutorSlug: intake.body.tutorSlug, mode: "homework", entrySource: "homework_upload", intakeId: intake.body.intakeId });
  return { fam, res };
}

test("homework mode is unchanged under llm_required, a pause and authored_only: the same typed stage, never generated, never paused, labelled as the homework stage", { skip: SKIP }, async () => {
  const shapes: string[] = [];
  for (const config of ["authored_only", "llm_required", "paused"] as const) {
    const { res } = await homeworkStart(config);
    assert.equal(res.status, 200, `${config}: ${res.raw.slice(0, 400)}`);
    assert.equal(res.body.status, "ready", `${config}: ${res.raw.slice(0, 400)}`);
    assert.equal(aiRequests.length, 0, `${config}: the homework stage is not routed through lesson generation`);
    const row = await sessionRow(h, res.body.sessionId);
    const shell = await storedShell(h, res.body.sessionId);
    assert.equal(shell.mode, "homework", config);
    // The wire says the same thing the receipt does, beside the unchanged source fields.
    assert.deepEqual([res.body.servedStage, res.body.contentSource, res.body.serveState], ["homework_socratic_stage", "authored", "authored"], config);
    // The stage itself: the same compiled program in every configuration.
    shapes.push(JSON.stringify({ templateId: shell.templateId, steps: shell.lesson.steps.map((step: any) => [step.id, step.kind, step.prompt]), source: row.contentSource, wireSource: res.body.contentSource }));
    assert.ok(shell.lesson.steps.some((step: any) => step.homework), `${config}: the stage is the typed homework program (homework-step/v1)`);
    // The persisted source is unchanged (a closed union clients and reports read)...
    assert.equal(row.contentSource, "authored", config);
    // ...and the receipt says what it is: the homework Socratic stage, not an authored lesson.
    const receipt = receiptOf(row);
    assert.equal(receipt.outcome, "served", config);
    assert.deepEqual(receipt.scope.start, { mode: "homework", tutorSlug: shell.tutorSlug }, config);
    assert.deepEqual(receipt.stage, { kind: "homework_socratic_stage", lessonServingMode: "not_applicable", authoredLesson: false, note: HOMEWORK_STAGE_NOTE }, config);
    assert.equal(receipt.serving.state, config, "the deployment's serving state is still recorded");
    assert.equal(JSON.stringify(receipt).includes("3/4"), false, "the receipt carries no learner content");
  }
  assert.equal(new Set(shapes).size, 1, "the homework stage is the same in all three configurations");
});

/* -------------------------------------------------------------------------- */
/* In-flight sessions keep what they were served                                */
/* -------------------------------------------------------------------------- */

test("[stub generation] in-flight sessions keep what they were served across a change of configuration", { skip: SKIP }, async () => {
  const resume = (fam: Family, sessionId: string, extra: Record<string, unknown>) => prepare(h, fam, { ...extra, resumeSessionId: sessionId });
  const servedOf = async (sessionId: string) => {
    const row = await sessionRow(h, sessionId);
    return { contentSource: row.contentSource, contentHash: row.contentHash, generatedScriptId: row.generatedScriptId, steps: JSON.stringify((row.sessionData as any).lessonShell.lesson.steps), receipt: JSON.stringify(receiptOf(row)) };
  };

  // (a) A concept session served the bundle's authored lesson under authored_only...
  reset("authored_only");
  const famA = await seedLearner({ grade: "7", deliveryLevel: "6" });
  const authored = await conceptStart(famA);
  assert.deepEqual([authored.body.status, authored.body.contentSource], ["ready", "authored"]);
  const authoredBefore = await servedOf(authored.body.sessionId);
  // ...resumes as that same authored lesson after the deployment moves to llm_required, and under a pause.
  for (const config of ["llm_required", "paused"] as const) {
    reset(config);
    const back = await resume(famA, authored.body.sessionId, { tutorSlug: "spark", conceptId: CELLS });
    assert.equal(back.status, 200, `${config}: ${back.raw.slice(0, 300)}`);
    assert.deepEqual([back.body.status, back.body.sessionId, back.body.lesson.title], ["ready", authored.body.sessionId, BUNDLE_TITLE], config);
    assert.equal(aiRequests.length, 0, `${config}: a resume generates nothing`);
    assert.deepEqual(await servedOf(authored.body.sessionId), authoredBefore, config);
  }

  // (b) A concept session served a generated lesson under llm_required...
  reset("llm_required");
  const famB = await seedLearner({ grade: "7", deliveryLevel: "6" });
  const generated = await conceptStart(famB);
  assert.deepEqual([generated.body.status, generated.body.contentSource], ["ready", "generated"]);
  const generatedBefore = await servedOf(generated.body.sessionId);
  // ...resumes as that same generated lesson under a pause and after a return to the authored_only pin.
  for (const config of ["paused", "authored_only"] as const) {
    reset(config);
    const back = await resume(famB, generated.body.sessionId, { tutorSlug: "spark", conceptId: CELLS });
    assert.equal(back.status, 200, `${config}: ${back.raw.slice(0, 300)}`);
    assert.deepEqual([back.body.status, back.body.sessionId, back.body.lesson.title], ["ready", generated.body.sessionId, generated.body.lesson.title], config);
    assert.equal(aiRequests.length, 0, config);
    assert.deepEqual(await servedOf(generated.body.sessionId), generatedBefore, config);
  }

  // (c) A homework session started under authored_only resumes unchanged under llm_required.
  const { fam: famC, res: hw } = await homeworkStart("authored_only");
  const hwBefore = await servedOf(hw.body.sessionId);
  reset("llm_required");
  const hwShell = await storedShell(h, hw.body.sessionId);
  const hwBack = await resume(famC, hw.body.sessionId, { tutorSlug: hwShell.tutorSlug, mode: "homework" });
  assert.deepEqual([hwBack.body.status, hwBack.body.sessionId], ["ready", hw.body.sessionId]);
  assert.deepEqual(await servedOf(hw.body.sessionId), hwBefore);
  assert.equal(aiRequests.length, 0);
});

/* -------------------------------------------------------------------------- */
/* The hub projection and prepare-request                                       */
/* -------------------------------------------------------------------------- */

test("[stub generation] under llm_required the hub and prepare-request describe generated-lesson serving, and agree with what prepare serves", { skip: SKIP }, async () => {
  const fam = await seedLearner({ grade: MATH_GRADE });

  // authored_only (pending certification): authored inventory, as before.
  reset("authored_only");
  const authoredHub = await readiness(h, fam, "nova");
  assert.notEqual(authoredHub.readinessV2.inventory, "generated_eligible");

  // llm_required: never authored inventory, never practice_only, and the title is the objective's.
  reset("llm_required");
  const hub = await readiness(h, fam, "nova");
  assert.deepEqual([hub.readiness, hub.readinessV2.state, hub.readinessV2.inventory, hub.readinessV2.reasons], ["ready", "ready", "generated_eligible", []]);
  assert.ok(hub.readinessV2.objective, "the projection names the objective a lesson will be generated for");
  assert.equal(hub.nextLessonTitle, hub.readinessV2.objective.title);
  // A paused llm_required hub is projected the same way (not as authored inventory) and says lessons are paused.
  reset("paused");
  const paused = await call(h, fam.parentToken, "GET", `/api/learning/lesson-shell/tutors?learnerId=${fam.learnerId}`);
  assert.deepEqual(paused.body.lessonServing, { state: "paused", code: "lesson_generation_paused", retryable: true });
  assert.deepEqual([paused.body.readiness.nova.readinessV2.inventory, paused.body.readiness.nova.nextLessonTitle], ["generated_eligible", hub.nextLessonTitle]);
  // A preparation request made during the pause is not born fulfilled...
  const requested = await call(h, fam.parentToken, "POST", "/api/learning/lesson-shell/prepare-request", { learnerId: fam.learnerId, tutorSlug: "nova" });
  assert.equal(requested.status, 200, requested.raw.slice(0, 300));
  assert.equal(requested.body.preparation.status, "requested");

  // ...and what prepare serves once lessons are served again is what the hub said: a generated lesson for that objective.
  reset("llm_required");
  const res = await lessonStart(fam);
  assert.deepEqual([res.body.status, res.body.contentSource], ["ready", "generated"], res.raw.slice(0, 400));
  assert.equal(aiRequests.length, 1);
  assert.equal((await storedShell(h, res.body.sessionId)).lesson.skillCode, hub.readinessV2.objective.id);
  const fulfilled = await call(h, fam.parentToken, "POST", "/api/learning/lesson-shell/prepare-request", { learnerId: fam.learnerId, tutorSlug: "nova" });
  assert.equal(fulfilled.body.preparation.requestId, requested.body.preparation.requestId, "the same durable record");
});
