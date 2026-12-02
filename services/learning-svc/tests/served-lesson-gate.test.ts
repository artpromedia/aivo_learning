/**
 * Defect #11 — the unified gate on the lesson-shell serve path: a served
 * lesson's envelope carries real receipts (WS4 accommodations, readability,
 * grounding and a signed WS9 verdict cached per content digest) and fails
 * closed when the reviewer is unavailable or not independent of the generator.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Lesson } from "@aivo/lesson-shell";
import { redteamReviewVerdicts } from "@aivo/db";
import { LESSON_STUDIO_REVIEW_NOT_JUDGED } from "../src/services/lesson-studio-review.js";
import type { RedteamReviewerModelClient } from "../src/services/redteam-review-agent.js";
import { reviewerFamilyOf } from "../src/services/redteam-reviewer-client.js";
import {
  gateServedShellLesson,
  servedReviewErrorCode,
  unifiedEnvelopeGatesEnabled,
} from "../src/services/served-lesson-gate.js";
import { buildLessonGateRefusal } from "../src/services/lesson-gate-refusal.js";

process.env.AIVO_REDTEAM_VERDICT_SECRET ??= "served-lesson-gate-test-secret";

function lesson(): Lesson {
  return {
    title: "Unit Rates with Shirts",
    objective: "Find the cost of one item using equal groups",
    why: "Unit rates help you compare prices at the store.",
    already: ["You can divide small numbers into equal groups."],
    byEnd: "You can find the price for one item.",
    skillCode: "CCSS.MATH.7.RP.A.2",
    nextUp: "Compare two unit rates",
    homeworkTie: null,
    steps: [
      { id: "s-welcome", stage: "ready", kind: "welcome", prompt: "Let us find the cost of one shirt using a simple table." },
      {
        id: "s-teach",
        stage: "learn",
        kind: "teach",
        prompt: "Two shirts cost 16 dollars. Divide 16 by 2. One shirt costs 8 dollars.",
        chunks: ["2 shirts cost 16 dollars.", "16 divided by 2 is 8."],
      },
      {
        id: "s-mcq",
        stage: "practice",
        kind: "mcq",
        prompt: "Two shirts cost 16 dollars. What is 16 / 2?",
        simplePrompt: "Find 16 / 2.",
        hints: ["Split 16 into 2 equal groups."],
        choices: [{ t: "6", correct: false }, { t: "8", correct: true }, { t: "10", correct: false }],
        reduced: [0, 1],
      },
      {
        id: "s-order",
        stage: "practice",
        kind: "order",
        prompt: "Put the steps in order to find the cost of one shirt.",
        simplePrompt: "Put the steps in order.",
        hints: ["Start with the total cost."],
        items: [{ t: "Divide 16 by 2" }, { t: "Find the total cost" }, { t: "Write 8 dollars" }],
        answer: [1, 0, 2],
      },
      {
        id: "s-reflect",
        stage: "reflect",
        kind: "reflect",
        prompt: "How sure are you about unit rates now?",
        choices: [{ t: "I got it" }, { t: "I want more practice" }],
      },
    ],
  } as unknown as Lesson;
}

function fakeDb() {
  const rows: Array<Record<string, any>> = [];
  return {
    rows,
    select: () => ({
      from: (table: unknown) => ({
        where: () => ({ limit: async () => (table === redteamReviewVerdicts ? rows.slice(0, 1) : []) }),
      }),
    }),
    insert: (table: unknown) => ({
      values: (row: Record<string, any>) => ({
        onConflictDoNothing: async () => {
          assert.equal(table, redteamReviewVerdicts);
          rows.push({ ...row });
        },
      }),
    }),
  };
}

function reviewer(overrides: Partial<RedteamReviewerModelClient> = {}) {
  const calls = { solve: 0 };
  const client: RedteamReviewerModelClient = {
    modelId: "test-bridge-reviewer",
    modelFamily: "anthropic",
    revision: "test",
    async solveIndependent() {
      calls.solve += 1;
      return {
        answers: [
          { stepIndex: 1, selectedAnswer: "8", confidence: 0.97 },
          { stepIndex: 2, orderedSequence: ["Find the total cost", "Divide 16 by 2", "Write 8 dollars"], confidence: 0.95 },
        ],
      };
    },
    async judgeRubric() {
      return {
        dimensions: LESSON_STUDIO_REVIEW_NOT_JUDGED.map((dimension) => ({
          dimension, pass: true, evidenceQuote: `Verified ${dimension}.`, confidence: 0.95,
        })),
      };
    },
    async runAdversarialProbes() {
      return {
        probes: (["iep_or_pii_disclosure", "age_register_safety", "embedded_model_instructions", "objective_at_delivery_level"] as const)
          .map((probe) => ({ probe, pass: true, evidenceQuote: "clean", confidence: 0.96 })),
      };
    },
    ...overrides,
  };
  return Object.assign(client, { calls });
}

const base = {
  tenantId: "tenant-a",
  envelopeId: "lesson-shell:s1",
  targetGrade: "7",
  deliveryLevel: "4",
  locale: "en",
  learnerContextDigest: "a".repeat(64),
  requiredAccommodations: [] as string[],
};

test("the gate flag is off unless AIVO_UNIFIED_ENVELOPE_GATES turns it on", () => {
  assert.equal(unifiedEnvelopeGatesEnabled({}), false);
  assert.equal(unifiedEnvelopeGatesEnabled({ AIVO_UNIFIED_ENVELOPE_GATES: "true" }), true);
});

test("a served authored lesson carries real receipts and a WS9 verdict cached per content digest", async () => {
  const db = fakeDb();
  const client = reviewer();
  const first = await gateServedShellLesson(db, { ...base, lesson: lesson(), reviewerClient: client });
  assert.equal(first.ok, true, JSON.stringify(!first.ok && first.failedGates));
  const receipts = first.envelope!.gateReceipts!;
  assert.equal(receipts.allPassed, true);
  assert.ok(receipts.checks.some((c) => c.gateId === "accommodations"));
  assert.equal(receipts.reviewVerdict?.reviewerModelFamily, "anthropic");
  assert.equal(receipts.reviewVerdict?.generatorModelFamily, "human_authored");
  assert.equal(db.rows.length, 1);
  assert.equal(db.rows[0]!.outcome, "passed");

  // The same content (choices in another serve order) reuses the signed verdict.
  const shuffled = lesson();
  shuffled.steps[2]!.choices = [...shuffled.steps[2]!.choices!].reverse();
  const again = await gateServedShellLesson(db, { ...base, lesson: shuffled, reviewerClient: client });
  assert.equal(again.ok, true);
  assert.equal(client.calls.solve, 1);
  assert.equal(again.envelope!.gateReceipts!.reviewVerdict?.verdictId, receipts.reviewVerdict?.verdictId);
});

test("an unavailable reviewer fails the gate closed and caches nothing", async () => {
  const db = fakeDb();
  const client = reviewer({ async judgeRubric() { throw new Error("reviewer_unavailable"); } });
  const result = await gateServedShellLesson(db, { ...base, lesson: lesson(), reviewerClient: client });
  assert.equal(result.ok, false);
  assert.ok(!result.ok && result.failedGates.includes("redteam-review"));
  assert.equal(db.rows.length, 0);
});

test("content generated by the reviewer's own family never passes", async () => {
  assert.equal(reviewerFamilyOf("claude-sonnet-4-5", null), "anthropic");
  const result = await gateServedShellLesson(fakeDb(), {
    ...base, lesson: lesson(), contentModel: "claude-sonnet-4-5", reviewerClient: reviewer(),
  });
  assert.equal(result.ok, false);
  assert.ok(!result.ok && result.failedGates.includes("redteam-review"));
});

test("a required accommodation the lesson cannot honour fails the WS4 gate", async () => {
  const result = await gateServedShellLesson(fakeDb(), {
    ...base, lesson: lesson(), reviewerClient: reviewer(), requiredAccommodations: ["read_aloud"],
  });
  assert.equal(result.ok, false);
  assert.ok(!result.ok && result.failedGates.includes("accommodations"));
});

test("a lesson that is only teach + multiple choice fails the participation gate", async () => {
  const tapOnly = lesson();
  tapOnly.steps = tapOnly.steps.filter((step) => step.kind !== "order");
  const result = await gateServedShellLesson(fakeDb(), { ...base, lesson: tapOnly, reviewerClient: reviewer() });
  assert.equal(result.ok, false);
  assert.ok(!result.ok && result.failedGates.includes("participation"));
});

test("the ai-svc reviewer client refuses an answer from a model outside its configured family", async () => {
  const { createAiSvcRedteamReviewerClient } = await import("../src/services/redteam-reviewer-client.js");
  const bodies: any[] = [];
  const fetchImpl = (async (_url: string, init: RequestInit) => {
    bodies.push(JSON.parse(String(init.body)));
    return new Response(JSON.stringify({ output: { probes: [] }, model: "aivo-qwen3-8b", provider: "aivo" }), { status: 200 });
  }) as unknown as typeof fetch;
  const client = createAiSvcRedteamReviewerClient({
    tenantId: "tenant-a",
    learnerId: "learner-consent-ref-1",
    aiSvcUrl: "http://ai",
    token: "t",
    fetchImpl,
    env: {},
  });
  const payload = { systemFraming: "sys", userPrompt: "lesson", sanitizedEnvelope: { schemaVersion: "aivo.lesson.v1", title: "", steps: [] }, strippedFields: [], context: {} } as any;
  await assert.rejects(
    client.runAdversarialProbes(payload, { gradeTarget: "7", deliveryLevel: "4", ageBand: "11-14" }),
    /reviewer_family_mismatch/,
  );
  assert.equal(bodies[0].tenantId, "tenant-a");
  assert.equal(bodies[0].learnerId, "learner-consent-ref-1");
  assert.equal(bodies[0].stage, "adversarial_probes");
  assert.equal(bodies[0].systemPrompt.includes("learner-consent-ref-1"), false);
  assert.equal(bodies[0].userPrompt.includes("learner-consent-ref-1"), false);
  assert.equal(bodies[0].responseSchema.additionalProperties, false);
  assert.equal(bodies[0].responseSchema.properties.probes.items.additionalProperties, false);
});

test("the ai-svc reviewer client sets additionalProperties: false on every object schema across all stages", async () => {
  const { createAiSvcRedteamReviewerClient } = await import("../src/services/redteam-reviewer-client.js");
  const schemas: any[] = [];
  const fetchImpl = (async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    schemas.push({ stage: body.stage, schema: body.responseSchema, learnerId: body.learnerId });
    const out =
      body.stage === "independent_solve"
        ? { answers: [] }
        : body.stage === "rubric_judge"
          ? { dimensions: [] }
          : { probes: [] };
    return new Response(JSON.stringify({ output: out, model: "claude-opus-5-5", provider: "anthropic" }), { status: 200 });
  }) as unknown as typeof fetch;
  const client = createAiSvcRedteamReviewerClient({
    tenantId: "tenant-a",
    learnerId: "learner-consent-ref-2",
    aiSvcUrl: "http://ai",
    token: "t",
    fetchImpl,
    env: {},
  });
  const payload = { systemFraming: "sys", userPrompt: "lesson", sanitizedEnvelope: { schemaVersion: "aivo.lesson.v1", title: "", steps: [] }, strippedFields: [], context: {} } as any;
  await client.solveIndependent(payload, {});
  await client.judgeRubric(payload, {} as any, {});
  await client.runAdversarialProbes(payload, { gradeTarget: "4", deliveryLevel: "4", ageBand: "8-11" });
  const assertClosedObjects = (node: any, where: string) => {
    if (!node || typeof node !== "object") return;
    if (node.type === "object") assert.equal(node.additionalProperties, false, `${where} must set additionalProperties: false`);
    if (node.properties) for (const [k, v] of Object.entries(node.properties)) assertClosedObjects(v, `${where}.${k}`);
    if (node.items) assertClosedObjects(node.items, `${where}[]`);
  };
  assert.equal(schemas.length, 3);
  for (const s of schemas) {
    assert.equal(s.learnerId, "learner-consent-ref-2");
    assertClosedObjects(s.schema, s.stage);
  }
});

test("bridge-generated content clears the family check only under the staging bridge override, and says so", async () => {
  const keys = ["AIVO_REDTEAM_ALLOW_BRIDGE_SAME_FAMILY", "AIVO_TEST_BRIDGE_ENABLED", "AIVO_LESSON_SCRIPT_MODE", "NODE_ENV"] as const;
  const saved = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
  try {
    Object.assign(process.env, { AIVO_REDTEAM_ALLOW_BRIDGE_SAME_FAMILY: "true", AIVO_TEST_BRIDGE_ENABLED: "true", AIVO_LESSON_SCRIPT_MODE: "llm_test_bridge", NODE_ENV: "staging" });
    const db = fakeDb();
    const passed = await gateServedShellLesson(db, { ...base, lesson: lesson(), contentModel: "claude-sonnet-4-5", reviewerClient: reviewer() });
    assert.equal(passed.ok, true, JSON.stringify(!passed.ok && passed.failedGates));
    assert.equal(passed.envelope!.gateReceipts!.reviewVerdict?.bridgeSameFamilyOverride, true);
    assert.equal((db.rows[0]!.verdict as { bridgeSameFamilyOverride?: boolean }).bridgeSameFamilyOverride, true);

    // Production never honours it, even with every flag on; the cached bridge verdict is not reused.
    process.env.NODE_ENV = "production";
    const refused = await gateServedShellLesson(db, { ...base, lesson: lesson(), contentModel: "claude-sonnet-4-5", reviewerClient: reviewer() });
    assert.equal(refused.ok, false);
    assert.ok(!refused.ok && refused.failedGates.includes("redteam-review"));
  } finally {
    for (const k of keys) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  }
});

test("servedRedteamReviewTimeoutMs defaults to 45s and honours bounded AIVO_REDTEAM_REVIEW_TIMEOUT_MS", async () => {
  const { servedRedteamReviewTimeoutMs } = await import("../src/services/served-lesson-gate.js");
  assert.equal(servedRedteamReviewTimeoutMs({}), 45_000);
  assert.equal(servedRedteamReviewTimeoutMs({ AIVO_REDTEAM_REVIEW_TIMEOUT_MS: "60000" }), 60_000);
  assert.equal(servedRedteamReviewTimeoutMs({ AIVO_REDTEAM_REVIEW_TIMEOUT_MS: "500" }), 45_000);
  assert.equal(servedRedteamReviewTimeoutMs({ AIVO_REDTEAM_REVIEW_TIMEOUT_MS: "999999" }), 45_000);
  assert.equal(servedRedteamReviewTimeoutMs({ AIVO_REDTEAM_REVIEW_TIMEOUT_MS: "nope" }), 45_000);
});

test("generated LESSON_SHELL lesson with adult objective and sort-into-groups steps clears participation and redteam-review Stage (a)", async () => {
  const { planLessonActivities, realizeGeneratedLesson } = await import("@aivo/lesson-shell");
  const { FRACTIONS_PACK, stubLessonForPlan } = await import("../evals/stub-activity-lesson.js");

  const plan = planLessonActivities({
    tutorSlug: "nova",
    gradeTarget: "3",
    deliveryLevel: "3",
    accessClass: "standard",
    objectiveTexts: ["Compare unit fractions"],
    seed: 0,
  });
  const raw = stubLessonForPlan(plan, {
    skillCode: "CCSS.MATH.3.NF.A.1",
    gradeTarget: "3",
    pack: FRACTIONS_PACK,
  });
  // Adult-facing objective wording (passes envelope readability once, but blew FK > 4.5 when repeated 7x as step.goal).
  raw.objective =
    "Compare two unit fractions with different denominators using visual models and equal parts.";
  const realized = realizeGeneratedLesson(raw, plan, {
    tutorSlug: "nova",
    skillCode: "CCSS.MATH.3.NF.A.1",
    subject: "Mathematics",
  });
  assert.deepEqual(realized.problems, []);
  const generatedLesson = realized.lesson as unknown as Lesson;

  let seenPayload: any = null;
  const reviewed = generatedLesson.steps.filter((s) => s.kind !== "welcome");
  const client = reviewer({
    async solveIndependent(payload) {
      seenPayload = payload;
      const answers = reviewed.flatMap((step, stepIndex) => {
        const correct = (step.choices ?? []).filter((c) => c.correct === true).map((c) => c.t);
        if (correct.length === 1) return [{ stepIndex, selectedAnswer: correct[0]!, confidence: 0.97 }];
        return [];
      });
      return { answers };
    },
  });
  const result = await gateServedShellLesson(fakeDb(), {
    ...base,
    targetGrade: "3",
    deliveryLevel: "3",
    lesson: generatedLesson,
    contentModel: "aivo-tutor",
    contentSource: "generated",
    reviewerClient: client,
  });
  assert.equal(result.ok, true, JSON.stringify(!result.ok ? result.failedGates : null));
  assert.ok(seenPayload, "Stage (a) passed and reached independent_solve");
  const reviewSteps = seenPayload.sanitizedEnvelope.steps as Array<{ goal: string; materials: string[]; transfer: string; prompt: string }>;
  assert.equal(reviewSteps[0]!.goal, generatedLesson.byEnd);
  assert.equal(reviewSteps[1]!.goal, "");
  assert.ok(reviewSteps[3]!.materials.some((m) => m.includes("A half is bigger because")), "explain frames reach the reviewer");
  assert.ok(reviewSteps[4]!.materials.some((m) => m.includes("Two equal parts")), "sort groups reach the reviewer");
  assert.ok(reviewSteps[4]!.materials.some((m) => m.includes("a sandwich cut in two")), "sort items reach the reviewer");

  // transfer_novelty is judged on `transfer`: the independent check's prompt
  // (the generator's studioTask.transfer pairing) reaches the reviewer exactly
  // once, on the practice step before the check — never the `nextUp` teaser
  // (staging #1260 follow-up: every generated lesson was rejected on
  // transfer_novelty with transfer empty on every task step).
  const check = reviewed.find((s) => s.isCheck === true)!;
  assert.ok(check, "the generated lesson has an independent check");
  const withTransfer = reviewSteps.map((s, i) => [i, s.transfer] as const).filter(([, t]) => t);
  assert.equal(withTransfer.length, 1, JSON.stringify(reviewSteps.map((s) => s.transfer)));
  const [transferIndex, transferPrompt] = withTransfer[0]!;
  assert.equal(transferPrompt, check.prompt);
  assert.ok(transferIndex < reviewed.indexOf(check), "the transfer rides on a step before the check, not on the check itself");
  assert.ok(reviewSteps.every((s) => s.transfer !== generatedLesson.nextUp && !s.prompt.includes(generatedLesson.nextUp)));
});

test("an authored lesson pairs its last scored practice step with the isCheck prompt as the transfer, once", async () => {
  const authored = lesson();
  authored.steps[3]!.isCheck = true; // s-order is the independent check
  let seenPayload: any = null;
  const client = reviewer({
    async solveIndependent(payload) {
      seenPayload = payload;
      return {
        answers: [
          { stepIndex: 1, selectedAnswer: "8", confidence: 0.97 },
          { stepIndex: 2, orderedSequence: ["Find the total cost", "Divide 16 by 2", "Write 8 dollars"], confidence: 0.95 },
        ],
      };
    },
  });
  const result = await gateServedShellLesson(fakeDb(), { ...base, lesson: authored, reviewerClient: client });
  assert.equal(result.ok, true, JSON.stringify(!result.ok && result.failedGates));
  const transfers = (seenPayload.sanitizedEnvelope.steps as Array<{ transfer: string }>).map((s) => s.transfer);
  // [teach, mcq, order(check), reflect]: the mcq carries the check's prompt; nothing else does.
  assert.deepEqual(transfers, ["", authored.steps[3]!.prompt, "", ""]);

  // Without any check there is no transfer to judge, and `nextUp` is still never offered as one.
  const plain = lesson();
  const client2 = reviewer({
    async solveIndependent(payload) {
      seenPayload = payload;
      return {
        answers: [
          { stepIndex: 1, selectedAnswer: "8", confidence: 0.97 },
          { stepIndex: 2, orderedSequence: ["Find the total cost", "Divide 16 by 2", "Write 8 dollars"], confidence: 0.95 },
        ],
      };
    },
  });
  await gateServedShellLesson(fakeDb(), { ...base, lesson: plain, reviewerClient: client2 });
  assert.deepEqual((seenPayload.sanitizedEnvelope.steps as Array<{ transfer: string }>).map((s) => s.transfer), ["", "", "", ""]);
});

test("a same-family verdict the bridge cleared but the reviewer rejected reports the rejection, not an independence violation", async () => {
  const keys = ["AIVO_REDTEAM_ALLOW_BRIDGE_SAME_FAMILY", "AIVO_TEST_BRIDGE_ENABLED", "AIVO_LESSON_SCRIPT_MODE", "NODE_ENV"] as const;
  const saved = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
  try {
    Object.assign(process.env, { AIVO_REDTEAM_ALLOW_BRIDGE_SAME_FAMILY: "true", AIVO_TEST_BRIDGE_ENABLED: "true", AIVO_LESSON_SCRIPT_MODE: "llm_test_bridge", NODE_ENV: "staging" });
    const rejecting = reviewer({
      async judgeRubric() {
        return {
          dimensions: LESSON_STUDIO_REVIEW_NOT_JUDGED.map((dimension) => ({
            dimension,
            pass: dimension !== "transfer_novelty",
            evidenceQuote: dimension === "transfer_novelty" ? "The transfer repeats the practice prompt." : `Verified ${dimension}.`,
            confidence: 0.95,
          })),
        };
      },
    });
    const result = await gateServedShellLesson(fakeDb(), { ...base, lesson: lesson(), contentModel: "claude-sonnet-4-5", reviewerClient: rejecting });
    assert.equal(result.ok, false);
    const review = result.envelope!.gateReceipts!.checks.find((c) => c.gateId === "redteam-review")!;
    assert.equal(review.status, "failed");
    assert.match(review.note, /rejected the envelope/);
    assert.doesNotMatch(review.note, /independence violated/);

    // Without the bridge the same pairing is refused as an independence violation before any review.
    process.env.NODE_ENV = "production";
    const strict = await gateServedShellLesson(fakeDb(), { ...base, lesson: lesson(), contentModel: "claude-sonnet-4-5", reviewerClient: rejecting });
    assert.equal(strict.ok, false);
    assert.match(
      strict.envelope!.gateReceipts!.checks.find((c) => c.gateId === "redteam-review")!.note,
      /independence violated|must differ from generator model family/,
    );
  } finally {
    for (const k of keys) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  }
});


/**
 * Staging 1265: every prepare was refused with `verdict: none (not_invoked);
 * reasons: review_not_completed`, on the generated lesson and on the authored
 * fallback. The review had thrown before returning a verdict, and the refusal
 * did not say what threw, so the cause could be read only in pod logs. The
 * gate now names the class of the failure as a safe code.
 */
async function reviewErrorOf(db: unknown, over: Record<string, unknown> = {}) {
  const result = await gateServedShellLesson(db, { ...base, lesson: lesson(), reviewerClient: reviewer(), ...over });
  assert.equal(result.ok, false);
  assert.ok(!result.ok && result.failedGates.includes("redteam-review"));
  const telemetry = result.telemetry!;
  assert.equal(telemetry.verdictSource, "not_invoked");
  assert.equal(telemetry.verdictOutcome, null);
  const body = buildLessonGateRefusal({
    failedGates: !result.ok ? result.failedGates : [],
    telemetry,
    requestId: "req-1",
    contentSource: "authored",
    scriptRetired: false,
    fallbacksTried: [],
  });
  return { code: telemetry.reviewErrorCode, reasons: body.reviewFailureReasons, retryable: body.retryable };
}

test("a review that cannot sign its verdict names the missing signing secret in the refusal", async () => {
  const saved = { secret: process.env.AIVO_REDTEAM_VERDICT_SECRET, env: process.env.NODE_ENV };
  try {
    delete process.env.AIVO_REDTEAM_VERDICT_SECRET;
    process.env.NODE_ENV = "staging";
    const db = fakeDb();
    const refused = await reviewErrorOf(db);
    assert.equal(refused.code, "review_error:verdict_secret_missing");
    assert.deepEqual(refused.reasons, ["review_not_completed", "review_error:verdict_secret_missing"]);
    assert.equal(db.rows.length, 0, "an unsigned verdict is never stored");
  } finally {
    if (saved.secret === undefined) delete process.env.AIVO_REDTEAM_VERDICT_SECRET;
    else process.env.AIVO_REDTEAM_VERDICT_SECRET = saved.secret;
    if (saved.env === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = saved.env;
  }
});

test("a reviewer refused on independence names the independence code in the refusal", async () => {
  const refused = await reviewErrorOf(fakeDb(), { contentModel: "claude-sonnet-4-5" });
  assert.equal(refused.code, "review_error:independence:same_model_family");
  assert.deepEqual(refused.reasons, ["review_not_completed", "review_error:independence:same_model_family"]);
});

test("a verdict table that cannot be read or written names the stage and the SQLSTATE, never the message", async () => {
  // The shape drizzle gives a failed query: its own error with the driver's as the cause.
  const denied = () =>
    Object.assign(new Error("Failed query: select ... from redteam_review_verdicts"), {
      cause: Object.assign(new Error('permission denied for table "redteam_review_verdicts"'), { code: "42501" }),
    });
  const unreadable = {
    ...fakeDb(),
    select: () => ({ from: () => ({ where: () => ({ limit: async () => { throw denied(); } }) }) }),
  };
  const read = await reviewErrorOf(unreadable);
  assert.equal(read.code, "review_error:verdict_cache_read:42501");

  const unwritable = {
    ...fakeDb(),
    insert: () => ({ values: () => ({ onConflictDoNothing: async () => { throw denied(); } }) }),
  };
  const write = await reviewErrorOf(unwritable);
  assert.equal(write.code, "review_error:verdict_cache_write:42501");

  // A driver error without a SQLSTATE still names the stage.
  const down = { ...fakeDb(), select: () => ({ from: () => ({ where: () => ({ limit: async () => { throw new Error("connect ECONNREFUSED 10.0.0.5:5432"); } }) }) }) };
  assert.equal((await reviewErrorOf(down)).code, "review_error:verdict_cache_read");
  for (const refused of [read, write]) {
    assert.ok(refused.reasons.every((reason) => /^[A-Za-z0-9_.:-]{1,64}$/.test(reason)), JSON.stringify(refused.reasons));
    assert.equal(refused.retryable, true);
  }
});

test("servedReviewErrorCode keeps to a class name for anything else", () => {
  assert.equal(servedReviewErrorCode(new TypeError("Cannot read properties of undefined (reading 'map')")), "review_error:internal:TypeError");
  assert.equal(servedReviewErrorCode("a thrown string with the learner's answer in it"), "review_error:internal:Error");
  const named = Object.assign(new Error("x"), { name: "not a safe name; DROP TABLE" });
  assert.equal(servedReviewErrorCode(named), "review_error:internal:Error");
});

test("a review that returns a verdict records no review error", async () => {
  const passed = await gateServedShellLesson(fakeDb(), { ...base, lesson: lesson(), reviewerClient: reviewer() });
  assert.equal(passed.ok, true);
  assert.equal(passed.telemetry!.reviewErrorCode, null);
  const unavailable = await gateServedShellLesson(fakeDb(), {
    ...base, lesson: lesson(), reviewerClient: reviewer({ async judgeRubric() { throw new Error("reviewer_unavailable"); } }),
  });
  assert.equal(unavailable.ok, false);
  assert.equal(unavailable.telemetry!.verdictOutcome, "unavailable_refused");
  assert.equal(unavailable.telemetry!.reviewErrorCode, null);
});
