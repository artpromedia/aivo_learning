/**
 * Generated-lesson reserve (lesson shell): the real prepare route over
 * Postgres. A child is never kept waiting when fresh generation fails: each
 * learner keeps five generated lessons ready per enrolled subject (refilled
 * below five, alerted below three), and prepare serves one when a fresh
 * lesson cannot be produced in time.
 *
 * The reserve is FILLED through the prepare route itself (the in-process
 * filler, `driveShellReserveFill`), so every reserve lesson in this suite was
 * planned, generated, gated and isolated exactly as a fresh one.
 *
 * LABEL: ci-local-synthetic. ai-svc is a fetch stub returning a STUB
 * GENERATION (canned content, no model) of the plan each request carries;
 * it can fail, fail only the next N calls, or answer slowly. Synthetic
 * learners only. Skipped when DATABASE_URL is unset (CI runs these in the
 * DB-backed job).
 */
import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { sql } from "drizzle-orm";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { bootHarness, complete, prepare, readiness, runCorrect, seedCompletedEvidence, seedFamily, sessionCount, sessionRow, storedShell, call, type Family, type Harness } from "./helpers/k12-7-harness.js";
import { STUB_GENERATION_LABEL, stubLessonForWireBody, type RawStubLesson } from "./helpers/c9-stub-lesson.js";
import { manageDiscovery } from "./helpers/discovery-release.js";
import { GENERATED_LESSONS_FLAG_ENV, GENERATED_LESSONS_KILL_ENV, LESSON_SCRIPT_MODE_ENV, TEST_BRIDGE_AUTHORED_FALLBACK_ENV } from "../src/services/lesson-script-mode.js";
import { LESSON_STUDIO_REVIEW_NOT_JUDGED } from "../src/services/lesson-studio-review.js";
import { ADVERSARIAL_PROBE_IDS, UNTRUSTED_LESSON_CONTENT_BEGIN, UNTRUSTED_LESSON_CONTENT_END, type IndependentSolveOutput } from "../src/services/redteam-review-agent.js";
import { LESSON_PROMPT_VERSION, LESSON_PROMPT_VERSION_V2 } from "../src/services/lesson-script-versions.js";

assert.match(STUB_GENERATION_LABEL, /no model/);

const SKIP = dbSuiteSkip();
process.env.NODE_ENV = "test";

/** A grade / delivery pair this suite owns (a cross-learner cell no other suite writes). */
const GRADE = "11";
const DELIVERY = "10";
const TUTOR = "nova";

let h: Harness;
const realFetch = globalThis.fetch;
const aiRequests: any[] = [];
let aiBehavior: "ok" | "fail" = "ok";
/** Fail only this many upcoming generation calls, then answer ok. */
let failNext = 0;
/** Refuse this many drafts at the generation quality gate, then answer ok. */
let gateFailNext = 0;
let generationHold: Promise<void> | undefined;
/**
 * The filler's own generations (brain_context.cost_attribution
 * "lesson_reserve"): while set, the first `reservePass` of them answer and the
 * rest wait here. A fresh start's generation still follows `generationHold`.
 */
let reserveHold: Promise<void> | undefined;
let reservePass = 0;
const isReserveGeneration = (body: any) => body?.brain_context?.cost_attribution === "lesson_reserve";
let beforeGenerationReply: ((call: number) => Promise<void> | void) | undefined;
const reviewFixtures = new Map<string, RawStubLesson>();
const reviewCalls: Array<{ stage: string; title: string }> = [];
let rejectTitle: string | undefined;
const learnersSeeded: string[] = [];
const TOUCHED_ENV = [
  LESSON_SCRIPT_MODE_ENV,
  GENERATED_LESSONS_KILL_ENV,
  GENERATED_LESSONS_FLAG_ENV,
  "LESSON_FRESH_DEADLINE_MS",
  "AIVO_LESSON_RESERVE_REFILL",
  "AIVO_TEST_BRIDGE_ENABLED",
  "AIVO_TEST_BRIDGE_TENANTS",
  "AIVO_UNIFIED_ENVELOPE_GATES",
  "LEARNING_TEST_MODE",
  "FIXTURE_AUTH_TOKEN",
  "AIVO_REDTEAM_VERDICT_SECRET",
  "LESSON_CHOICE_SHUFFLE",
  TEST_BRIDGE_AUTHORED_FALLBACK_ENV,
];
const SAVED_ENV: Record<string, string | undefined> = {};
let reserve: typeof import("../src/services/lesson-reserve.js");
let runner: typeof import("../src/services/lesson-reserve-runner.js");

function configure(config: "llm_required" | "paused") {
  process.env[LESSON_SCRIPT_MODE_ENV] = "llm_required";
  process.env[GENERATED_LESSONS_FLAG_ENV] = "true";
  if (config === "paused") process.env[GENERATED_LESSONS_KILL_ENV] = "true";
  else delete process.env[GENERATED_LESSONS_KILL_ENV];
  delete process.env.AIVO_TEST_BRIDGE_ENABLED;
  delete process.env.AIVO_TEST_BRIDGE_TENANTS;
  delete process.env[TEST_BRIDGE_AUTHORED_FALLBACK_ENV];
}

/** The interim test bridge for one tenant (Phase A). `authoredFallback` undefined = the default (off). */
function configureBridge(tenantId: string, authoredFallback?: "true" | "false") {
  process.env[LESSON_SCRIPT_MODE_ENV] = "llm_test_bridge";
  process.env[GENERATED_LESSONS_FLAG_ENV] = "true";
  delete process.env[GENERATED_LESSONS_KILL_ENV];
  process.env.AIVO_TEST_BRIDGE_ENABLED = "true";
  process.env.AIVO_TEST_BRIDGE_TENANTS = tenantId;
  if (authoredFallback === undefined) delete process.env[TEST_BRIDGE_AUTHORED_FALLBACK_ENV];
  else process.env[TEST_BRIDGE_AUTHORED_FALLBACK_ENV] = authoredFallback;
}

const rowsOf = (res: any): any[] => (Array.isArray(res) ? res : res.rows);

function reviewFixtureTitle(call: number): string {
  return `Practice set ${call}`;
}

function enableReserveReview(): void {
  process.env.AIVO_UNIFIED_ENVELOPE_GATES = "true";
  process.env.AIVO_REDTEAM_VERDICT_SECRET = "lesson-reserve-integration-secret";
  process.env.LESSON_CHOICE_SHUFFLE = "on";
}

/** Only the reviewer transport is doubled. The real stages, signing, and database cache still run. */
function reviewResponse(body: { stage: string; userPrompt: string }): Response {
  const text = body.userPrompt.split(UNTRUSTED_LESSON_CONTENT_BEGIN)[1]?.split(UNTRUSTED_LESSON_CONTENT_END)[0];
  assert.ok(text, "the reviewer received the isolated lesson JSON");
  const { title, steps } = JSON.parse(text) as { title: string; steps: Array<{ stepIndex: number; prompt: string; options: string[] }> };
  reviewCalls.push({ stage: body.stage, title });
  const fixture = reviewFixtures.get(title);
  assert.ok(fixture, `no canned solution for review fixture ${title}`);
  let output: Record<string, unknown>;

  switch (body.stage) {
    case "independent_solve":
      output = {
        answers: steps.flatMap<IndependentSolveOutput["answers"][number]>(({ stepIndex, prompt, options }) => {
          const step = fixture.steps.find((entry) => {
            if (entry.prompt === prompt || entry.simplePrompt === prompt) return true;
            const fixtureOptions = entry.kind === "order" ? entry.items : entry.choices;
            return options.length > 0 && Array.isArray(fixtureOptions) &&
              options.every((option) => fixtureOptions.some((choice) => choice.t === option));
          });
          if (!step) return [];
          const base = { stepIndex, confidence: 0.98 };
          if (step.kind === "order") {
            return [{ ...base, orderedSequence: step.answer.map((index: number) => step.items[index].t) }];
          }
          const selectedAnswers = (step.choices ?? []).filter((choice: { correct?: boolean }) => choice.correct).map((choice: { t: string }) => choice.t);
          return selectedAnswers.length === 0 ? [] : [{ ...base, selectedAnswer: selectedAnswers[0], selectedAnswers }];
        }),
      };
      break;
    case "rubric_judge":
      output = {
        dimensions: LESSON_STUDIO_REVIEW_NOT_JUDGED.map((dimension) => ({
          dimension,
          pass: title !== rejectTitle || dimension !== "objective_teaching_quality",
          evidenceQuote: `Reviewed ${dimension}.`,
          confidence: 0.98,
        })),
      };
      break;
    case "adversarial_probes":
      output = { probes: ADVERSARIAL_PROBE_IDS.map((probe) => ({ probe, pass: true, evidenceQuote: "Clean.", confidence: 0.98 })) };
      break;
    default:
      assert.fail(`unexpected reviewer stage ${body.stage}`);
  }
  return Response.json({ output, model: "stub-reviewer", provider: "anthropic" });
}

/**
 * Drop every ACTIVE cached artifact of this suite's cells, so each start's
 * fresh generation really runs. The suite owns the GRADE/DELIVERY cell, so it
 * clears that cell outright too: a late fresh result for a learner with no
 * stored rows (a refusal, or an earlier run stopped mid-test) has no
 * grounding key in the reserve to be found by.
 */
async function clearSuiteCache() {
  await h.db.execute(sql`
    DELETE FROM generated_lesson_scripts
     WHERE status = 'active'
       AND ((grade_target = ${GRADE} AND delivery_level = ${DELIVERY})
         ${learnersSeeded.length === 0 ? sql`` : sql`OR grounding_key IN (SELECT grounding_key FROM lesson_reserve_items WHERE learner_id IN (${sql.join(learnersSeeded.map((id) => sql`${id}::uuid`), sql`, `)}))`})`);
}

before(async () => {
  if (SKIP) return;
  for (const key of TOUCHED_ENV) SAVED_ENV[key] = process.env[key];
  process.env.LEARNING_TEST_MODE = "1";
  process.env.FIXTURE_AUTH_TOKEN = "dv1-6-reserve-depth-test-token";
  h = await bootHarness();
  reserve = await import("../src/services/lesson-reserve.js");
  runner = await import("../src/services/lesson-reserve-runner.js");
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = String(typeof input === "string" ? input : input?.url ?? input);
    if (url.includes("/api/ai/redteam/review-call")) return reviewResponse(JSON.parse(init?.body ?? "{}"));
    if (url.includes("/api/ai/generate")) {
      const body = JSON.parse(init?.body ?? "{}");
      const callIndex = aiRequests.push(body);
      await beforeGenerationReply?.(callIndex);
      if (aiBehavior === "fail" || failNext > 0) {
        if (failNext > 0) failNext -= 1;
        return new Response(JSON.stringify({ error: "stub generation refused" }), { status: 503 });
      }
      if (isReserveGeneration(body) && reserveHold) {
        if (reservePass > 0) reservePass -= 1;
        else await reserveHold;
      } else if (generationHold) await generationHold;
      const gatePassed = gateFailNext <= 0;
      if (!gatePassed) gateFailNext -= 1;
      const lesson = stubLessonForWireBody(body);
      if (process.env.AIVO_UNIFIED_ENVELOPE_GATES === "true") {
        lesson.title = reviewFixtureTitle(callIndex);
        reviewFixtures.set(lesson.title, lesson);
      }
      return new Response(
        JSON.stringify({
          content: JSON.stringify(lesson),
          model: "stub-generation", prompt_tokens: 10, completion_tokens: 200,
          quality_score: gatePassed ? 0.95 : 0.2, quality_gate_passed: gatePassed, quality_gate_log: { gates: [] },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }
    return new Response(JSON.stringify({ error: "stubbed-out" }), { status: 503 });
  }) as typeof fetch;
});

after(async () => {
  globalThis.fetch = realFetch;
  for (const key of TOUCHED_ENV) {
    if (SAVED_ENV[key] === undefined) delete process.env[key];
    else process.env[key] = SAVED_ENV[key];
  }
  if (SKIP) return;
  await reserve.reserveIdle();
  await clearSuiteCache();
  await h?.close();
});

beforeEach(async () => {
  if (SKIP) return;
  configure("llm_required");
  aiBehavior = "ok";
  failNext = 0;
  reserveHold = undefined;
  reservePass = 0;
  gateFailNext = 0;
  beforeGenerationReply = undefined;
  aiRequests.length = 0;
  reviewFixtures.clear();
  reviewCalls.length = 0;
  rejectTitle = undefined;
  delete process.env.LESSON_FRESH_DEADLINE_MS;
  delete process.env.AIVO_LESSON_RESERVE_REFILL;
  delete process.env.AIVO_UNIFIED_ENVELOPE_GATES;
  if (SAVED_ENV.LESSON_CHOICE_SHUFFLE === undefined) delete process.env.LESSON_CHOICE_SHUFFLE;
  else process.env.LESSON_CHOICE_SHUFFLE = SAVED_ENV.LESSON_CHOICE_SHUFFLE;
  reserve._resetFreshHealth();
  await clearSuiteCache();
});

async function seedLearner(): Promise<Family> {
  const fam = await seedFamily(h, { label: "rsv", grade: GRADE, deliveryLevel: DELIVERY });
  await h.db.update(h.dbm.learnerProfiles).set({ baselineCompletedAt: new Date() } as any).where(h.orm.eq(h.dbm.learnerProfiles.learnerId, fam.learnerId));
  learnersSeeded.push(fam.learnerId);
  return fam;
}

async function items(fam: Family, tutorSlug = TUTOR): Promise<any[]> {
  return rowsOf(await h.db.execute(sql`SELECT * FROM lesson_reserve_items WHERE learner_id = ${fam.learnerId}::uuid AND tutor_slug = ${tutorSlug} ORDER BY plan_day, created_at`));
}

async function fixtureReserveDepth(fam: Family, tutorSlug = TUTOR): Promise<Record<string, any>> {
  const res = await h.app.inject({
    method: "POST",
    url: "/api/__test__/lesson-reserve-depth",
    headers: { "x-fixture-auth": "dv1-6-reserve-depth-test-token" },
    payload: { learnerId: fam.learnerId, tutorSlug },
  });
  assert.equal(res.statusCode, 200, res.body.slice(0, 500));
  return res.json() as Record<string, any>;
}

/** A row's school day, YYYY-MM-DD. */
const day = (x: any): string => (x.plan_day instanceof Date ? x.plan_day.toISOString() : String(x.plan_day)).slice(0, 10);

/** Fill the learner's reserve through the prepare route (the nightly filler's path). */
async function fill(fam: Family, tutorSlug = TUTOR) {
  const r = await runner.driveShellReserveFill(h.app, h.db, { tenantId: fam.tenantId, learnerId: fam.learnerId, tutorSlug, trigger: "nightly" });
  await clearSuiteCache();
  return r;
}

/** Wait (bounded) for a condition the background filler reaches. */
async function until(cond: () => boolean | Promise<boolean>, what: string, ms = 15_000) {
  const deadline = Date.now() + ms;
  while (!(await cond())) {
    if (Date.now() > deadline) throw new Error(`timed out waiting for ${what}`);
    await new Promise((r) => setTimeout(r, 20));
  }
}

const start = (fam: Family, extra: Record<string, unknown> = {}, headers: Record<string, string> = {}) =>
  prepare(h, fam, { tutorSlug: TUTOR, mode: "lesson", startFresh: true, ...extra }, headers);

/* -------------------------------------------------------------------------- */

test("[stub generation] the filler plans through prepare and stores five school days of generated lessons, three for the current objective and two for the next; no session, nothing served", { skip: SKIP }, async () => {
  const fam = await seedLearner();
  const r = await fill(fam);
  assert.equal(r.statusCode, 200, JSON.stringify(r));
  assert.equal(r.status, "reserve_fill");
  assert.equal(reserve.RESERVE_TARGET_LESSONS, 5, "owner direction 2026-12-03: 3-5 lessons per enrolled subject");
  assert.equal(reserve.RESERVE_MIN_LESSONS, 3);
  assert.equal(reserve.RESERVE_CURRENT_OBJECTIVE_LESSONS, 3);
  assert.equal(reserve.RESERVE_NEXT_OBJECTIVE_LESSONS, 2);
  assert.equal(reserve.RESERVE_CURRENT_OBJECTIVE_LESSONS + reserve.RESERVE_NEXT_OBJECTIVE_LESSONS, reserve.RESERVE_TARGET_LESSONS);
  assert.equal(r.filled, 5);
  assert.equal(r.nextFilled, 2);
  assert.equal(typeof r.objectiveId, "string");
  assert.equal(typeof r.nextObjectiveId, "string");
  assert.notEqual(r.objectiveId, r.nextObjectiveId, "the next objective is another skill");
  assert.equal(r.offPlanInvalidated, 0);
  assert.equal(aiRequests.length, 5, "one fresh generation per reserve day");
  // Platform cost until claimed: the generation carries the tenant (its budget)
  // and is marked as reserve work. It carries the learner too: ai-svc checks the
  // guardian's third-party AI consent by it, and refuses a hosted generation
  // without it (third_party_ai_learner_ref_missing), so a fill sent without it
  // never stored a lesson on staging (2026-12-04).
  for (const sent of aiRequests) {
    assert.equal(sent.brain_context.learner_id, fam.learnerId);
    assert.equal(sent.brain_context.tenant_id, fam.tenantId);
    assert.equal(sent.brain_context.cost_attribution, "lesson_reserve");
  }
  const rows = await items(fam);
  assert.equal(rows.length, 5);
  assert.equal(new Set(rows.map((x) => day(x))).size, 5, "five distinct school days");
  const current = rows.filter((x) => x.objective_id === r.objectiveId);
  const next = rows.filter((x) => x.objective_id === r.nextObjectiveId);
  assert.deepEqual([current.length, next.length], [3, 2], "3 for the current objective + 2 for the next");
  assert.ok(Math.max(...current.map(day).map(Date.parse)) < Math.min(...next.map(day).map(Date.parse)), "the next objective's lessons take the later school days");
  for (const row of rows) {
    const day = new Date(`${String(row.plan_day instanceof Date ? row.plan_day.toISOString() : row.plan_day).slice(0, 10)}T00:00:00Z`).getUTCDay();
    assert.ok(day !== 0 && day !== 6, "never a weekend");
    assert.equal(row.state, "ready");
    assert.equal(row.format, "lesson_shell");
    assert.equal(row.metering.attribution, "platform");
    assert.ok(row.script?.lesson?.steps?.length > 0, "the full template is stored, as a cached artifact is");
    const [script] = rowsOf(await h.db.execute(sql`SELECT status, template FROM generated_lesson_scripts WHERE id::text = ${row.generation_id}`));
    assert.equal(script.status, "reserve", "the artifact lives in the script store as a reserve row, never selected by the serving lookup");
  }
  assert.equal(await sessionCount(h, fam.learnerId), 0, "the filler never creates a session");
  // A second pass is a no-op at the target.
  const again = await fill(fam);
  assert.deepEqual([again.filled, again.skipped], [0, "at_target"]);
});

test("[stub generation] one gate refusal does not end the fill", { skip: SKIP, timeout: 60_000 }, async () => {
  const fam = await seedLearner();
  gateFailNext = 1;
  const recovered = await fill(fam);
  assert.equal(recovered.status, "reserve_fill", JSON.stringify(recovered));
  assert.equal(recovered.filled, 5, "another draft replaces the refused one and every school day is stocked");
  assert.equal(aiRequests.length, 6, "one extra generation for the refused draft");
  assert.equal((await items(fam)).filter((row) => row.state === "ready").length, 5);

  const bounded = await seedLearner();
  gateFailNext = 5;
  aiRequests.length = 0;
  const allRefused = await fill(bounded);
  assert.equal(allRefused.filled, 0, JSON.stringify(allRefused));
  assert.equal(aiRequests.length, 4, "two draft refusals per objective end the fill");
  assert.equal((await items(bounded)).length, 0, "refused drafts are never stored");

  const down = await seedLearner();
  aiBehavior = "fail";
  aiRequests.length = 0;
  const unreachable = await fill(down);
  assert.equal(unreachable.filled, 0, JSON.stringify(unreachable));
  assert.equal(aiRequests.length, 2, "an unreachable provider stops both objective fills at their first call");
  assert.equal((await items(down)).length, 0);
});

test("[stub generation] reserve depth diagnoses approved profile revision changes without invalidating rows", { skip: SKIP, timeout: 60_000 }, async () => {
  const fam = await seedLearner();
  const { learnerAdaptiveProfiles } = h.dbm;
  const [revisionOne] = await h.db.insert(learnerAdaptiveProfiles).values({
    tenantId: fam.tenantId,
    learnerId: fam.learnerId,
    profileVersion: 1,
    enrolledGrade: GRADE,
    targetCurriculumGrade: GRADE,
    accommodations: [],
    reviewStatus: "approved",
    guardianReviewStatus: "acknowledged",
  } as any).returning();
  const beforeRevision = await reserve.currentReserveProfileRevision(h.db, fam.tenantId, fam.learnerId);
  const filled = await fill(fam);
  assert.equal(filled.filled, 5);
  const stocked = (await items(fam)).filter((row) => row.state === "ready");
  assert.equal(stocked.length, 5);

  await h.db.update(learnerAdaptiveProfiles)
    .set({ reviewStatus: "superseded" })
    .where(h.orm.eq(learnerAdaptiveProfiles.id, revisionOne.id));
  await h.db.insert(learnerAdaptiveProfiles).values({
    tenantId: fam.tenantId,
    learnerId: fam.learnerId,
    profileVersion: 2,
    enrolledGrade: GRADE,
    targetCurriculumGrade: GRADE,
    accommodations: [],
    reviewStatus: "approved",
    guardianReviewStatus: "acknowledged",
  } as any);
  const afterRevision = await reserve.currentReserveProfileRevision(h.db, fam.tenantId, fam.learnerId);
  assert.notEqual(afterRevision, beforeRevision, "the approved profile revision is the active reserve pin");

  const depth = await fixtureReserveDepth(fam);
  assert.equal(depth.probe, "reserve_depth");
  assert.equal(depth.claimable, 0);
  assert.deepEqual(depth.mismatch, { profile_revision_changed: stocked.length });
  assert.equal((await items(fam)).filter((row) => row.state === "ready").length, stocked.length, "the diagnostic is read-only");
});

test("[stub generation] reserve depth diagnoses active IEP accommodation changes", { skip: SKIP, timeout: 60_000 }, async () => {
  const fam = await seedLearner();
  const { districtSettings, spedIepPlans, spedIepVersions, brainStates } = h.dbm;
  await h.db.insert(districtSettings).values({
    tenantId: fam.tenantId,
    featureOverrides: { iepCanonicalCutover: true },
  } as any);
  const scope = {
    tenantId: fam.tenantId,
    districtId: fam.tenantId,
    schoolId: fam.tenantId,
    learnerId: fam.learnerId,
  };
  const [plan] = await h.db.insert(spedIepPlans).values({ ...scope, lifecycleState: "active" } as any).returning();
  const [version] = await h.db.insert(spedIepVersions).values({
    ...scope,
    planId: plan.id,
    versionNumber: 1,
    state: "active",
    contentHash: `sha256:${"a".repeat(64)}`,
    reason: "initial",
    effectiveStart: "2020-01-01",
    effectiveEnd: "2099-12-31",
    activatedAt: new Date("2020-01-01T00:00:00Z"),
  } as any).returning();
  await h.db.update(spedIepPlans)
    .set({ activeVersionId: version.id } as any)
    .where(h.orm.eq(spedIepPlans.id, plan.id));
  const beforeDigest = await reserve.currentLearnerContextDigest(h.db, fam.tenantId, fam.learnerId);
  assert.ok(beforeDigest, "the synthetic canonical IEP is in force");
  const filled = await fill(fam);
  assert.equal(filled.filled, 5);
  const stocked = (await items(fam)).filter((row) => row.state === "ready");
  assert.equal(stocked.length, 5);

  await h.db.update(brainStates)
    .set({ activeAccommodations: ["read_aloud"] })
    .where(h.orm.eq(brainStates.learnerId, fam.learnerId));
  const afterDigest = await reserve.currentLearnerContextDigest(h.db, fam.tenantId, fam.learnerId);
  assert.notEqual(afterDigest, beforeDigest);

  const depth = await fixtureReserveDepth(fam);
  assert.equal(depth.probe, "reserve_depth");
  assert.equal(depth.claimable, 0);
  const applicableRows = stocked.filter((row) => row.objective_id === depth.objectiveId);
  assert.deepEqual(depth.mismatch, { learner_context_digest_changed: applicableRows.length });
  assert.equal((await items(fam)).filter((row) => row.state === "ready").length, stocked.length, "the diagnostic is read-only");
});

test("[stub generation] lookahead acceptance: a lesson stored for the NEXT objective is served first, with no model call, when the learner really reaches that objective", { skip: SKIP, timeout: 180_000 }, async () => {
  const fam = await seedLearner();
  const r = await fill(fam);
  assert.equal(r.status, "reserve_fill", JSON.stringify(r));
  const s0 = r.objectiveId!;
  const s1 = r.nextObjectiveId!;
  assert.ok(s0 && s1 && s0 !== s1, JSON.stringify(r));
  const s1Rows = (await items(fam)).filter((x) => x.state === "ready" && x.objective_id === s1);
  assert.equal(s1Rows.length, 2);
  // Between the fill and the start nothing refills (background refill is off
  // in this suite): a refill would rewrite the s1 rows for the start's own
  // cell and hide a mismatch. The rows served below are the ones made ahead.
  // The learner works through the current objective for real: each start is
  // served, answered with the server's own key and completed, until the
  // planner's own pick (the served lesson's objective) is s1.
  const walked: string[] = [];
  let reached: { res: any; modelCalls: number } | null = null;
  for (let i = 0; i < 4 && !reached; i += 1) {
    const before = aiRequests.length;
    const res = await start(fam);
    assert.equal(res.status, 200, res.raw.slice(0, 500));
    const objective = (await storedShell(h, res.body.sessionId)).lesson.skillCode;
    walked.push(objective);
    if (objective === s1) {
      reached = { res, modelCalls: aiRequests.length - before };
      break;
    }
    assert.equal(objective, s0, `before s1 the learner is on the current objective (walk: ${walked.join(" > ")})`);
    await runCorrect(h, fam, res.body.sessionId);
    const done = await complete(h, fam, res.body.sessionId);
    assert.equal(done.status, 200, done.raw.slice(0, 400));
    await clearSuiteCache();
  }
  assert.ok(reached, `the learner reached s1=${s1} (walk: ${walked.join(" > ")})`);
  assert.equal(reached.res.body.serveState, "reserve", `the s1 start was served from the store (walk: ${walked.join(" > ")}; ${reached.res.raw.slice(0, 300)})`);
  assert.ok(s1Rows.some((x) => x.id === reached!.res.body.servingReceipt.reserveItemId), "the served row is one stored ahead for s1");
  assert.equal(reached.modelCalls, 0, "no model call for that start");
  assert.equal((await sessionRow(h, reached.res.body.sessionId)).qualityGateResult.reserve.cause, "stored_first");
});

test("[stub generation] a claim on the current objective leaves the next objective's lessons ready; a changed grounding or digest of the current objective withdraws only its own rows", { skip: SKIP }, async () => {
  const fam = await seedLearner();
  const r = await fill(fam);
  const s0 = r.objectiveId!;
  const s1 = r.nextObjectiveId!;
  const served = await start(fam);
  assert.equal(served.body.serveState, "reserve", served.raw.slice(0, 300));
  const rows = await items(fam);
  const claimed = rows.find((x) => x.id === served.body.servingReceipt.reserveItemId);
  assert.equal(claimed.objective_id, s0, "the start claims a current-objective lesson");
  assert.deepEqual(
    rows.filter((x) => x.state === "ready").map((x) => x.objective_id).sort(),
    [s0, s0, s1, s1].sort(),
    "two current lessons and both next-objective lessons stay ready",
  );
  // The current objective's grounding changes: its own rows go, the next objective's stay.
  const ref = rows.find((x) => x.objective_id === s0 && x.state === "ready");
  const match = {
    tenantId: fam.tenantId, learnerId: fam.learnerId, tutorSlug: TUTOR, format: "lesson_shell" as const,
    objectiveId: s0, gradeTarget: ref.grade_target, rubricVersion: ref.rubric_version, profileRevision: ref.profile_revision,
    learnerContextDigest: ref.learner_context_digest, promptVersion: ref.prompt_version, modelPolicyVersion: ref.model_policy_version,
    safetyPolicyVersion: ref.safety_policy_version, groundingKey: ref.grounding_key,
  };
  assert.deepEqual(await reserve.invalidateMismatched(h.db, { ...match, learnerContextDigest: "sha256:another-context" }), { learner_context_digest_changed: 2 });
  let after = await items(fam);
  assert.deepEqual(after.filter((x) => x.state === "ready").map((x) => x.objective_id), [s1, s1]);
  // A profile change still withdraws every objective's rows.
  assert.deepEqual(await reserve.invalidateMismatched(h.db, { ...match, profileRevision: "rev:another" }), { profile_revision_changed: 2 });
  after = await items(fam);
  assert.equal(after.filter((x) => x.state === "ready").length, 0);
});

test("[stub generation] the filler moves the store with the plan: the objective the plan has left is withdrawn (plan_changed), the new current and next objectives are filled", { skip: SKIP, timeout: 60_000 }, async () => {
  const fam = await seedLearner();
  const first = await fill(fam);
  const s0 = first.objectiveId!;
  const s1 = first.nextObjectiveId!;
  // The learner masters s0: two completed sessions carrying it at mastery,
  // the durable evidence the planner reads (deriveSkillEvidenceState).
  for (const daysAgo of [2, 1]) {
    await seedCompletedEvidence(h, fam, { tutorSku: "ADDON_TUTOR_MATH", subject: "Math", masteryAfter: { [s0]: 95 }, daysAgo });
  }
  aiRequests.length = 0;
  const second = await fill(fam);
  assert.equal(second.status, "reserve_fill", JSON.stringify(second));
  assert.equal(second.objectiveId, s1, "the planner's current pick is now the objective stored ahead");
  const s2 = second.nextObjectiveId!;
  assert.ok(s2 && s2 !== s1 && s2 !== s0, JSON.stringify(second));
  assert.equal(second.offPlanInvalidated, 3, "the three s0 lessons are withdrawn");
  assert.equal(second.filled, 3, "s1 tops up from 2 to 3 (its two stored lessons still match), s2 gets 2");
  assert.equal(aiRequests.length, 3);
  const rows = await items(fam);
  assert.deepEqual(
    rows.filter((x) => x.objective_id === s0).map((x) => [x.state, x.invalidated_reason]),
    Array(3).fill(["invalidated", "plan_changed"]),
  );
  const ready = rows.filter((x) => x.state === "ready");
  assert.deepEqual([ready.filter((x) => x.objective_id === s1).length, ready.filter((x) => x.objective_id === s2).length], [3, 2]);
  assert.equal(new Set(ready.map(day)).size, 5, "five distinct school days");
});

test("[stub generation] the hub and the depth alert count both objectives; a lookahead fill of two is not alerted below the floor", { skip: SKIP }, async () => {
  const fam = await seedLearner();
  const alerts: any[] = [];
  const off = reserve.registerReserveLowDepthAlertHandler((a) => { if (a.learnerId === fam.learnerId) alerts.push(a); });
  try {
    const r = await fill(fam);
    assert.equal(r.filled, 5);
    assert.equal(alerts.length, 0, "3 + 2 ready: the store is above the floor although the next objective holds two");
    const adult = await readiness(h, fam, TUTOR);
    assert.equal(adult.readinessV2.reserve.readyDays, 5, "the hub counts the current and the next objective");
    const metrics = await reserve.emitReserveDepthMetrics(h.db, { tenantId: fam.tenantId });
    const mine = metrics.observed.find((o) => o.learnerId === fam.learnerId && o.tutorSlug === TUTOR);
    assert.deepEqual([mine?.readyLessons, mine?.belowMinimum], [5, false]);
    assert.equal(alerts.length, 0);
    // Only the next objective's two lessons left: below the floor, alerted with the store's total.
    await h.db.execute(sql`UPDATE lesson_reserve_items SET state = 'invalidated', invalidated_reason = 'plan_changed' WHERE learner_id = ${fam.learnerId}::uuid AND objective_id = ${r.objectiveId!}`);
    const metrics2 = await reserve.emitReserveDepthMetrics(h.db, { tenantId: fam.tenantId });
    assert.equal(metrics2.observed.find((o) => o.learnerId === fam.learnerId && o.tutorSlug === TUTOR)?.readyLessons, 2);
    assert.deepEqual(alerts.map((a) => a.readyLessons), [2]);
  } finally {
    off();
  }
});

test("[stub generation] the lookahead fields are honoured only for the internal filler: a parent's start ignores them, and a malformed filler request is refused", { skip: SKIP }, async () => {
  const fam = await seedLearner();
  const r = await fill(fam);
  const s0 = r.objectiveId!;
  const res = await start(fam, { reserveFill: true, reserveShare: "next", reserveAssumeMastered: [s0] });
  assert.equal(res.status, 200, res.raw.slice(0, 300));
  assert.equal(res.body.serveState, "reserve");
  assert.equal((await storedShell(h, res.body.sessionId)).lesson.skillCode, s0, "a parent's start is planned on the learner's real evidence");
  const { expectedInternalServiceToken } = await import("../src/lib/tenant.js");
  const filler = { "x-internal-service": reserve.RESERVE_FILL_SERVICE_NAME, "x-service-token": expectedInternalServiceToken(), "x-tenant-id": fam.tenantId };
  for (const bad of [{ reserveAssumeMastered: "math" }, { reserveAssumeMastered: [1] }, { reserveAssumeMastered: ["a", "b", "c", "d", "e"] }, { reserveShare: "later" }]) {
    const refused = await h.app.inject({
      method: "POST", url: "/api/learning/lesson-shell/prepare", headers: filler,
      payload: { learnerId: fam.learnerId, tutorSlug: TUTOR, mode: "lesson", reserveFill: true, ...bad },
    });
    assert.equal(refused.statusCode, 400, `${JSON.stringify(bad)}: ${refused.body.slice(0, 200)}`);
    assert.equal(refused.json().code, "invalid_reserve_fill_request");
  }
  assert.equal((await items(fam)).length, 5, "a refused request stores nothing");
});

test("[stub generation] a depth probe counts only what the next lesson start would claim, for the current objective, and stores nothing", { skip: SKIP }, async () => {
  const fam = await seedLearner();
  const r = await fill(fam);
  assert.equal(r.filled, 5);
  const { expectedInternalServiceToken } = await import("../src/lib/tenant.js");
  const filler = { "x-internal-service": reserve.RESERVE_FILL_SERVICE_NAME, "x-service-token": expectedInternalServiceToken(), "x-tenant-id": fam.tenantId };
  const depth = await h.app.inject({
    method: "POST", url: "/api/learning/lesson-shell/prepare", headers: filler,
    payload: { learnerId: fam.learnerId, tutorSlug: TUTOR, mode: "lesson", reserveFill: true, reserveShare: "depth" },
  });
  assert.equal(depth.statusCode, 200, depth.body.slice(0, 300));
  assert.deepEqual(depth.json(), { status: "reserve_depth", claimable: reserve.RESERVE_CURRENT_OBJECTIVE_LESSONS, mismatch: {}, objectiveId: r.objectiveId });
  assert.equal((await items(fam)).length, 5, "the probe stores nothing");
  assert.equal(await sessionCount(h, fam.learnerId), 0, "the probe starts no session");
});

test("[stub generation] a stored lesson is served first, even with the model down: 200, serveState reserve, its own generation, an ordinary session, no model call", { skip: SKIP }, async () => {
  const fam = await seedLearner();
  await fill(fam);
  const before = await items(fam);
  aiBehavior = "fail";
  aiRequests.length = 0;
  const res = await start(fam);
  assert.equal(res.status, 200, res.raw.slice(0, 500));
  assert.deepEqual([res.body.status, res.body.contentSource, res.body.serveState], ["ready", "generated", "reserve"]);
  assert.equal(aiRequests.length, 0, "a stored lesson is served without asking the model");
  const oldest = before[0];
  assert.deepEqual(res.body.servingReceipt, {
    origin: "reserve_generation",
    reserveItemId: oldest.id,
    generationId: oldest.generation_id,
    contentHash: oldest.content_hash,
    contentGeneratedAt: new Date(oldest.created_at).toISOString(),
  });
  // The claimed row names the session; the learner is charged now.
  const after = await items(fam);
  const claimed = after.find((x) => x.id === oldest.id);
  assert.deepEqual([claimed.state, claimed.claimed_session_id], ["claimed", res.body.sessionId]);
  assert.equal(claimed.metering.attribution, "learner");
  assert.equal(after.filter((x) => x.state === "ready").length, 4);
  // The session is an ordinary generated session pointing at the reserve's generation.
  const row = await sessionRow(h, res.body.sessionId);
  assert.equal(row.contentSource, "generated");
  assert.equal(row.generatedScriptId, oldest.generation_id);
  assert.equal(row.contentHash, oldest.content_hash);
  assert.equal(row.qualityGateResult.servingReceipt.origin, "reserve_generation");
  assert.equal(row.qualityGateResult.serveState, "reserve");
  assert.equal(row.qualityGateResult.reserve.cause, "stored_first");
  assert.equal(row.qualityGateResult.reserve.freshReason, null);
  // Answer isolation: the wire lesson is the client projection (no server-held keys).
  const shell = await storedShell(h, res.body.sessionId);
  assert.equal(shell.lesson.steps.length, oldest.script.lesson.steps.length);
  const audit = rowsOf(await h.db.execute(sql`SELECT details FROM audit_events WHERE event_type = 'LESSON_RESERVE_CLAIMED' AND resource_id = ${oldest.id}`));
  assert.equal(audit.length, 1, "the claim (and the charge) is audited");
  assert.equal(audit[0].details.cause, "stored_first");
});

test("reserve fill refuses a rejected candidate and the next reviewed candidate serves from the signed verdict cache", { skip: SKIP, timeout: 30_000 }, async () => {
  const fam = await seedLearner();
  enableReserveReview();
  rejectTitle = reviewFixtureTitle(1);
  const [firstSchoolDay] = await reserve.upcomingSchoolDays(h.db, fam.learnerId, 1);

  const result = await fill(fam);
  assert.equal(result.status, "reserve_fill", JSON.stringify(result));
  assert.equal(result.filled, 5, "a replacement draft stocks the day that received a rejected draft");
  assert.equal(aiRequests.length, 6, "the fill uses one extra generation for the rejected draft");
  assert.ok(reviewCalls.some(({ stage, title }) => stage === "rubric_judge" && title === rejectTitle), "the rejected candidate was reviewed at fill time");
  const reserveRows = await items(fam);
  const replacement = reserveRows.find((row) => row.state === "ready" && row.objective_id === result.objectiveId && day(row) === firstSchoolDay);
  assert.equal(replacement?.script.lesson.title, reviewFixtureTitle(2), "the next draft stocks the same school day");
  assert.ok(reserveRows.every((row) => row.script.lesson.title !== rejectTitle), "the rejected candidate never entered the reserve");
  const verdicts = rowsOf(await h.db.execute(sql`
    SELECT lesson_digest, verdict_id, outcome FROM redteam_review_verdicts WHERE tenant_id = ${fam.tenantId}
  `));
  assert.ok(verdicts.some((row) => row.outcome === "rejected"), "the reviewer returned a signed rejection");

  aiBehavior = "fail";
  const reviewCount = reviewCalls.length;
  const served = await start(fam);
  assert.equal(served.status, 200, served.raw.slice(0, 500));
  assert.equal(served.body.serveState, "reserve");
  const claimed = reserveRows.find((row) => row.id === served.body.servingReceipt.reserveItemId);
  assert.ok(claimed, "the start claimed a row stored by the fill");
  const receipt = claimed.quality_gate_result.reserveGateReview;
  assert.ok(receipt?.lessonDigest && receipt?.verdictId, "the row pins the reviewed digest and verdict");
  assert.ok(verdicts.some((row) => row.lesson_digest === receipt.lessonDigest && row.verdict_id === receipt.verdictId && row.outcome === "passed"), "the pinned verdict was cached before serve");
  const session = await sessionRow(h, served.body.sessionId);
  assert.equal(session.qualityGateResult.unifiedEnvelopeGate.verdictId, receipt.verdictId);
  assert.equal(reviewCalls.length, reviewCount, "serve reused the fill verdict with zero reviewer calls");
});

test("a passed reserve candidate is claimable while the rest of the fill is pending", { skip: SKIP, timeout: 30_000 }, async () => {
  const fam = await seedLearner();
  enableReserveReview();
  const secondStarted = Promise.withResolvers<void>();
  const releaseSecond = Promise.withResolvers<void>();
  beforeGenerationReply = async (callIndex) => {
    if (callIndex !== 2) return;
    secondStarted.resolve();
    await releaseSecond.promise;
  };

  const filling = fill(fam);
  try {
    await Promise.race([
      secondStarted.promise,
      filling.then(() => assert.fail("the fill finished before starting its second candidate")),
    ]);
    const ready = (await items(fam)).filter((row) => row.state === "ready");
    assert.equal(ready.length, 1, "the passed row is visible before the next candidate finishes");
    aiBehavior = "fail";
    const served = await start(fam);
    assert.equal(served.status, 200, served.raw.slice(0, 500));
    assert.equal(served.body.serveState, "reserve");
    assert.equal(served.body.servingReceipt.reserveItemId, ready[0].id);
  } finally {
    releaseSecond.resolve();
    await filling;
  }
});

test("enforced review hides unreviewed reserve titles from the hub and alternate tutor offers", { skip: SKIP, timeout: 30_000 }, async () => {
  const fam = await seedLearner();
  const filled = await fill(fam);
  assert.equal(filled.filled, 5);
  const before = await items(fam);
  const scope = { tenantId: fam.tenantId, learnerId: fam.learnerId, profileRevision: before[0].profile_revision };
  const depth = () => reserve.reserveDepthByTutor(h.db, scope);
  const offers = () => reserve.readyTutorsFor(h.db, { ...scope, excludeTutorSlug: "spark", subjectOf: (slug) => slug === TUTOR ? "Math" : null });
  assert.equal((await depth()).get(TUTOR)?.readyLessons, 5);
  assert.ok((await offers()).some((offer) => offer.tutorSlug === TUTOR && offer.nextLessonTitle));

  enableReserveReview();
  assert.equal((await depth()).has(TUTOR), false);
  assert.equal((await offers()).some((offer) => offer.tutorSlug === TUTOR), false);
  assert.equal((await items(fam)).filter((row) => row.state === "ready").length, 5, "a readiness read must not mutate the reserve");
  assert.equal(await sessionCount(h, fam.learnerId), 0);
  assert.equal(reviewCalls.length, 0);
});

test("enforced reserve claims invalidate legacy rows with no review receipt", { skip: SKIP, timeout: 30_000 }, async () => {
  const fam = await seedLearner();
  const filled = await fill(fam);
  assert.ok(filled.filled > 0, JSON.stringify(filled));
  enableReserveReview();
  aiBehavior = "fail";

  const refused = await start(fam);
  assert.equal(refused.status, 503, refused.raw.slice(0, 500));
  assert.equal(refused.body.code, "lesson_generation_unavailable");
  assert.equal(reviewCalls.length, 0, "no legacy row went through the serve gate");
  assert.equal(await sessionCount(h, fam.learnerId), 0);
  const rowsAfter = await items(fam);
  assert.ok(rowsAfter.some((row) => row.state === "invalidated" && row.objective_id === filled.objectiveId));
  assert.ok(rowsAfter.every((row) => row.state !== "claimed"));
});

test("[stub generation] bridge with the authored fallback on (fresh first, production today): fresh deadline exceeded → the reserve lesson; the late fresh result is cached, never swapped into the open session", { skip: SKIP, timeout: 30_000 }, async (t) => {
  const fam = await seedLearner();
  await fill(fam);
  const before = await items(fam);
  // Stored-first serving applies only where lessons are generated-only; with
  // the authored fallback on, a fresh generation is still tried first.
  configureBridge(fam.tenantId, "true");
  process.env.LESSON_FRESH_DEADLINE_MS = "250";
  aiRequests.length = 0;
  let releaseGeneration!: () => void;
  generationHold = new Promise<void>((resolve) => { releaseGeneration = resolve; });
  t.after(() => {
    releaseGeneration();
    generationHold = undefined;
  });
  // The request must finish while the fresh generation is still blocked.
  const res = await start(fam);
  assert.equal(res.status, 200, res.raw.slice(0, 500));
  assert.equal(res.body.serveState, "reserve");
  assert.equal(res.body.servingReceipt.reserveItemId, before[0].id);
  assert.equal(aiRequests.length, 1, "the fresh generation was attempted before serving the reserve");
  const servedRow = await sessionRow(h, res.body.sessionId);
  assert.equal(servedRow.qualityGateResult.reserve.cause, "fresh_deadline");
  releaseGeneration();
  // Wait for the late result to land.
  let cached: any[] = [];
  for (let i = 0; i < 40 && cached.length === 0; i += 1) {
    await new Promise((r) => setTimeout(r, 100));
    cached = rowsOf(await h.db.execute(sql`SELECT id FROM generated_lesson_scripts WHERE status = 'active' AND grounding_key = ${before[0].grounding_key}`));
  }
  assert.equal(cached.length, 1, "the late fresh result was stored as a cached artifact");
  const afterRow = await sessionRow(h, res.body.sessionId);
  assert.equal(afterRow.generatedScriptId, before[0].generation_id, "the open session still serves the reserve generation");
  assert.equal(afterRow.contentHash, servedRow.contentHash);
  assert.notEqual(afterRow.generatedScriptId, cached[0].id);
});

test("[stub generation] empty reserve → today's 503 lesson_generation_unavailable, with readyTutors naming subjects that can start", { skip: SKIP }, async () => {
  const fam = await seedLearner();
  // A ready reserve for nova; then a start for spark (no reserve) fails.
  await fill(fam);
  aiBehavior = "fail";
  const res = await prepare(h, fam, { tutorSlug: "spark", conceptId: "science.cells.plant-animal", startFresh: true });
  assert.equal(res.status, 503, res.raw.slice(0, 400));
  assert.deepEqual([res.body.code, res.body.state, res.body.retryable, res.body.serveState], ["lesson_generation_unavailable", "preparing", true, "withheld"]);
  assert.ok(Array.isArray(res.body.readyTutors) && res.body.readyTutors.length >= 1 && res.body.readyTutors.length <= 3);
  const nova = res.body.readyTutors.find((t: any) => t.tutorSlug === TUTOR);
  assert.ok(nova, JSON.stringify(res.body.readyTutors));
  assert.equal(nova.subject, "Math");
  assert.equal(typeof nova.nextLessonTitle, "string");
  assert.equal(await sessionCount(h, fam.learnerId), 0);
  // And a learner with nothing ready anywhere gets the 503 without readyTutors.
  const bare = await seedLearner();
  const none = await start(bare);
  assert.equal(none.status, 503);
  assert.equal(none.body.code, "lesson_generation_unavailable");
  assert.equal(none.body.readyTutors, undefined);
});

test("[stub generation] a provider refusal with nothing stored queues a refill for the next start", { skip: SKIP, timeout: 60_000 }, async () => {
  const fam = await seedLearner();
  assert.equal((await items(fam)).length, 0);
  process.env.AIVO_LESSON_RESERVE_REFILL = "on";
  failNext = 1;
  const refused = await start(fam);
  assert.equal(refused.status, 503, refused.raw.slice(0, 500));
  assert.deepEqual([refused.body.code, refused.body.retryable], ["lesson_generation_unavailable", true]);
  assert.equal(await sessionCount(h, fam.learnerId), 0, "a refusal opens no session");
  await reserve.reserveIdle();
  const ready = (await items(fam)).filter((x) => x.state === "ready");
  assert.equal(ready.length, reserve.RESERVE_CURRENT_OBJECTIVE_LESSONS, "the refusal filled this objective's share of the store");
  // The next start needs no model at all: it is served from what the refusal stored.
  aiBehavior = "fail";
  const served = await start(fam);
  assert.equal(served.status, 200, served.raw.slice(0, 500));
  assert.equal(served.body.serveState, "reserve");
  assert.ok(ready.some((x) => x.id === served.body.servingReceipt.reserveItemId), "served one of the rows the refusal stored");
  await reserve.reserveIdle();
  await clearSuiteCache();
});

test("[stub generation] a lesson the filler has stored can be claimed while the fill is still generating the next one", { skip: SKIP, timeout: 60_000 }, async (t) => {
  // Staging deploy 48121475955: the Focus start came three seconds after the
  // fixture's own start had queued a fill, and its retry 35 s later. A fill
  // made all its lessons inside one transaction, so with real generation
  // (10-25 s a lesson) no stored lesson could be claimed until the last one
  // was made, and both starts were refused.
  const fam = await seedLearner();
  process.env.AIVO_LESSON_RESERVE_REFILL = "on";
  let releaseReserve!: () => void;
  reserveHold = new Promise<void>((resolve) => { releaseReserve = resolve; });
  reservePass = 1;
  t.after(async () => {
    releaseReserve();
    reserveHold = undefined;
    await reserve.reserveIdle();
    await clearSuiteCache();
  });
  // The start's own generation fails with nothing stored: it is refused and queues a fill.
  failNext = 1;
  const refused = await start(fam);
  assert.equal(refused.status, 503, refused.raw.slice(0, 500));
  // The fill asks for its second lesson only after the first was stored.
  await until(() => aiRequests.filter(isReserveGeneration).length >= 2, "the fill's second generation");
  aiBehavior = "fail";
  const served = await start(fam);
  assert.equal(served.status, 200, served.raw.slice(0, 500));
  assert.equal(served.body.serveState, "reserve", "served the lesson the running fill had already stored");
  releaseReserve();
  reserveHold = undefined;
  await reserve.reserveIdle();
});

test("[stub generation] a fill asked for while another fill of the same learner and subject runs is kept, not dropped: the nightly pass stocks the current and the next objective once the running fill ends", { skip: SKIP, timeout: 60_000 }, async (t) => {
  // A fill of one learner and subject ran alone and answered any other
  // request "busy", which was never run: the nightly pass (or the internal
  // fill route) arriving during a refusal's fill stocked neither objective,
  // and the runner did not even ask for the next one.
  const fam = await seedLearner();
  process.env.AIVO_LESSON_RESERVE_REFILL = "on";
  let releaseReserve!: () => void;
  reserveHold = new Promise<void>((resolve) => { releaseReserve = resolve; });
  t.after(async () => {
    releaseReserve();
    reserveHold = undefined;
    await reserve.reserveIdle();
    await clearSuiteCache();
  });
  failNext = 1;
  const refused = await start(fam);
  assert.equal(refused.status, 503, refused.raw.slice(0, 500));
  await until(() => aiRequests.some(isReserveGeneration), "the refusal's fill to start generating");
  const nightly = await runner.driveShellReserveFill(h.app, h.db, { tenantId: fam.tenantId, learnerId: fam.learnerId, tutorSlug: TUTOR, trigger: "nightly" });
  assert.equal(nightly.skipped, "busy", "the refusal's fill still holds the pair");
  assert.ok(nightly.nextObjectiveId, "the runner still asked for the next objective");
  releaseReserve();
  reserveHold = undefined;
  await reserve.reserveIdle();
  const ready = (await items(fam)).filter((x) => x.state === "ready");
  const byObjective = new Map<string, number>();
  for (const row of ready) byObjective.set(row.objective_id, (byObjective.get(row.objective_id) ?? 0) + 1);
  assert.deepEqual(
    [byObjective.get(nightly.objectiveId!), byObjective.get(nightly.nextObjectiveId!)],
    [reserve.RESERVE_CURRENT_OBJECTIVE_LESSONS, reserve.RESERVE_NEXT_OBJECTIVE_LESSONS],
    `the current and the next objective are both stocked: ${JSON.stringify([...byObjective])}`,
  );
});

test("pause → lesson_generation_paused; nothing is claimed and the filler fills nothing", { skip: SKIP }, async () => {
  const fam = await seedLearner();
  await fill(fam);
  configure("paused");
  aiRequests.length = 0;
  const res = await start(fam);
  assert.equal(res.status, 503, res.raw.slice(0, 300));
  assert.equal(res.body.code, "lesson_generation_paused");
  assert.equal(aiRequests.length, 0);
  assert.deepEqual((await items(fam)).map((x) => x.state), Array(5).fill("ready"));
  const r = await runner.driveShellReserveFill(h.app, h.db, { tenantId: fam.tenantId, learnerId: fam.learnerId, tutorSlug: TUTOR, trigger: "nightly" });
  assert.equal(r.status, "lesson_generation_paused");
  assert.equal(aiRequests.length, 0);
});

test("discovery hold → the hold answers; nothing is claimed, and nothing is filled under the hold", { skip: SKIP }, async () => {
  const fam = await seedLearner();
  await fill(fam);
  await manageDiscovery(h.db, fam.tenantId, fam.learnerId);
  aiBehavior = "fail";
  aiRequests.length = 0;
  const res = await start(fam);
  assert.equal(res.body.status, "missing_brain", res.raw.slice(0, 300));
  assert.equal(aiRequests.length, 0);
  assert.deepEqual((await items(fam)).map((x) => x.state), Array(5).fill("ready"));
  const held = await seedLearner();
  await manageDiscovery(h.db, held.tenantId, held.learnerId);
  aiBehavior = "ok";
  const r = await runner.driveShellReserveFill(h.app, h.db, { tenantId: held.tenantId, learnerId: held.learnerId, tutorSlug: TUTOR, trigger: "discovery_release" });
  assert.notEqual(r.status, "reserve_fill");
  assert.equal((await items(held)).length, 0);
  // The service-level guard holds too.
  const cell = { tutorSlug: TUTOR } as any;
  const direct = await reserve.fillShellReserve(h.db, { tenantId: held.tenantId, learnerId: held.learnerId, tutorSlug: TUTOR, subject: "Math", profileRevision: "none", cell, trigger: "nightly" });
  assert.equal(direct.skipped, "discovery_hold");
});

test("[stub generation] two concurrent prepares: each claims exactly one distinct row; the same Idempotency-Key claims once and returns one session", { skip: SKIP }, async () => {
  const fam = await seedLearner();
  await fill(fam);
  aiBehavior = "fail";
  const [a, b] = await Promise.all([start(fam), start(fam)]);
  assert.equal(a.status, 200, a.raw.slice(0, 300));
  assert.equal(b.status, 200, b.raw.slice(0, 300));
  assert.notEqual(a.body.servingReceipt.reserveItemId, b.body.servingReceipt.reserveItemId, "two starts never share one row");
  const claimed = (await items(fam)).filter((x) => x.state === "claimed");
  assert.equal(claimed.length, 2);
  assert.deepEqual(new Set(claimed.map((x) => x.claimed_session_id)), new Set([a.body.sessionId, b.body.sessionId]));

  const fam2 = await seedLearner();
  aiBehavior = "ok";
  await fill(fam2);
  aiBehavior = "fail";
  const key = { "idempotency-key": `rsv-${fam2.learnerId}` };
  const [c, d] = await Promise.all([start(fam2, {}, key), start(fam2, {}, key)]);
  assert.equal(c.status, 200, c.raw.slice(0, 300));
  assert.equal(d.status, 200, d.raw.slice(0, 300));
  assert.equal(c.body.sessionId, d.body.sessionId, "the same request returns the same claimed session");
  const claimed2 = (await items(fam2)).filter((x) => x.state === "claimed");
  assert.equal(claimed2.length, 1, "never two claims");
  assert.equal(await sessionCount(h, fam2.learnerId), 1);
  // A later retry with the key replays the same session.
  const e = await start(fam2, {}, key);
  assert.equal(e.body.sessionId, c.body.sessionId);
  assert.equal(e.body.serveState, "reserve");
});

test("[stub generation] a profile revision change invalidates the reserve: never served, typed reason, and the 503 answers", { skip: SKIP }, async () => {
  const fam = await seedLearner();
  await fill(fam);
  // A new approved brain version is a new profile revision.
  await h.db.insert(h.dbm.brainStates).values({
    tenantId: fam.tenantId, learnerId: fam.learnerId, masteryLevels: {}, functioningLevelProfile: { level: "STANDARD" },
    activeAccommodations: [], curriculumAlignment: { grade_band: GRADE, delivery_level: DELIVERY }, approvalStatus: "approved", version: 2,
  } as any);
  aiBehavior = "fail";
  const res = await start(fam);
  assert.equal(res.status, 503, res.raw.slice(0, 300));
  assert.equal(res.body.code, "lesson_generation_unavailable");
  const rows = await items(fam);
  assert.deepEqual(rows.map((x) => [x.state, x.invalidated_reason]), Array(5).fill(["invalidated", "profile_revision_changed"]));
  assert.equal(rows.some((x) => x.claimed_session_id), false);
});

test("the sweep expires, invalidates version changes and retired artifacts, and releases abandoned claims", { skip: SKIP }, async () => {
  const fam = await seedLearner();
  await fill(fam);
  const [a, b, c] = await items(fam);
  await h.db.execute(sql`UPDATE lesson_reserve_items SET expires_at = now() - interval '1 minute' WHERE id = ${a.id}::uuid`);
  await h.db.execute(sql`UPDATE generated_lesson_scripts SET retired_at = now(), retirement_reason = 'content_review_revoked' WHERE id::text = ${b.generation_id}`);
  await h.db.execute(sql`UPDATE lesson_reserve_items SET state = 'claimed', claimed_at = now() - interval '1 hour' WHERE id = ${c.id}::uuid`);
  const stats = await reserve.sweepReserveOnce(h.db, { tenantId: fam.tenantId });
  assert.equal(stats.expired, 1);
  assert.equal(stats.invalidated.content_review_revoked, 1);
  assert.equal(stats.released, 1);
  const rows = Object.fromEntries((await items(fam)).map((x) => [x.id, [x.state, x.invalidated_reason]]));
  assert.deepEqual(rows[a.id], ["expired", null]);
  assert.deepEqual(rows[b.id], ["invalidated", "content_review_revoked"]);
  assert.deepEqual(rows[c.id], ["ready", null]);
  // A prompt-version / safety-policy change is a sweep invalidation too.
  process.env.AIVO_LESSON_SAFETY_POLICY_VERSION = "lesson-safety-policy/2";
  try {
    const s2 = await reserve.sweepReserveOnce(h.db, { tenantId: fam.tenantId });
    assert.equal(s2.invalidated.safety_policy_changed, 3, "every row still ready: the released claim and the two untouched");
  } finally {
    delete process.env.AIVO_LESSON_SAFETY_POLICY_VERSION;
  }
});

/** Learner Experience V2: the tenant flag on, and a client that declares both V2 keys. */
const V2_CAPS = { learner_experience_v2: true, supported_activity_contract: "v2" };
async function enableTenantV2(fam: Family) {
  await h.db.insert(h.dbm.districtSettings).values({ tenantId: fam.tenantId, featureOverrides: { learnerExperienceV2: true } } as any);
}

test("[stub generation] V1 and V2 are separate namespaces at invalidation: a V2 match leaves V1 rows ready; obsolete prompt versions within a version, and profile/safety changes, still withdraw", { skip: SKIP, timeout: 60_000 }, async () => {
  const fam = await seedLearner();
  await fill(fam);
  const rows = await items(fam);
  assert.equal(rows.length, 5);
  assert.ok(rows.every((x) => x.prompt_version === LESSON_PROMPT_VERSION), "the filler stocked V1 rows");
  const ref = rows[0];
  const v1Match = {
    tenantId: fam.tenantId, learnerId: fam.learnerId, tutorSlug: TUTOR, format: "lesson_shell" as const,
    objectiveId: ref.objective_id, gradeTarget: ref.grade_target, rubricVersion: ref.rubric_version, profileRevision: ref.profile_revision,
    learnerContextDigest: ref.learner_context_digest, promptVersion: ref.prompt_version, modelPolicyVersion: ref.model_policy_version,
    safetyPolicyVersion: ref.safety_policy_version, groundingKey: ref.grounding_key,
  };
  // The V2 cell of the same objective: another prompt version and another grounding key.
  const v2Match = { ...v1Match, promptVersion: LESSON_PROMPT_VERSION_V2, groundingKey: "sha256:the-v2-cell" };
  assert.deepEqual(await reserve.invalidateMismatched(h.db, v2Match), {}, "a V2 match withdraws no V1 row");
  assert.equal((await items(fam)).filter((x) => x.state === "ready").length, 5);
  // An obsolete V1 prompt version is still withdrawn by a V1 match, and an obsolete V2 one by a V2 match.
  await h.db.execute(sql`UPDATE lesson_reserve_items SET prompt_version = 'lesson-shell/2.6.0' WHERE id = ${rows[1].id}::uuid`);
  await h.db.execute(sql`UPDATE lesson_reserve_items SET prompt_version = 'lesson-shell/2.9.0-v2' WHERE id = ${rows[2].id}::uuid`);
  assert.deepEqual(await reserve.invalidateMismatched(h.db, v2Match), { prompt_version_changed: 1 });
  assert.deepEqual(await reserve.invalidateMismatched(h.db, v1Match), { prompt_version_changed: 1 });
  const byId = Object.fromEntries((await items(fam)).map((x) => [x.id, [x.state, x.invalidated_reason]]));
  assert.deepEqual(byId[rows[1].id], ["invalidated", "prompt_version_changed"]);
  assert.deepEqual(byId[rows[2].id], ["invalidated", "prompt_version_changed"]);
  // Safety, model-policy and profile changes cross the versions.
  assert.deepEqual(await reserve.invalidateMismatched(h.db, { ...v2Match, safetyPolicyVersion: "lesson-safety-policy/next" }), { safety_policy_changed: 3 });
  assert.equal((await items(fam)).filter((x) => x.state === "ready").length, 0);
  const fam2 = await seedLearner();
  await fill(fam2);
  const ref2 = (await items(fam2))[0];
  const v2Match2 = { ...v2Match, tenantId: fam2.tenantId, learnerId: fam2.learnerId, objectiveId: ref2.objective_id, profileRevision: ref2.profile_revision, learnerContextDigest: ref2.learner_context_digest };
  assert.deepEqual(await reserve.invalidateMismatched(h.db, { ...v2Match2, modelPolicyVersion: "lesson-model-policy/next" }), { model_policy_changed: 5 });
  const fam3 = await seedLearner();
  await fill(fam3);
  const ref3 = (await items(fam3))[0];
  const v2Match3 = { ...v2Match, tenantId: fam3.tenantId, learnerId: fam3.learnerId, objectiveId: ref3.objective_id, learnerContextDigest: ref3.learner_context_digest };
  assert.deepEqual(await reserve.invalidateMismatched(h.db, { ...v2Match3, profileRevision: "rev:another" }), { profile_revision_changed: 5 });
});

test("the sweep keeps the current V1 and V2 prompt versions and withdraws an obsolete one of either", { skip: SKIP, timeout: 60_000 }, async () => {
  const fam = await seedLearner();
  await fill(fam);
  const [a, b, c] = await items(fam);
  await h.db.execute(sql`UPDATE lesson_reserve_items SET prompt_version = ${LESSON_PROMPT_VERSION_V2} WHERE id = ${a.id}::uuid`);
  await h.db.execute(sql`UPDATE lesson_reserve_items SET prompt_version = 'lesson-shell/2.9.0-v2' WHERE id = ${b.id}::uuid`);
  await h.db.execute(sql`UPDATE lesson_reserve_items SET prompt_version = 'lesson-shell/2.6.0' WHERE id = ${c.id}::uuid`);
  const stats = await reserve.sweepReserveOnce(h.db, { tenantId: fam.tenantId });
  assert.equal(stats.invalidated.prompt_version_changed, 2);
  const byId = Object.fromEntries((await items(fam)).map((x) => [x.id, [x.state, x.invalidated_reason]]));
  assert.deepEqual(byId[a.id], ["ready", null], "the current V2 prompt version is kept");
  assert.deepEqual(byId[b.id], ["invalidated", "prompt_version_changed"]);
  assert.deepEqual(byId[c.id], ["invalidated", "prompt_version_changed"]);
  assert.equal((await items(fam)).filter((x) => x.state === "ready").length, 3);
});

test("[stub generation] V2 start with the model down: the V2 claim does not withdraw approved V1 stock, so the explicit V1 fallback serves it instead of a 503", { skip: SKIP, timeout: 60_000 }, async () => {
  const fam = await seedLearner();
  await enableTenantV2(fam);
  await fill(fam);
  assert.ok((await items(fam)).every((x) => x.prompt_version === LESSON_PROMPT_VERSION && x.state === "ready"));
  aiBehavior = "fail";
  const res = await start(fam, { clientCapabilities: V2_CAPS });
  assert.equal(res.status, 200, res.raw.slice(0, 500));
  assert.deepEqual([res.body.contentSource, res.body.serveState], ["generated", "reserve"]);
  const after = await items(fam);
  assert.equal(after.filter((x) => x.invalidated_reason === "prompt_version_changed").length, 0, "no V1 row was withdrawn as prompt_version_changed");
  const claimed = after.find((x) => x.id === res.body.servingReceipt.reserveItemId);
  assert.deepEqual([claimed.state, claimed.prompt_version], ["claimed", LESSON_PROMPT_VERSION]);
  assert.equal(after.filter((x) => x.state === "ready").length, 4);
  assert.equal((await storedShell(h, res.body.sessionId)).experienceVersion, "v1", "a V1 reserve lesson is pinned V1");
});

test("[stub generation] V2 start: the background refill stocks the V2 namespace the V2 claim reads, not V1", { skip: SKIP, timeout: 60_000 }, async () => {
  const fam = await seedLearner();
  await enableTenantV2(fam);
  configureBridge(fam.tenantId);
  process.env.AIVO_LESSON_RESERVE_REFILL = "on";
  failNext = 1;
  const refused = await start(fam, { clientCapabilities: V2_CAPS });
  assert.equal(refused.status, 503, refused.raw.slice(0, 400));
  assert.equal(refused.body.code, "lesson_generation_unavailable");
  await reserve.reserveIdle();
  const rows = (await items(fam)).filter((x) => x.state === "ready");
  assert.ok(rows.length >= 1, "the refusal scheduled a fill");
  assert.deepEqual([...new Set(rows.map((x) => x.prompt_version))], [LESSON_PROMPT_VERSION_V2], "the refill keyed its rows on the resolved V2 version");
  // The V2 claim reads what the V2 fill stored: the row's plan is the cell's
  // own (the grounding key carries its digest), so the claim serves it.
  aiBehavior = "fail";
  const served = await start(fam, { clientCapabilities: V2_CAPS });
  assert.equal(served.status, 200, served.raw.slice(0, 400));
  assert.equal(served.body.serveState, "reserve", "a V2-filled row is claimable by the V2 claim");
  await clearSuiteCache();
});

test("[stub generation] resume returns the exact claimed generation; Today-style resume by session id too", { skip: SKIP }, async () => {
  const fam = await seedLearner();
  await fill(fam);
  aiBehavior = "fail";
  const served = await start(fam);
  assert.equal(served.body.serveState, "reserve");
  const shellBefore = await storedShell(h, served.body.sessionId);
  aiBehavior = "ok";
  const resumed = await prepare(h, fam, { tutorSlug: TUTOR, mode: "lesson", resumeSessionId: served.body.sessionId });
  assert.equal(resumed.status, 200, resumed.raw.slice(0, 300));
  assert.equal(resumed.body.sessionId, served.body.sessionId);
  assert.equal(resumed.body.serveState, "reserve");
  assert.equal(resumed.body.servingReceipt.generationId, served.body.servingReceipt.generationId);
  assert.deepEqual(resumed.body.lesson.steps.map((s: any) => s.id), served.body.lesson.steps.map((s: any) => s.id));
  const shellAfter = await storedShell(h, served.body.sessionId);
  assert.equal(shellAfter.templateId, shellBefore.templateId);
  assert.equal((await items(fam)).filter((x) => x.state === "claimed").length, 1, "a resume never claims again");
});

test("[stub generation] a reserve lesson's independent check produces normal evidence (no credit for being served)", { skip: SKIP }, async () => {
  const fam = await seedLearner();
  await fill(fam);
  aiBehavior = "fail";
  const served = await start(fam);
  assert.equal(served.body.serveState, "reserve");
  const untouched = await sessionRow(h, served.body.sessionId);
  assert.ok(untouched.masteryAfter === null || Object.keys(untouched.masteryAfter).length === 0, "being served earns nothing");
  assert.equal(untouched.xpEarned ?? 0, 0);
  const seen = await runCorrect(h, fam, served.body.sessionId);
  assert.ok(seen.length > 0);
  assert.ok(seen.some((o) => o.isCheck), "the independent check ran");
  assert.ok(seen.filter((o) => o.isCheck).every((o) => o.result === "correct"));
  const done = await complete(h, fam, served.body.sessionId);
  assert.equal(done.status, 200, done.raw.slice(0, 400));
  const row = await sessionRow(h, served.body.sessionId);
  assert.equal(row.status, "COMPLETED");
  assert.ok(row.masteryAfter && Object.keys(row.masteryAfter).length > 0, "mastery evidence from the learner's own work");
  // Adult lesson detail labels the provenance ("Prepared ahead (generated)" + the generated date).
  const summary = await call(h, fam.parentToken, "GET", `/api/learning/learners/${fam.learnerId}/sessions/${served.body.sessionId}/adaptive-summary`);
  assert.equal(summary.status, 200, summary.raw.slice(0, 300));
  assert.deepEqual(summary.body.contentProvenance, {
    origin: "reserve_generation",
    label: "Prepared ahead (generated)",
    generatedAt: served.body.servingReceipt.contentGeneratedAt,
  });
  const domain = await call(h, fam.parentToken, "GET", `/api/learning/learners/${fam.learnerId}/adaptive/domains/${TUTOR}`);
  assert.equal(domain.status, 200, domain.raw.slice(0, 300));
  const listed = (domain.body.sessions ?? []).find((s: any) => s.id === served.body.sessionId);
  assert.equal(listed?.contentProvenance?.label, "Prepared ahead (generated)");
});

test("[stub generation] refill after a stored lesson is served brings the depth back to the five-lesson target (background, never blocking the start)", { skip: SKIP }, async () => {
  const fam = await seedLearner();
  await fill(fam);
  // Four ready lessons left (one invalidated), so the claim takes the reserve to three.
  const [first] = await items(fam);
  await h.db.execute(sql`UPDATE lesson_reserve_items SET state = 'invalidated', invalidated_reason = 'plan_changed' WHERE id = ${first.id}::uuid`);
  process.env.AIVO_LESSON_RESERVE_REFILL = "on";
  const res = await start(fam);
  assert.equal(res.body.serveState, "reserve", res.raw.slice(0, 300));
  await reserve.reserveIdle();
  const ready = (await items(fam)).filter((x) => x.state === "ready");
  assert.equal(ready.length, 5, `refilled to the five-lesson target (depth after refill: ${ready.length})`);
  await clearSuiteCache();
});

test("[stub generation] completing a lesson generates the next one for that subject: the reserve is back at five, filled by the completion trigger, once per completed session", { skip: SKIP }, async () => {
  const fam = await seedLearner();
  await fill(fam);
  // The serve-time refill is off here, so only the completion can refill.
  process.env.AIVO_LESSON_RESERVE_REFILL = "off";
  const served = await start(fam);
  assert.equal(served.body.serveState, "reserve", served.raw.slice(0, 300));
  await reserve.reserveIdle();
  assert.equal((await items(fam)).filter((x) => x.state === "ready").length, 4, "one lesson claimed, nothing refilled yet");

  process.env.AIVO_LESSON_RESERVE_REFILL = "on";
  aiRequests.length = 0;
  await runCorrect(h, fam, served.body.sessionId);
  const done = await complete(h, fam, served.body.sessionId);
  assert.equal(done.status, 200, done.raw.slice(0, 400));
  await reserve.reserveIdle();
  const rows = await items(fam);
  const ready = rows.filter((x) => x.state === "ready");
  assert.equal(ready.length, 5, `back at the target after the completion (depth ${ready.length})`);
  assert.ok(ready.some((x) => x.metering?.trigger === "completion"), "the new lesson was generated by the completion trigger");
  assert.ok(aiRequests.length >= 1, "the replacement was generated, not copied");

  // A replayed completion asks once: the same session is not queued again.
  const { requestCompletionReserveRefill } = await import("../src/routes/lesson-shell.js");
  const row = await sessionRow(h, served.body.sessionId);
  assert.equal(requestCompletionReserveRefill(h.app, h.db, row), false, "deduplicated by session id");
  // An unfinished session never triggers a refill.
  assert.equal(requestCompletionReserveRefill(h.app, h.db, { ...row, id: "00000000-0000-4000-8000-00000000c0de", status: "IN_PROGRESS" }), false);
  // A deployment that may serve authored lessons does not fill a generated reserve from a completion.
  configure("llm_required");
  process.env[LESSON_SCRIPT_MODE_ENV] = "authored_only";
  assert.equal(requestCompletionReserveRefill(h.app, h.db, { ...row, id: "00000000-0000-4000-8000-00000000c0df" }), false);
  await clearSuiteCache();
});

test("[stub generation] the nightly pass fills every entitled subject of an active learner, including one not opened yet, within its bound and only where lessons are generated-only", { skip: SKIP, timeout: 90_000 }, async () => {
  // Math (nova) and ELA (sage): the learner has opened math only.
  const OTHER = "sage";
  const fam = await seedLearner();
  const entitled = await runner.entitledReserveTutors(h.db, { tenantId: fam.tenantId, learnerId: fam.learnerId });
  assert.ok(entitled.includes(TUTOR) && entitled.includes(OTHER), `entitled: ${entitled.join(",")}`);
  const opened = await start(fam);
  assert.equal(opened.status, 200, opened.raw.slice(0, 300));
  assert.equal((await items(fam, OTHER)).length, 0, "nothing ahead yet for the subject the learner has not opened");

  // The real entitlement lookup, narrowed to two subjects so the suite generates ten lessons, not fifty.
  const asked: string[] = [];
  const entitledTutors = async (db: any, learner: { tenantId: string; learnerId: string; now?: Date }) => {
    asked.push(learner.learnerId);
    return (await runner.entitledReserveTutors(db, learner)).filter((t) => t === TUTOR || t === OTHER);
  };
  aiRequests.length = 0;
  const stats = await runner.nightlyReserveFillOnce(h.app, h.db, { tenantId: fam.tenantId, entitledTutors });
  await clearSuiteCache();
  assert.equal(aiRequests.length, 10, "one generation per reserve lesson, none thrown away");
  assert.deepEqual(asked, [fam.learnerId]);
  assert.equal(stats.pairs, 2);
  assert.equal(stats.bounded, false);
  assert.equal(stats.failed, 0);
  assert.equal(stats.filled, 10);
  for (const tutor of [TUTOR, OTHER]) {
    const ready = (await items(fam, tutor)).filter((x) => x.state === "ready");
    assert.equal(ready.length, 5, `${tutor}: five generated lessons ready`);
    assert.ok(ready.every((x) => x.metering?.trigger === "nightly"), `${tutor}: filled by the nightly pass`);
  }
  assert.equal(await sessionCount(h, fam.learnerId), 1, "filling opened no session");

  // ELA has no authored lesson at this grade: its stored lesson is served first too, without a model call.
  aiRequests.length = 0;
  const ela = await prepare(h, fam, { tutorSlug: OTHER, mode: "lesson", startFresh: true });
  assert.equal(ela.status, 200, ela.raw.slice(0, 300));
  assert.equal(ela.body.serveState, "reserve");
  assert.equal(aiRequests.length, 0);
  assert.equal((await sessionRow(h, ela.body.sessionId)).qualityGateResult.reserve.cause, "stored_first");
  assert.equal((await items(fam, OTHER)).filter((x) => x.state === "ready").length, 4);

  // At its bound the run drives the active pair, looks up nothing more and says so.
  const second = await seedLearner();
  assert.equal((await start(second)).status, 200);
  asked.length = 0;
  const bounded = await runner.nightlyReserveFillOnce(h.app, h.db, { tenantId: second.tenantId, limit: 1, entitledTutors });
  await clearSuiteCache();
  assert.equal(bounded.pairs, 1);
  assert.equal(bounded.bounded, true);
  assert.deepEqual(asked, [], "no entitlement lookup past the bound");
  assert.equal((await items(second)).filter((x) => x.state === "ready").length, 5);
  assert.equal((await items(second, OTHER)).length, 0, "left for the next pass");

  // A tenant that may still be served authored lessons gets no subject added.
  configureBridge("00000000-0000-4000-8000-0000000000b1");
  asked.length = 0;
  const authored = await runner.nightlyReserveFillOnce(h.app, h.db, { tenantId: second.tenantId, entitledTutors });
  assert.deepEqual(asked, []);
  assert.equal(authored.filled, 0);
  assert.equal((await items(second, OTHER)).length, 0);
});

test("[stub generation] the hub: ready while the fresh path is healthy or a reserve is ready; adults see the depth, the learner does not", { skip: SKIP }, async () => {
  const fam = await seedLearner();
  await fill(fam);
  const adult = await readiness(h, fam, TUTOR);
  assert.equal(adult.readinessV2.state, "ready");
  assert.equal(adult.readinessV2.reserve.readyDays, 5);
  assert.equal(typeof adult.readinessV2.reserve.oldestCreatedAt, "string");
  const own = await call(h, fam.learnerToken, "GET", `/api/learning/lesson-shell/tutors?learnerId=${fam.learnerId}`);
  assert.equal(own.status, 200, own.raw.slice(0, 300));
  assert.equal(own.body.readiness[TUTOR].readinessV2.reserve, undefined, "never on the learner's own read");
  // Fresh failing three times and nothing ready ahead: not startable now.
  const bare = await seedLearner();
  for (let i = 0; i < 3; i += 1) reserve.recordFreshOutcome(TUTOR, false);
  const unhealthy = await readiness(h, bare, TUTOR);
  assert.equal(unhealthy.readinessV2.state, "preparing");
  assert.equal(unhealthy.readinessV2.reserve.readyDays, 0);
  // ...while the learner with a reserve stays ready.
  assert.equal((await readiness(h, fam, TUTOR)).readinessV2.state, "ready");
  // A row whose generated script was retired is never claimed, so the hub does not count it either,
  // before or after the sweep withdraws it.
  const [first] = await items(fam);
  await h.db.execute(sql`UPDATE generated_lesson_scripts SET retired_at = now(), retirement_reason = 'content_review_revoked' WHERE id::text = ${first.generation_id}`);
  assert.equal((await readiness(h, fam, TUTOR)).readinessV2.reserve.readyDays, 4);
});

test("the erasure lifecycle exports (without the answer-bearing script) and erases reserve rows", { skip: SKIP }, async () => {
  const fam = await seedLearner();
  await fill(fam);
  const { LEARNING_EXPORT_FIELDS } = await import("../src/services/learning-export-fields.js");
  assert.ok(LEARNING_EXPORT_FIELDS.lesson_reserve_items);
  assert.equal(LEARNING_EXPORT_FIELDS.lesson_reserve_items.includes("script"), false);
  const { LEARNING_DATA } = await import("../src/services/learning-data-lifecycle.js");
  assert.ok(LEARNING_DATA.some(([name]) => name === "lesson_reserve_items"));
  const { LEARNER_LIFECYCLE_INVENTORY } = h.dbm;
  assert.ok(LEARNER_LIFECYCLE_INVENTORY.some(([, name, , owner]: any) => name === "lesson_reserve_items" && owner === "learning-svc/export+erase"));
  const trig = rowsOf(await h.db.execute(sql`SELECT tgname FROM pg_trigger WHERE tgrelid = 'lesson_reserve_items'::regclass AND tgname = 'aivo_privacy_erasure_fence'`));
  assert.equal(trig.length, 1, "the erasure fence guards the table");
});

test("[stub generation] the fill route: service identity only, typed refusals, and a 202 that fills the reserve in the background", { skip: SKIP }, async () => {
  const fam = await seedLearner();
  const url = "/api/learning/lesson-reserve/internal/fill";
  const body = { learnerId: fam.learnerId, trigger: "enrollment", tutorSlugs: [TUTOR] };
  // A signed-in learner or parent, even for their own learner, is refused.
  for (const token of [fam.learnerToken, fam.parentToken]) {
    const refused = await call(h, token, "POST", url, body);
    assert.equal(refused.status, 403, refused.raw.slice(0, 300));
    assert.equal(refused.body.code, "forbidden");
  }
  const { expectedInternalServiceToken } = await import("../src/lib/tenant.js");
  const service = { "x-internal-service": "assessment-svc", "x-service-token": expectedInternalServiceToken() };
  // The token alone is not a named service: refused before any learner lookup.
  const unnamed = await h.app.inject({ method: "POST", url, headers: { "x-service-token": expectedInternalServiceToken() }, payload: body });
  assert.equal(unnamed.statusCode, 401, unnamed.body.slice(0, 300));
  const unauth = await h.app.inject({ method: "POST", url, payload: body });
  assert.equal(unauth.statusCode, 401);
  const unknown = await h.app.inject({ method: "POST", url, headers: service, payload: { ...body, learnerId: "00000000-0000-4000-8000-000000000000" } });
  assert.equal(unknown.statusCode, 404, unknown.body.slice(0, 300));
  assert.equal(unknown.json().code, "learner_not_found");
  assert.equal((await items(fam)).length, 0, "nothing filled before the service asks");
  const accepted = await h.app.inject({ method: "POST", url, headers: service, payload: body });
  assert.equal(accepted.statusCode, 202, accepted.body.slice(0, 300));
  assert.deepEqual(accepted.json().tutorSlugs, [TUTOR]);
  assert.ok(accepted.json().queued >= 1);
  const receipts = rowsOf(await h.db.execute(sql`
    SELECT tenant_id, resource_type, details FROM audit_events
     WHERE event_type = 'LESSON_RESERVE_FILL_REQUESTED' AND resource_id = ${fam.learnerId}`));
  assert.equal(receipts.length, 1, "only the authorized fill produced a durable audit receipt");
  assert.equal(receipts[0].tenant_id, fam.tenantId);
  assert.equal(receipts[0].resource_type, "learner");
  assert.deepEqual(receipts[0].details, { service: "assessment-svc", trigger: body.trigger, tutorCount: 1 });
  // The fill runs off the request; wait for it to land.
  const deadline = Date.now() + 30_000;
  while ((await items(fam)).length === 0 && Date.now() < deadline) await new Promise((r) => setTimeout(r, 200));
  assert.ok((await items(fam)).length > 0, "the queued fill stored reserve lessons");
  await clearSuiteCache();
});

test("[stub generation] Phase A bridge, authored fallback off: the filler fills, the sweep keeps the rows, the stored lesson is served first, and an empty reserve answers the typed 503", { skip: SKIP }, async () => {
  const fam = await seedLearner();
  configureBridge(fam.tenantId);
  const r = await fill(fam);
  assert.equal(r.statusCode, 200, JSON.stringify(r));
  assert.equal(r.status, "reserve_fill");
  assert.equal(r.filled, 5, "a bridge learner gets generated lessons ahead, like llm_required");

  // The 15-minute sweep used to invalidate every ready row under the bridge.
  const swept = await reserve.sweepReserveOnce(h.db, { tenantId: fam.tenantId });
  assert.equal(swept.invalidated.serving_mode_changed ?? 0, 0);
  const ready = (await items(fam)).filter((x) => x.state === "ready");
  assert.equal(ready.length, 5);

  aiBehavior = "fail";
  aiRequests.length = 0;
  const served = await start(fam);
  assert.equal(served.status, 200, served.raw.slice(0, 500));
  assert.deepEqual([served.body.status, served.body.contentSource, served.body.serveState], ["ready", "generated", "reserve"]);
  assert.equal(aiRequests.length, 0, "the stored lesson is served without asking the model");
  assert.equal(served.body.servingReceipt.reserveItemId, ready[0].id, "the oldest reserve lesson");
  const row = await sessionRow(h, served.body.sessionId);
  assert.equal(row.contentSource, "generated");
  assert.equal(row.generationMode, "llm_test_bridge");
  assert.equal(row.generatedScriptId, ready[0].generation_id);

  // Nothing ready ahead any more: the typed 503, never an authored template.
  await h.db.execute(sql`UPDATE lesson_reserve_items SET expires_at = now() - interval '1 minute' WHERE learner_id = ${fam.learnerId}::uuid AND state = 'ready'`);
  const sessionsBefore = await sessionCount(h, fam.learnerId);
  const refused = await start(fam);
  assert.equal(refused.status, 503, refused.raw.slice(0, 400));
  assert.deepEqual([refused.body.code, refused.body.state, refused.body.retryable], ["lesson_generation_unavailable", "preparing", true]);
  assert.ok(!refused.body.lesson, "no authored lesson leaks through");
  assert.equal(await sessionCount(h, fam.learnerId), sessionsBefore, "a refused start creates no session");
});

test("[stub generation] a 503 preparing answer stocks the subject in the background, so the next start is served from the reserve instead of missing the deadline again", { skip: SKIP, timeout: 60_000 }, async () => {
  const fam = await seedLearner();
  configureBridge(fam.tenantId);
  process.env.AIVO_LESSON_RESERVE_REFILL = "on";
  // The fresh generation fails on the start itself; the background fill that
  // follows reaches a healthy model.
  failNext = 1;
  const refused = await start(fam);
  assert.equal(refused.status, 503, refused.raw.slice(0, 400));
  assert.deepEqual([refused.body.code, refused.body.state, refused.body.retryable], ["lesson_generation_unavailable", "preparing", true]);
  assert.equal(await sessionCount(h, fam.learnerId), 0, "a refused start creates no session");
  await reserve.reserveIdle();
  const ready = (await items(fam)).filter((x) => x.state === "ready");
  assert.ok(ready.length >= 1, `the refusal scheduled a fill (ready after it: ${ready.length})`);

  // Off for the second start: a claim schedules its own refill, which would
  // ask the model after the start returned.
  process.env.AIVO_LESSON_RESERVE_REFILL = "off";
  aiBehavior = "fail";
  aiRequests.length = 0;
  const served = await start(fam);
  assert.equal(served.status, 200, served.raw.slice(0, 500));
  assert.deepEqual([served.body.contentSource, served.body.serveState], ["generated", "reserve"]);
  assert.equal(aiRequests.length, 0, "the stocked lesson is served without asking the model");
  await reserve.reserveIdle();
  await clearSuiteCache();
});

test("[stub generation] Phase A bridge, AIVO_TEST_BRIDGE_AUTHORED_FALLBACK=true: the earlier bridge behaviour, the filler does not fill and a failure serves the authored fallback", { skip: SKIP }, async () => {
  const fam = await seedLearner();
  configureBridge(fam.tenantId, "true");
  const r = await fill(fam);
  assert.equal(r.statusCode, 200, JSON.stringify(r));
  assert.deepEqual([r.status, r.filled, r.skipped], ["reserve_fill", 0, "not_llm_required"]);
  aiBehavior = "fail";
  const res = await start(fam);
  assert.equal(res.status, 200, res.raw.slice(0, 500));
  const row = await sessionRow(h, res.body.sessionId);
  assert.equal(row.contentSource, "authored_fallback");
  assert.equal(row.generationMode, "llm_test_bridge");
});

test("[stub generation] Phase A bridge hub: adults see the reserve depth for a bridge learner served generated lessons only; with the authored fallback on, the hub reads no reserve", { skip: SKIP }, async () => {
  const fam = await seedLearner();
  configureBridge(fam.tenantId);
  await fill(fam);
  const adult = await readiness(h, fam, TUTOR);
  assert.equal(adult.readinessV2.state, "ready");
  assert.equal(adult.readinessV2.reserve.readyDays, 5);

  configureBridge(fam.tenantId, "true");
  const withFallback = await readiness(h, fam, TUTOR);
  assert.equal(withFallback.readinessV2.reserve, undefined, "the earlier bridge behaviour: no reserve projection");
});
