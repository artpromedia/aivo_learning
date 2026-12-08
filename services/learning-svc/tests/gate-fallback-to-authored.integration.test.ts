/**
 * Staging 1262: journey-evidence stopped on HTTP 503 lesson_gate_failed
 * (failedGates: redteam-review). A generated lesson the served-lesson gate
 * refused ended the request, in a mode whose contract is "generated when
 * possible, the authored lesson otherwise", and the refused script stayed
 * cached to be served and refused again.
 *
 * Proven against a REAL migrated Postgres, the real prepare route, the real
 * unified gate and WS9 pipeline. The model and the reviewer are a local stub
 * HTTP server, not live models.
 *
 *   1. An explicit rejection of the generated lesson: the authored lesson is
 *      served in the same request through the same gate, labelled
 *      authored_fallback / served_gate_rejected, and the rejected script is
 *      retired so the cell regenerates.
 *   2. An unsure review (passes below the confidence threshold): the authored
 *      lesson is served, the script is kept for the bounded re-review, and
 *      the next learner pays for neither a generation nor a review.
 *   3. When the authored lesson is refused too, no session exists and the
 *      refusal names both attempts and why.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { randomUUID } from "node:crypto";
import { signJWT } from "@aivo/security";
import { getTemplatesForTutor } from "@aivo/lesson-shell";
import { LESSON_STUDIO_REVIEW_NOT_JUDGED } from "../src/services/lesson-studio-review.js";
import { ADVERSARIAL_PROBE_IDS } from "../src/services/redteam-review-agent.js";
import { LESSON_SCRIPT_MODE_ENV, TEST_BRIDGE_AUTHORED_FALLBACK_ENV } from "../src/services/lesson-script-mode.js";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { GENERAL_PACK, stubLessonForWireBody } from "./helpers/c9-stub-lesson.js";

process.env.LESSON_CHOICE_SHUFFLE ??= "off";

const SKIP = dbSuiteSkip();

const GENERATED_TITLE = "Gate Fallback Generated Lesson";
// A grade cell of its own, so a parallel suite never shares these cache rows.
const SUITE_GRADE = "7";

type Review = "pass" | "unsure" | "reject" | "unavailable";

let app: any;
let db: any;
let closeDb: any;
let dbmod: any;
let orm: any;
let aiServer: Server | null = null;
let generationCalls = 0;
let reviewCalls = { generated: 0, authored: 0 };
let generatedReview: Review = "pass";
let authoredReview: Review = "pass";
const saved: Record<string, string | undefined> = {};

/** Keyed answers the stub reviewer solves with: every correct choice and ordering the lessons in play carry. */
const correctChoices = new Set<string>();
const orderings: string[][] = [];

function learnAnswers(steps: Array<Record<string, any>>) {
  for (const step of steps) {
    for (const choice of step.choices ?? []) if (choice.correct === true) correctChoices.add(String(choice.t));
    if (Array.isArray(step.items) && Array.isArray(step.answer) && step.items.every((i: any) => typeof i?.t === "string")) {
      orderings.push(step.answer.map((i: number) => String(step.items[i].t)));
    }
  }
}

function solve(userPrompt: string): Array<Record<string, unknown>> {
  const begin = userPrompt.indexOf("<<<UNTRUSTED_LESSON_CONTENT_BEGIN>>>");
  const end = userPrompt.indexOf("<<<UNTRUSTED_LESSON_CONTENT_END>>>");
  const envelope = JSON.parse(userPrompt.slice(begin + "<<<UNTRUSTED_LESSON_CONTENT_BEGIN>>>".length, end)) as {
    steps: Array<{ stepIndex: number; tool: string; options: string[] }>;
  };
  const answers: Array<Record<string, unknown>> = [];
  for (const step of envelope.steps) {
    if (!step.options.length) continue;
    if (step.tool === "order") {
      const sequence = orderings.find((o) => o.length === step.options.length && o.every((t) => step.options.includes(t)));
      if (sequence) answers.push({ stepIndex: step.stepIndex, orderedSequence: sequence, confidence: 0.96 });
    } else {
      const hit = step.options.find((o) => correctChoices.has(o));
      if (hit) answers.push({ stepIndex: step.stepIndex, selectedAnswer: hit, confidence: 0.96 });
    }
  }
  return answers;
}

function reviewReply(stage: string, userPrompt: string): { status: number; body: unknown } {
  const isGenerated = userPrompt.includes(GENERATED_TITLE);
  const mode = isGenerated ? generatedReview : authoredReview;
  if (stage === "independent_solve") reviewCalls[isGenerated ? "generated" : "authored"] += 1;
  if (mode === "unavailable") return { status: 503, body: { error: "reviewer_unavailable" } };
  const wrap = (output: unknown) => ({ status: 200, body: { model: "claude-sonnet-4-5", provider: "anthropic", output } });
  if (stage === "independent_solve") return wrap({ answers: solve(userPrompt) });
  if (stage === "rubric_judge") {
    return wrap({
      dimensions: LESSON_STUDIO_REVIEW_NOT_JUDGED.map((dimension) => ({
        dimension,
        // "reject" names one explicit fault; "unsure" passes two dimensions below the threshold.
        pass: !(mode === "reject" && dimension === "unkeyed_subject_accuracy"),
        evidenceQuote: `Judged ${dimension}.`,
        confidence:
          mode === "unsure" && (dimension === "age_register" || dimension === "resource_content_accessibility") ? 0.6 : 0.95,
      })),
    });
  }
  return wrap({ probes: ADVERSARIAL_PROBE_IDS.map((probe) => ({ probe, pass: true, evidenceQuote: "clean", confidence: 0.97 })) });
}

async function clearSuiteCells() {
  await db
    .delete(dbmod.generatedLessonScripts)
    .where(orm.and(orm.eq(dbmod.generatedLessonScripts.tutorSlug, "nova"), orm.eq(dbmod.generatedLessonScripts.gradeTarget, SUITE_GRADE)));
}

async function seedLearner() {
  const stamp = `${Date.now()}-${randomUUID().slice(0, 8)}`;
  const [t] = await db.insert(dbmod.tenants).values({ name: `gate-fb-${stamp}`, type: "B2C_FAMILY" }).returning();
  const [parent] = await db
    .insert(dbmod.users)
    .values({ tenantId: t.id, name: "Fallback Parent", email: `gatefb-p-${stamp}@test.local`, role: "PARENT" })
    .returning();
  const [child] = await db
    .insert(dbmod.users)
    .values({ tenantId: t.id, name: "Fallback Learner", email: `gatefb-l-${stamp}@test.local`, role: "LEARNER" })
    .returning();
  const [learner] = await db
    .insert(dbmod.learners)
    .values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Fallback Learner", gradeLevel: SUITE_GRADE })
    .returning();
  await db.insert(dbmod.brainStates).values({
    tenantId: t.id,
    learnerId: learner.id,
    masteryLevels: { math: 0.6 },
    functioningLevelProfile: { level: "STANDARD" },
    activeAccommodations: [],
    curriculumAlignment: { grade_band: SUITE_GRADE, delivery_level: SUITE_GRADE },
    approvalStatus: "approved",
    version: 1,
  });
  await db.insert(dbmod.learnerProfiles).values({ learnerId: learner.id, tenantId: t.id, thetaPlacement: 0.1, subjectThetas: { math: 0.1 } });
  await db.insert(dbmod.subscriptions).values({
    tenantId: t.id,
    userId: parent.id,
    plan: "premium",
    stripeStatus: "active",
    currentPeriodEnd: new Date(Date.now() + 30 * 86_400_000),
  });
  const token = await signJWT({ sub: child.id, learnerId: learner.id, tenantId: t.id, role: "LEARNER" });
  return { tenantId: t.id as string, learnerId: learner.id as string, token };
}

async function prepare(learner: { learnerId: string; token: string }, requestId: string) {
  const res = await app.inject({
    method: "POST",
    url: "/api/learning/lesson-shell/prepare",
    headers: { authorization: `Bearer ${learner.token}`, "idempotency-key": `gate-fb-${randomUUID()}`, "x-request-id": requestId },
    payload: { learnerId: learner.learnerId, tutorSlug: "nova", mode: "lesson", startFresh: true },
  });
  return { status: res.statusCode as number, body: res.json() as Record<string, any> };
}

const sessionsOf = (learnerId: string) => db.select().from(dbmod.lessonSessions).where(orm.eq(dbmod.lessonSessions.learnerId, learnerId));
const scriptRows = () =>
  db
    .select()
    .from(dbmod.generatedLessonScripts)
    .where(orm.and(orm.eq(dbmod.generatedLessonScripts.tutorSlug, "nova"), orm.eq(dbmod.generatedLessonScripts.gradeTarget, SUITE_GRADE)));

before(async () => {
  if (SKIP) return;
  for (const key of [LESSON_SCRIPT_MODE_ENV, "AIVO_UNIFIED_ENVELOPE_GATES", "AIVO_REDTEAM_VERDICT_SECRET", "AI_SVC_URL", "NODE_ENV"]) {
    saved[key] = process.env[key];
  }
  process.env.NODE_ENV = "test";
  process.env[LESSON_SCRIPT_MODE_ENV] = "llm_preferred";
  process.env.AIVO_UNIFIED_ENVELOPE_GATES = "true";
  process.env.AIVO_REDTEAM_VERDICT_SECRET ??= "gate-fallback-integration-secret";
  for (const template of getTemplatesForTutor("nova")) learnAnswers(template.lesson.steps as never);

  aiServer = createServer((req, res) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += String(chunk);
    });
    req.on("end", () => {
      res.setHeader("content-type", "application/json");
      const body = JSON.parse(raw || "{}");
      if ((req.url ?? "").includes("/api/ai/redteam/review-call")) {
        const reply = reviewReply(String(body.stage), String(body.userPrompt ?? ""));
        res.statusCode = reply.status;
        res.end(JSON.stringify(reply.body));
        return;
      }
      generationCalls += 1;
      const lesson = { ...stubLessonForWireBody(body, { pack: GENERAL_PACK }), title: GENERATED_TITLE };
      learnAnswers(lesson.steps);
      res.end(
        JSON.stringify({
          content: JSON.stringify(lesson),
          model: "eval-fake-model",
          prompt_tokens: 16,
          completion_tokens: 220,
          quality_score: 0.94,
          quality_gate_passed: true,
          quality_gate_log: { safety: { pass: true }, readability: { fk_grade: 3.1 } },
        }),
      );
    });
  });
  await new Promise<void>((resolve) => aiServer!.listen(0, "127.0.0.1", () => resolve()));
  process.env.AI_SVC_URL = `http://127.0.0.1:${(aiServer.address() as { port: number }).port}`;

  const { initKeys } = await import("@aivo/security");
  await initKeys();
  dbmod = await import("@aivo/db");
  orm = await import("drizzle-orm");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  await clearSuiteCells();
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
});

after(async () => {
  if (SKIP) return;
  if (app) await app.close();
  if (db) {
    await clearSuiteCells().catch(() => undefined);
    if (closeDb) await closeDb(db);
  }
  await new Promise<void>((resolve) => (aiServer ? aiServer.close(() => resolve()) : resolve()));
  for (const [key, value] of Object.entries(saved)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

test("an explicitly rejected generated lesson: the authored lesson serves in the same request and the script is retired", { skip: SKIP }, async () => {
  await clearSuiteCells();
  generatedReview = "reject";
  authoredReview = "pass";
  const callsBefore = generationCalls;

  const learner = await seedLearner();
  const res = await prepare(learner, "req-fb-1");
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.status, "ready");
  assert.equal(generationCalls, callsBefore + 1, "the lesson was generated once");
  assert.notEqual(res.body.lesson.title, GENERATED_TITLE, "the refused generated lesson is never the one served");

  const [session] = await sessionsOf(learner.learnerId);
  assert.equal((await sessionsOf(learner.learnerId)).length, 1, "the refused first pass committed no session");
  assert.equal(session.contentSource, "authored_fallback");
  assert.equal(session.fallbackReason, "served_gate_rejected");
  assert.equal(session.generatedScriptId, null);

  // The rejected script is withdrawn with its reason, so the cell regenerates.
  const rows = await scriptRows();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].status, "retired");
  assert.ok(rows[0].retiredAt);
  assert.match(rows[0].retirementReason, /^served_gate_rejected:rtv_[0-9a-f]+:redteam-review,unkeyed_subject_accuracy/);

  const second = await seedLearner();
  const next = await prepare(second, "req-fb-2");
  assert.equal(next.status, 200, JSON.stringify(next.body));
  assert.equal(generationCalls, callsBefore + 2, "a retired script is not served again; the next learner gets a new generation");

  // The stub model returns the same words again. That copy is refused too
  // (the authored lesson serves), but it is KEPT: retiring every identical
  // copy would buy a model call per request for content known to be refused.
  assert.equal((await sessionsOf(second.learnerId))[0].contentSource, "authored_fallback");
  const after = await scriptRows();
  assert.deepEqual(after.map((r: any) => r.status).sort(), ["active", "retired"]);
  const third = await prepare(second, "req-fb-3");
  assert.equal(third.status, 200, JSON.stringify(third.body));
  assert.equal(generationCalls, callsBefore + 2, "no further generation for content already withdrawn once");
});

test("an unsure review of a generated lesson: the authored lesson serves, the script is kept, and nothing is paid for twice", { skip: SKIP }, async () => {
  await clearSuiteCells();
  generatedReview = "unsure";
  authoredReview = "pass";
  const callsBefore = generationCalls;
  reviewCalls = { generated: 0, authored: 0 };

  const learner = await seedLearner();
  const res = await prepare(learner, "req-unsure-1");
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.notEqual(res.body.lesson.title, GENERATED_TITLE);
  const [session] = await sessionsOf(learner.learnerId);
  assert.equal(session.contentSource, "authored_fallback");
  assert.equal(session.fallbackReason, "served_gate_rejected");

  // The reviewer found no fault: the script stays for the bounded re-review.
  const rows = await scriptRows();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].status, "active");
  assert.equal(rows[0].retiredAt, null);
  const verdicts = await db.select().from(dbmod.redteamReviewVerdicts).where(orm.eq(dbmod.redteamReviewVerdicts.tenantId, learner.tenantId));
  const unsure = verdicts.find((v: any) => v.outcome === "rejected");
  assert.ok(unsure, "the generated lesson's verdict is stored");
  assert.ok(unsure.expiresAt instanceof Date && unsure.expiresAt.getTime() > Date.now(), "an unsure rejection expires");
  assert.deepEqual([...unsure.verdict.failureReasons].sort(), ["age_register:low_confidence", "resource_content_accessibility:low_confidence"]);

  // The same learner again: one cached script, two cached verdicts, no model call of either kind.
  const generatedReviewsBefore = reviewCalls.generated;
  const authoredReviewsBefore = reviewCalls.authored;
  const again = await prepare(learner, "req-unsure-2");
  assert.equal(again.status, 200, JSON.stringify(again.body));
  assert.equal(generationCalls, callsBefore + 1, "the kept script is not regenerated");
  assert.equal(reviewCalls.generated, generatedReviewsBefore, "the unsure verdict is held, not re-reviewed on every request");
  assert.equal(reviewCalls.authored, authoredReviewsBefore, "the authored pass is reused");
});

test("when the authored lesson is refused too, no session exists and the refusal names both attempts", { skip: SKIP }, async () => {
  await clearSuiteCells();
  generatedReview = "reject";
  authoredReview = "unavailable";

  const learner = await seedLearner();
  const res = await prepare(learner, "req-both-1");
  assert.equal(res.status, 503, JSON.stringify(res.body));
  assert.equal(res.body.code, "lesson_gate_failed");
  assert.equal(res.body.operationState, "refused");
  assert.deepEqual(res.body.failedGates, ["redteam-review"]);
  assert.equal(res.body.contentSource, "authored_fallback");
  assert.deepEqual(res.body.fallbacksTried, ["authored"]);
  assert.equal(res.body.verdictOutcome, "unavailable_refused");
  assert.ok(res.body.reviewFailureReasons.includes("reviewer_unavailable"));
  assert.equal(res.body.scriptRetired, true, "the rejected generated script was still withdrawn");
  assert.equal(res.body.retryable, true, "the reviewer may answer next time, and the cell regenerates");
  assert.equal(res.body.requestId, "req-both-1");
  assert.equal((await sessionsOf(learner.learnerId)).length, 0);

  // The reviewer is back: the same learner is served.
  generatedReview = "pass";
  authoredReview = "pass";
  const recovered = await prepare(learner, "req-both-2");
  assert.equal(recovered.status, 200, JSON.stringify(recovered.body));
  assert.equal(recovered.body.status, "ready");
});

/**
 * Phase A (owner direction 2026-12-03): the same rejection under the interim
 * test bridge. With AIVO_TEST_BRIDGE_AUTHORED_FALLBACK off (the default) a
 * bridge tenant never gets the authored second pass: the refusal is the
 * generated lesson's own. With it on, the bridge keeps the llm_preferred
 * behaviour proven above.
 */
async function underBridge(fallback: string | undefined, run: (learner: Awaited<ReturnType<typeof seedLearner>>) => Promise<void>) {
  const keys = [LESSON_SCRIPT_MODE_ENV, "AIVO_TEST_BRIDGE_ENABLED", "AIVO_TEST_BRIDGE_TENANTS", TEST_BRIDGE_AUTHORED_FALLBACK_ENV] as const;
  const before = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
  try {
    const learner = await seedLearner();
    process.env[LESSON_SCRIPT_MODE_ENV] = "llm_test_bridge";
    process.env.AIVO_TEST_BRIDGE_ENABLED = "true";
    process.env.AIVO_TEST_BRIDGE_TENANTS = learner.tenantId;
    if (fallback === undefined) delete process.env[TEST_BRIDGE_AUTHORED_FALLBACK_ENV];
    else process.env[TEST_BRIDGE_AUTHORED_FALLBACK_ENV] = fallback;
    await run(learner);
  } finally {
    for (const k of keys) {
      if (before[k] === undefined) delete process.env[k];
      else process.env[k] = before[k];
    }
  }
}

test("Phase A bridge, authored fallback off (default): a rejected generated lesson is refused with its own codes; the authored lesson is never reviewed or served", { skip: SKIP }, async () => {
  await clearSuiteCells();
  generatedReview = "reject";
  authoredReview = "pass";
  reviewCalls = { generated: 0, authored: 0 };
  const callsBefore = generationCalls;

  await underBridge(undefined, async (learner) => {
    const res = await prepare(learner, "req-bridge-off-1");
    assert.equal(res.status, 503, JSON.stringify(res.body));
    assert.equal(res.body.code, "lesson_gate_failed");
    assert.equal(res.body.operationState, "refused");
    assert.deepEqual(res.body.failedGates, ["redteam-review"]);
    assert.equal(res.body.contentSource, "generated", "the refusal is the generated lesson's");
    assert.deepEqual(res.body.fallbacksTried, [], "no authored second pass");
    assert.equal(res.body.scriptRetired, true, "the rejected script is still withdrawn so the cell regenerates");
    assert.equal(res.body.requestId, "req-bridge-off-1");
    assert.equal(generationCalls, callsBefore + 2, "one recovery generation follows the first rejection");
    assert.ok(reviewCalls.generated > 0, "the generated lesson was reviewed");
    assert.equal(reviewCalls.authored, 0, "the authored lesson was never put through the gate");
    assert.equal((await sessionsOf(learner.learnerId)).length, 0, "no session exists");

    // The recovery produced the same words. A later prepare finds the known
    // rejection in cache and buys no new inference for the same active script.
    const retry = await prepare(learner, "req-bridge-off-2");
    assert.equal(retry.status, 503, JSON.stringify(retry.body));
    assert.equal(retry.body.code, "lesson_gate_failed");
    assert.equal(retry.body.contentSource, "generated");
    assert.deepEqual(retry.body.fallbacksTried, []);
    assert.equal(retry.body.verdictSource, "cache_hit");
    assert.equal(generationCalls, callsBefore + 2, "the known duplicate is not regenerated");
    assert.equal(reviewCalls.authored, 0, "the authored lesson is never put through the gate");
    assert.equal((await sessionsOf(learner.learnerId)).length, 0);
  });
});

test("Phase A bridge, AIVO_TEST_BRIDGE_AUTHORED_FALLBACK=true: a rejected generated lesson still falls back to the authored lesson through the same gate", { skip: SKIP }, async () => {
  await clearSuiteCells();
  generatedReview = "reject";
  authoredReview = "pass";

  await underBridge("true", async (learner) => {
    const res = await prepare(learner, "req-bridge-on-1");
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.status, "ready");
    assert.notEqual(res.body.lesson.title, GENERATED_TITLE);
    const [session] = await sessionsOf(learner.learnerId);
    assert.equal(session.contentSource, "authored_fallback");
    assert.equal(session.fallbackReason, "served_gate_rejected");
    assert.equal(session.generationMode, "llm_test_bridge");
  });
});

/**
 * Audit V3: the production shape (unified gates off) with
 * AIVO_LESSON_SHELL_ENVELOPE_GATE_MEASURE on. The serve is decided exactly as
 * with the gate off: a lesson the reviewer rejects is still served and its
 * script is kept. The gate runs after the response, in the background, and
 * stores its verdict for the measurement.
 */
async function measured(flag: string | undefined, run: () => Promise<void>) {
  const keys = ["AIVO_UNIFIED_ENVELOPE_GATES", "AIVO_LESSON_SHELL_ENVELOPE_GATE_MEASURE"] as const;
  const before = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
  try {
    delete process.env.AIVO_UNIFIED_ENVELOPE_GATES;
    if (flag === undefined) delete process.env.AIVO_LESSON_SHELL_ENVELOPE_GATE_MEASURE;
    else process.env.AIVO_LESSON_SHELL_ENVELOPE_GATE_MEASURE = flag;
    await run();
  } finally {
    for (const k of keys) {
      if (before[k] === undefined) delete process.env[k];
      else process.env[k] = before[k];
    }
  }
}

async function verdictsFor(tenantId: string, waitMs: number): Promise<any[]> {
  const deadline = Date.now() + waitMs;
  for (;;) {
    const rows = await db.select().from(dbmod.redteamReviewVerdicts).where(orm.eq(dbmod.redteamReviewVerdicts.tenantId, tenantId));
    if (rows.length > 0 || Date.now() >= deadline) return rows;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

test("V3: measure-only serves a lesson the reviewer rejects, keeps its script, and records the verdict in the background", { skip: SKIP }, async () => {
  await clearSuiteCells();
  generatedReview = "reject";
  authoredReview = "pass";
  await measured("true", async () => {
    const learner = await seedLearner();
    const res = await prepare(learner, "req-measure-1");
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.status, "ready");
    assert.equal(res.body.lesson.title, GENERATED_TITLE, "measure-only never changes what is served");
    const [session] = await sessionsOf(learner.learnerId);
    assert.equal(session.contentSource, "generated");

    const verdicts = await verdictsFor(learner.tenantId, 10_000);
    assert.equal(verdicts.length, 1, "the background review stored its verdict");
    assert.equal(verdicts[0].outcome, "rejected");
    const rows = await scriptRows();
    assert.deepEqual(rows.map((r: any) => r.status), ["active"], "a measured rejection retires nothing");
  });
});

test("V3: with the gates off and nothing measured, prepare never calls the reviewer", { skip: SKIP }, async () => {
  await clearSuiteCells();
  generatedReview = "pass";
  authoredReview = "pass";
  reviewCalls = { generated: 0, authored: 0 };
  await measured(undefined, async () => {
    const learner = await seedLearner();
    const res = await prepare(learner, "req-measure-off-1");
    assert.equal(res.status, 200, JSON.stringify(res.body));
    await new Promise((resolve) => setTimeout(resolve, 300));
    assert.deepEqual(reviewCalls, { generated: 0, authored: 0 });
    assert.equal((await verdictsFor(learner.tenantId, 0)).length, 0);
  });
});
