/**
 * WS5 — Unified Envelope Gate Runner Tests.
 *
 * Proves that BOTH `lesson_shell` and `lesson_studio` pipelines (plus
 * `kindergarten` and `homework` themes):
 *   1. Emit the exact same `aivo.lesson-envelope.v1` contract without leaking
 *      answer keys and without pre-stamping `gateReceipts`.
 *   2. Pass through the exact same `runUnifiedEnvelopeGates` runner:
 *      - Same HARD readability gate at `deliveryLevel` (high-grade prose fails
 *        both `lesson_shell` and `lesson_studio` alike).
 *      - Same IEP / accommodation verifier enforcement (`read_aloud`,
 *        `extended_time`, `large_print`, `reduced_choices`, `chunking`).
 *      - Same learner-context disclosure gate (blocks IEP / goal leakage on
 *        both pipelines).
 *      - Same fail-closed WS9 review verdict requirement (missing, throwing,
 *        rejected, or same-model-family verdict blocks rendering).
 *   3. Produce envelopes accepted by `validateEnvelopeForRendering` ONLY when
 *      all gates and independent review pass, and refused otherwise.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Lesson } from "@aivo/lesson-shell";
import {
  LESSON_ENVELOPE_CONTRACT,
  extractRenderedStepSequence,
  lessonEnvelopeSchema,
  validateEnvelopeForRendering,
  type LessonEnvelopeReviewVerdict,
} from "@aivo/lesson-studio";
import {
  UNIFIED_ENVELOPE_GATE_RUNNER_VERSION,
  projectLessonShellToEnvelope,
  projectStudioToEnvelope,
  runUnifiedEnvelopeGates,
  type EnvelopeReviewAgent,
} from "../src/services/envelope-gate-runner.js";

function makePassingReviewer(
  overrides: Partial<LessonEnvelopeReviewVerdict> = {},
): EnvelopeReviewAgent {
  return async () => ({
    verdictId: "rtv_ws5_independent_001",
    reviewerModelId: "llama-3.3-70b-instruct",
    reviewerModelFamily: "llama",
    generatorModelFamily: "qwen3_5",
    passed: true,
    ...overrides,
  });
}

function makeGrade4ReadableShellLesson(overrides: Partial<Lesson> = {}): Lesson {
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
      {
        id: "s-welcome",
        stage: "ready",
        kind: "welcome",
        prompt: "Let us find the cost of one shirt using a simple table.",
      },
      {
        id: "s-teach",
        stage: "learn",
        kind: "teach",
        prompt: "Two shirts cost 16 dollars. Divide 16 by 2. One shirt costs 8 dollars.",
        simplePrompt: "2 shirts cost $16. 1 shirt costs $8.",
        chunks: ["2 shirts cost 16 dollars.", "16 divided by 2 is 8."],
      },
      {
        id: "s-mcq",
        stage: "practice",
        kind: "mcq",
        prompt: "Two shirts cost 16 dollars. What is 16 / 2?",
        simplePrompt: "Find 16 / 2.",
        hints: ["Split 16 into 2 equal groups."],
        choices: [
          { t: "6", correct: false },
          { t: "8", correct: true },
          { t: "10", correct: false },
          { t: "12", correct: false },
        ],
        reduced: [0, 1, 2],
      },
      {
        id: "s-reflect",
        stage: "reflect",
        kind: "reflect",
        prompt: "How do you feel about unit rates now?",
        choices: [{ t: "I got it" }, { t: "I want more practice" }],
      },
    ],
    ...overrides,
  };
}

function makeGrade4ReadableStudioSteps() {
  return [
    {
      id: "st-learn",
      stage: "learn",
      kind: "observe",
      tool: "observe",
      prompt: "Two shirts cost 16 dollars. Divide 16 by 2. One shirt costs 8 dollars.",
      simplePrompt: "2 shirts cost $16. 1 shirt costs $8.",
      chunks: ["2 shirts cost 16 dollars.", "16 divided by 2 is 8."],
      visual: { uri: "https://cdn.aivo.example/math/shirts.png", alt: "Two shirts for 16 dollars" },
      audio: [{ label: "Hear the rule", text: "Two shirts cost sixteen dollars." }],
    },
    {
      id: "st-mark",
      stage: "practice",
      kind: "mark",
      tool: "mark",
      prompt: "Two shirts cost 16 dollars. Pick the price of 1 shirt.",
      simplePrompt: "Pick the price of 1 shirt.",
      options: [
        { id: "o1", label: "6 dollars" },
        { id: "o2", label: "8 dollars" },
        { id: "o3", label: "10 dollars" },
        { id: "o4", label: "12 dollars" },
      ],
      reduced: [0, 1, 2],
      audio: [{ label: "Hear the question", text: "Pick the price of one shirt." }],
    },
    {
      id: "st-reflect",
      stage: "reflect",
      kind: "reflect",
      prompt: "How do you feel about unit rates now?",
      options: [
        { id: "r1", label: "I got it" },
        { id: "r2", label: "I want more practice" },
      ],
      audio: [{ label: "Hear reflection", text: "How do you feel about unit rates now?" }],
    },
  ];
}

test("WS5: both lesson_shell and lesson_studio project to the exact same LessonEnvelope contract and pass unified gates", async () => {
  const shellLesson = makeGrade4ReadableShellLesson();
  const shellUnverified = projectLessonShellToEnvelope({
    lesson: shellLesson,
    targetGrade: "7",
    deliveryLevel: "4",
    standardCode: "7.RP.A.2",
    framework: "CCSS",
    learnerContextDigest: "sha256:ctx_learner_1",
    renderProfile: {
      readAloudAuto: true,
      largeText: true,
      reducedChoices: true,
      chunking: true,
      extraWaitTime: true,
    },
  });

  const studioUnverified = projectStudioToEnvelope({
    objective: {
      skillCode: "CCSS.MATH.7.RP.A.2",
      title: "Find the cost of one item using equal groups",
      targetGrade: "7",
      standardCode: "7.RP.A.2",
      framework: "CCSS",
    },
    deliveryLevel: "4",
    learnerContextDigest: "sha256:ctx_learner_1",
    renderProfile: {
      readAloudAuto: true,
      largeText: true,
      reducedChoices: true,
      chunking: true,
      extraWaitTime: true,
    },
    steps: makeGrade4ReadableStudioSteps(),
  });

  // Before gate runner: both are refused by validateEnvelopeForRendering (missing gateReceipts)
  assert.equal(validateEnvelopeForRendering(shellUnverified).ok, false);
  assert.equal(validateEnvelopeForRendering(studioUnverified).ok, false);
  const shellPre = validateEnvelopeForRendering(shellUnverified);
  assert.equal(shellPre.ok ? null : shellPre.code, "missing_gate_receipts");

  // Answer keys must never leak onto projected envelope choices
  for (const step of shellUnverified.steps) {
    for (const choice of step.choices ?? []) {
      assert.equal("correct" in (choice as Record<string, unknown>), false);
    }
  }

  const requiredAccommodations = [
    "read_aloud",
    "extended_time",
    "large_print",
    "reduced_choices",
    "chunking",
  ];

  const shellResult = await runUnifiedEnvelopeGates({
    envelope: shellUnverified,
    sourceLesson: shellLesson,
    requiredAccommodations,
    reviewEnvelope: makePassingReviewer(),
  });

  const studioResult = await runUnifiedEnvelopeGates({
    envelope: studioUnverified,
    requiredAccommodations,
    reviewEnvelope: makePassingReviewer(),
  });

  assert.equal(shellResult.ok, true, `shell failed gates: ${shellResult.failedGates.join(", ")}`);
  assert.equal(studioResult.ok, true, `studio failed gates: ${studioResult.failedGates.join(", ")}`);

  for (const res of [shellResult, studioResult]) {
    assert.equal(res.envelope.contract, LESSON_ENVELOPE_CONTRACT);
    assert.equal(lessonEnvelopeSchema.safeParse(res.envelope).success, true);
    assert.equal(res.envelope.gateReceipts.runnerVersion, UNIFIED_ENVELOPE_GATE_RUNNER_VERSION);
    assert.equal(res.envelope.gateReceipts.allPassed, true);
    assert.equal(res.envelope.gateReceipts.reviewVerdict?.passed, true);
    assert.equal(res.envelope.accommodationsApplied.length, requiredAccommodations.length);
    assert.ok(res.envelope.accommodationsApplied.every((a) => a.verified === true));
    const renderGuard = validateEnvelopeForRendering(res.envelope);
    assert.equal(renderGuard.ok, true);
  }
});

test("WS5: HARD readability gate at deliveryLevel rejects complex prose identically on BOTH lesson_shell and lesson_studio", async () => {
  const denseAcademicProse =
    "Proportionality fundamentally necessitates characterizing invariant multiplicative correspondences between covarying quantitative magnitudes throughout heterogeneous phenomenological representations and multidimensional proportionality investigations.";

  const shellLesson = makeGrade4ReadableShellLesson({
    steps: [
      { id: "w", stage: "ready", kind: "welcome", prompt: denseAcademicProse },
      {
        id: "t",
        stage: "learn",
        kind: "teach",
        prompt: denseAcademicProse,
        simplePrompt: denseAcademicProse,
      },
      {
        id: "m",
        stage: "practice",
        kind: "mcq",
        prompt: denseAcademicProse,
        simplePrompt: denseAcademicProse,
        hints: [denseAcademicProse],
        choices: [
          { t: "Multiplicative proportionality invariance", correct: true },
          { t: "Heterogeneous phenomenological divergence", correct: false },
        ],
      },
      {
        id: "r",
        stage: "reflect",
        kind: "reflect",
        prompt: denseAcademicProse,
        choices: [{ t: "Affirmative" }, { t: "Negative" }],
      },
    ],
  });

  const shellEnvelope = projectLessonShellToEnvelope({
    lesson: shellLesson,
    targetGrade: "7",
    deliveryLevel: "4",
    learnerContextDigest: "sha256:ctx_readability",
  });

  const studioEnvelope = projectStudioToEnvelope({
    objective: {
      skillCode: "CCSS.MATH.7.RP.A.2",
      title: "Proportional relationships",
      targetGrade: "7",
    },
    deliveryLevel: "4",
    learnerContextDigest: "sha256:ctx_readability",
    steps: [
      {
        id: "st-1",
        stage: "learn",
        kind: "observe",
        prompt: denseAcademicProse,
      },
      {
        id: "st-2",
        stage: "practice",
        kind: "mark",
        prompt: denseAcademicProse,
        options: [
          { id: "a", label: "Multiplicative proportionality invariance" },
          { id: "b", label: "Heterogeneous phenomenological divergence" },
        ],
      },
    ],
  });

  const shellResult = await runUnifiedEnvelopeGates({
    envelope: shellEnvelope,
    sourceLesson: shellLesson,
    reviewEnvelope: makePassingReviewer(),
  });
  const studioResult = await runUnifiedEnvelopeGates({
    envelope: studioEnvelope,
    reviewEnvelope: makePassingReviewer(),
  });

  assert.equal(shellResult.ok, false);
  assert.equal(studioResult.ok, false);
  assert.ok(shellResult.failedGates.includes("readability-heuristic"));
  assert.ok(studioResult.failedGates.includes("readability-heuristic"));
  assert.equal(shellResult.envelope.gateReceipts.allPassed, false);
  assert.equal(studioResult.envelope.gateReceipts.allPassed, false);
  assert.equal(validateEnvelopeForRendering(shellResult.envelope).ok, false);
  assert.equal(validateEnvelopeForRendering(studioResult.envelope).ok, false);
});

test("WS5: IEP accommodation verifier blocks BOTH lesson_shell and lesson_studio when required accommodations are missing", async () => {
  const baseLesson = makeGrade4ReadableShellLesson();
  const shellLesson: Lesson = {
    ...baseLesson,
    steps: baseLesson.steps.map(({ chunks: _dropChunks, ...rest }) => rest),
  };
  // Missing readAloudAuto, largeText, reducedChoices (4 choices!), chunking, and strict unextended timer
  const shellEnvelope = projectLessonShellToEnvelope({
    lesson: shellLesson,
    targetGrade: "7",
    deliveryLevel: "4",
    learnerContextDigest: "sha256:ctx_iep_fail",
    renderProfile: {
      readAloudAuto: false,
      largeText: false,
      reducedChoices: false,
      chunking: false,
      extraWaitTime: false,
    },
    stepTimerPolicies: {
      "s-mcq": { timed: true, seconds: 30 },
    },
  });

  const studioEnvelope = projectStudioToEnvelope({
    objective: {
      skillCode: "CCSS.MATH.7.RP.A.2",
      title: "Unit Rates",
      targetGrade: "7",
    },
    deliveryLevel: "4",
    learnerContextDigest: "sha256:ctx_iep_fail",
    renderProfile: {
      readAloudAuto: false,
      largeText: false,
      reducedChoices: false,
      chunking: false,
      extraWaitTime: false,
    },
    steps: [
      {
        id: "st-1",
        stage: "practice",
        kind: "mark",
        prompt: "Pick the cost of one shirt.",
        options: [
          { id: "a", label: "$6" },
          { id: "b", label: "$8" },
          { id: "c", label: "$10" },
          { id: "d", label: "$12" },
        ],
        timerPolicy: { timed: true, seconds: 30 },
      },
    ],
  });

  const required = ["read_aloud", "extended_time", "large_print", "reduced_choices", "chunking"];

  const shellResult = await runUnifiedEnvelopeGates({
    envelope: shellEnvelope,
    sourceLesson: shellLesson,
    requiredAccommodations: required,
    reviewEnvelope: makePassingReviewer(),
  });
  const studioResult = await runUnifiedEnvelopeGates({
    envelope: studioEnvelope,
    requiredAccommodations: required,
    reviewEnvelope: makePassingReviewer(),
  });

  for (const [label, res] of [
    ["lesson_shell", shellResult],
    ["lesson_studio", studioResult],
  ] as const) {
    assert.equal(res.ok, false, `${label} should fail missing accommodations`);
    assert.ok(res.failedGates.includes("accommodations"), `${label} should include accommodations in failedGates`);
    assert.equal(res.accommodationResult.ok, false);
    assert.deepEqual(
      [...res.accommodationResult.failedRequired].sort(),
      ["chunking", "extended_time", "large_print", "read_aloud", "reduced_choices"],
      `${label} failed accommodations list`,
    );
    assert.equal(res.envelope.gateReceipts.allPassed, false);
    assert.equal(validateEnvelopeForRendering(res.envelope).ok, false);
  }
});

test("WS5: learner-context disclosure gate blocks IEP mentions on BOTH lesson_shell and lesson_studio", async () => {
  const goalStatement =
    "Given five ratio word problems, the student will solve unit rate tables with 80 percent accuracy across four consecutive sessions.";

  const shellLesson = makeGrade4ReadableShellLesson({
    steps: [
      {
        id: "w",
        stage: "ready",
        kind: "welcome",
        prompt: "Today we work on your IEP goal to solve unit rate tables with 80 percent accuracy.",
      },
      {
        id: "t",
        stage: "learn",
        kind: "teach",
        prompt: "Two shirts cost 16 dollars. One shirt costs 8 dollars.",
        simplePrompt: "2 shirts = $16. 1 shirt = $8.",
      },
      {
        id: "m",
        stage: "practice",
        kind: "mcq",
        prompt: "What is 16 / 2?",
        simplePrompt: "16 / 2 = ?",
        hints: ["Split 16 in half."],
        choices: [
          { t: "8", correct: true },
          { t: "6", correct: false },
        ],
      },
      {
        id: "r",
        stage: "reflect",
        kind: "reflect",
        prompt: "Ready for the next step?",
        choices: [{ t: "Yes" }, { t: "Need help" }],
      },
    ],
  });

  const shellEnvelope = projectLessonShellToEnvelope({
    lesson: shellLesson,
    targetGrade: "7",
    deliveryLevel: "4",
    learnerContextDigest: "sha256:ctx_disclosure",
  });

  const studioEnvelope = projectStudioToEnvelope({
    objective: {
      skillCode: "CCSS.MATH.7.RP.A.2",
      title: "Unit rates",
      targetGrade: "7",
    },
    deliveryLevel: "4",
    learnerContextDigest: "sha256:ctx_disclosure",
    steps: [
      {
        id: "st-1",
        stage: "learn",
        kind: "observe",
        prompt: "This lesson helps your Individualized Education Program goal with 80 percent accuracy.",
      },
    ],
  });

  const shellResult = await runUnifiedEnvelopeGates({
    envelope: shellEnvelope,
    sourceLesson: shellLesson,
    disclosure: { goalStatements: [goalStatement] },
    reviewEnvelope: makePassingReviewer(),
  });
  const studioResult = await runUnifiedEnvelopeGates({
    envelope: studioEnvelope,
    disclosure: { goalStatements: [goalStatement] },
    reviewEnvelope: makePassingReviewer(),
  });

  assert.equal(shellResult.ok, false);
  assert.equal(studioResult.ok, false);
  assert.ok(shellResult.failedGates.includes("learner-context-disclosure"));
  assert.ok(studioResult.failedGates.includes("learner-context-disclosure"));
});

test("WS5: WS9 red-team review verdict is fail-closed (missing, error, rejected, or same model family)", async () => {
  const studioEnvelope = projectStudioToEnvelope({
    objective: {
      skillCode: "CCSS.MATH.7.RP.A.2",
      title: "Unit rates",
      targetGrade: "7",
    },
    deliveryLevel: "4",
    learnerContextDigest: "sha256:ctx_review",
    steps: makeGrade4ReadableStudioSteps(),
  });

  // 1. Omitted reviewEnvelope -> fails closed
  const missingReview = await runUnifiedEnvelopeGates({
    envelope: studioEnvelope,
  });
  assert.equal(missingReview.ok, false);
  assert.ok(missingReview.failedGates.includes("redteam-review"));
  assert.equal(missingReview.envelope.gateReceipts.reviewVerdict, undefined);
  assert.equal(validateEnvelopeForRendering(missingReview.envelope).ok, false);

  // 2. Throwing reviewEnvelope -> fails closed
  const throwingReview = await runUnifiedEnvelopeGates({
    envelope: studioEnvelope,
    reviewEnvelope: async () => {
      throw new Error("reviewer timeout");
    },
  });
  assert.equal(throwingReview.ok, false);
  assert.ok(throwingReview.failedGates.includes("redteam-review"));

  // 3. Rejected review verdict -> fails closed
  const rejectedReview = await runUnifiedEnvelopeGates({
    envelope: studioEnvelope,
    reviewEnvelope: makePassingReviewer({ passed: false }),
  });
  assert.equal(rejectedReview.ok, false);
  assert.ok(rejectedReview.failedGates.includes("redteam-review"));
  assert.equal(rejectedReview.envelope.gateReceipts.reviewVerdict?.passed, false);

  // 4. Same model family independence violation -> fails closed
  const sameFamilyReview = await runUnifiedEnvelopeGates({
    envelope: studioEnvelope,
    reviewEnvelope: makePassingReviewer({
      reviewerModelFamily: "qwen3_5",
      generatorModelFamily: "qwen3_5",
      passed: true,
    }),
  });
  assert.equal(sameFamilyReview.ok, false);
  assert.ok(sameFamilyReview.failedGates.includes("redteam-review"));
  assert.equal(sameFamilyReview.envelope.gateReceipts.reviewVerdict?.passed, false);
});

test("WS5: kindergarten and homework themes run through the same unified gate runner and emit valid envelopes", async () => {
  const kEnvelope = projectStudioToEnvelope({
    pipeline: "kindergarten",
    theme: "kindergarten",
    objective: {
      skillCode: "CCSS.MATH.K.CC.B.4",
      title: "Count cups to 5",
      targetGrade: "K",
    },
    deliveryLevel: "K",
    learnerContextDigest: "sha256:ctx_k",
    renderProfile: { readAloudAuto: true, visualsFirst: true },
    steps: [
      {
        id: "k-1",
        stage: "learn",
        kind: "observe",
        prompt: "See the red cups. Count one, two, three.",
        visual: { uri: "https://cdn.aivo.example/k/cups.png", alt: "Three red cups" },
      },
      {
        id: "k-2",
        stage: "practice",
        kind: "mark",
        prompt: "Tap the set with 3 cups.",
        options: [
          { id: "a", label: "2 cups" },
          { id: "b", label: "3 cups" },
        ],
      },
    ],
  });

  const hwEnvelope = projectStudioToEnvelope({
    pipeline: "homework",
    theme: "homework",
    objective: {
      skillCode: "CCSS.MATH.5.NF.A.1",
      title: "Add fractions with like parts",
      targetGrade: "5",
    },
    deliveryLevel: "5",
    learnerContextDigest: "sha256:ctx_hw",
    renderProfile: { extraWaitTime: true },
    steps: [
      {
        id: "hw-1",
        stage: "guided",
        kind: "mark",
        prompt: "Look at problem 1. Add 1/4 and 2/4.",
        options: [
          { id: "a", label: "3/4" },
          { id: "b", label: "3/8" },
        ],
      },
    ],
  });

  const kResult = await runUnifiedEnvelopeGates({
    envelope: kEnvelope,
    requiredAccommodations: ["read_aloud", "visual_supports"],
    reviewEnvelope: makePassingReviewer({ verdictId: "rtv_k_001" }),
  });
  const hwResult = await runUnifiedEnvelopeGates({
    envelope: hwEnvelope,
    requiredAccommodations: ["extended_time"],
    reviewEnvelope: makePassingReviewer({ verdictId: "rtv_hw_001" }),
  });

  assert.equal(kResult.ok, true, `k failed: ${kResult.failedGates.join(", ")}`);
  assert.equal(hwResult.ok, true, `hw failed: ${hwResult.failedGates.join(", ")}`);
  assert.equal(kResult.envelope.theme, "kindergarten");
  assert.equal(hwResult.envelope.theme, "homework");
  assert.equal(validateEnvelopeForRendering(kResult.envelope).ok, true);
  assert.equal(validateEnvelopeForRendering(hwResult.envelope).ok, true);
  assert.deepEqual(
    extractRenderedStepSequence(kResult.envelope).map((s) => s.id),
    ["k-1", "k-2"],
  );
  assert.deepEqual(
    extractRenderedStepSequence(hwResult.envelope).map((s) => s.id),
    ["hw-1"],
  );
});
