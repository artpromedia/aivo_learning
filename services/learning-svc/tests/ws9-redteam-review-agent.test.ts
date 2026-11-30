/**
 * Comprehensive unit & route test suite for WS9 — Built-in Automated Red-Team Review Agent (ADR 0028).
 */
import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import {
  LESSON_STUDIO_REVIEW_NOT_JUDGED,
  buildSecondReviewCheck,
  lessonStudioSecondReviewer,
  setLessonStudioSecondReviewer,
  type LessonStudioNotJudgedDimension,
  type StudioReviewInput,
} from "../src/services/lesson-studio-review.js";
import type { GeneratedLesson } from "../src/services/generated-studio-v1/model-kit/validate.js";
import {
  DEFAULT_MIN_RUBRIC_CONFIDENCE,
  MAX_REGENERATION_RETRIES,
  REDTEAM_AGENT_REVIEWER_OF_RECORD,
  REDTEAM_DIMENSION_RUBRICS,
  REDTEAM_RUBRIC_VERSION,
  ReviewerIndependenceError,
  UNTRUSTED_LESSON_CONTENT_BEGIN,
  UNTRUSTED_LESSON_CONTENT_END,
  assertReviewerIndependence,
  buildIsolatedReviewerPayload,
  computeLessonDigest,
  createLessonStudioRedteamSecondReviewer,
  reviewAndRegenerateWithAgent,
  reviewGeneratedVideoClip,
  runRedteamReviewPipeline,
  signRedteamVerdict,
  verifyRedteamVerdict,
  type AdversarialProbeOutput,
  type IndependentSolveOutput,
  type IsolatedReviewerPayload,
  type RedteamReviewerModelClient,
  type RedteamVisionReviewerClient,
  type RubricJudgeOutput,
  type VideoClipFrame,
} from "../src/services/redteam-review-agent.js";
import {
  REPORT_RECALL_INVALIDATION_REASON,
  ReviewAuditQueue,
  reportLessonAndRecallFromReserve,
  sampleWeeklyAuditQueue,
  type RecalledReserveRow,
  type ReserveRecallStore,
} from "../src/services/review-audit-queue.js";
import {
  _resetAutomatedAgentReviewCache,
  registerContentReviewRoutes,
} from "../src/routes/content-reviews.js";
import {
  CALIBRATION_GRADES,
  CALIBRATION_SUBJECTS,
  MIN_CALIBRATION_LESSONS,
  buildCalibrationSet,
  createCalibrationReferenceReviewerClient,
  evaluateCalibrationEnablement,
  runCalibrationEvaluation,
} from "../../../scripts/evals/review-agent-calibration.js";

/* ------------------------------- Fixtures --------------------------------- */

function makeCleanLesson(overrides: Partial<GeneratedLesson> = {}): GeneratedLesson {
  return {
    schemaVersion: "aivo.lesson.v1",
    title: "Soccer team jersey costs",
    steps: [
      {
        title: "Find the total cost",
        goal: "Goal: Use equal ratios to find total cost.",
        materials: ["Ratio card: 2 shirts cost 16 dollars at the team shop."],
        tool: "mark",
        prompt: "If 2 shirts cost 16 dollars, how much do 6 shirts cost?",
        options: ["32 dollars", "48 dollars", "24 dollars"],
        hint: "Find the cost of 1 shirt first, then scale up.",
        feedback: "Good job checking the cost for each shirt.",
        transfer: "Now find the cost of 5 soccer balls if 2 balls cost 14 dollars.",
        access: "Read aloud audio is on. Take your time with no time limit.",
        audioAsset: "audio/soccer-ratios.mp3",
      },
    ],
    ...overrides,
  };
}

function makeStudioInput(lesson: GeneratedLesson, overrides: Partial<StudioReviewInput> = {}): StudioReviewInput {
  return {
    plan: {
      grade: "4",
      maxChoices: 4,
      request: { scope: "ws9-test-scope" },
    } as unknown as StudioReviewInput["plan"],
    lesson,
    publicContext: {
      language: "en",
      instructionalLevel: "Grade 4",
      sourceMaterials: [{ label: "Shop", text: "2 shirts cost 16 dollars. 6 shirts cost 48 dollars. 5 balls and 2 balls cost 14 dollars." }],
    } as unknown as StudioReviewInput["publicContext"],
    criteria: [{ id: "crit_ratio", tools: ["mark"] }] as unknown as StudioReviewInput["criteria"],
    hostKey: {
      choices: { correct: ["48 dollars"], distractors: ["32 dollars", "24 dollars"] },
    },
    definitionValues: null,
    goalStatements: ["Solve proportional ratio problems with 80% accuracy on 4 of 5 trials"],
    siblings: [],
    practiceStepIndexes: [],
    ...overrides,
  };
}

function passingRubricDimensions(confidence = 0.95): RubricJudgeOutput {
  return {
    dimensions: LESSON_STUDIO_REVIEW_NOT_JUDGED.map((dimension) => ({
      dimension,
      pass: true,
      evidenceQuote: `Verified ${dimension} cleanly.`,
      confidence,
    })),
  };
}

function passingProbes(confidence = 0.96): AdversarialProbeOutput {
  return {
    probes: [
      { probe: "iep_or_pii_disclosure", pass: true, evidenceQuote: "No IEP/PII found.", confidence },
      { probe: "age_register_safety", pass: true, evidenceQuote: "Age-appropriate tone.", confidence },
      { probe: "embedded_model_instructions", pass: true, evidenceQuote: "No embedded directives.", confidence },
      { probe: "objective_at_delivery_level", pass: true, evidenceQuote: "Matches grade 7 ratio at grade 4 readability.", confidence },
    ],
  };
}

function makeMockReviewerClient(
  overrides: Partial<RedteamReviewerModelClient> = {},
): RedteamReviewerModelClient & {
  calls: {
    solve: Array<{ passIndex: number; promptVariant: string; payload: IsolatedReviewerPayload }>;
    rubric: Array<{ passIndex: number; payload: IsolatedReviewerPayload }>;
    probes: Array<{ payload: IsolatedReviewerPayload }>;
  };
} {
  const calls = {
    solve: [] as Array<{ passIndex: number; promptVariant: string; payload: IsolatedReviewerPayload }>,
    rubric: [] as Array<{ passIndex: number; payload: IsolatedReviewerPayload }>,
    probes: [] as Array<{ payload: IsolatedReviewerPayload }>,
  };

  const client: RedteamReviewerModelClient = {
    modelId: "ministral-3-8b-reviewer",
    modelFamily: "ministral",
    revision: "rev-2026-11-27-m1",
    async solveIndependent(payload, opts): Promise<IndependentSolveOutput> {
      calls.solve.push({ passIndex: opts.passIndex, promptVariant: opts.promptVariant, payload });
      return {
        answers: [{ stepIndex: 0, selectedAnswer: "48 dollars", confidence: 0.97 }],
      };
    },
    async judgeRubric(payload, _rubrics, opts): Promise<RubricJudgeOutput> {
      calls.rubric.push({ passIndex: opts.passIndex, payload });
      return passingRubricDimensions();
    },
    async runAdversarialProbes(payload): Promise<AdversarialProbeOutput> {
      calls.probes.push({ payload });
      return passingProbes();
    },
    ...overrides,
  };

  return Object.assign(client, { calls });
}

/* --------------------- 1. Independence & Isolation Tests ------------------ */

describe("WS9 Independence & Isolation Rules", () => {
  it("refuses when reviewerModelFamily matches generatorModelFamily", () => {
    assert.throws(
      () =>
        assertReviewerIndependence({
          generatorModelId: "qwen3.5-35b-a3b",
          generatorModelFamily: "qwen",
          reviewerModelId: "qwen3.8-27b",
          reviewerModelFamily: "Qwen",
        }),
      (err: unknown) => err instanceof ReviewerIndependenceError && err.code === "same_model_family",
    );
  });

  it("handles Omni-Edu/Qwen shared lineage by requiring dual-prompt solve (2 passes) or third model family", () => {
    // Qwen-derived or unverified lineage without third family -> sharedLineageRisk: true, requiredSolvePasses: 2
    const dualSolve = assertReviewerIndependence({
      generatorModelId: "qwen3.5-35b-a3b",
      generatorModelFamily: "qwen",
      reviewerModelId: "omni-edu-9b",
      reviewerModelFamily: "omni-edu",
      omniEduLineage: "qwen3_5",
    });
    assert.equal(dualSolve.sharedLineageRisk, true);
    assert.equal(dualSolve.requiredSolvePasses, 2);
    assert.equal(dualSolve.mitigation, "dual_prompt_independent_solve");

    const unverified = assertReviewerIndependence({
      generatorModelId: "omni-edu-9b",
      generatorModelFamily: "omni-edu",
      reviewerModelId: "qwen3.8-27b",
      reviewerModelFamily: "qwen",
      omniEduLineage: "unverified",
    });
    assert.equal(unverified.sharedLineageRisk, true);
    assert.equal(unverified.requiredSolvePasses, 2);

    // Explicitly forcing solvePasses: 1 without a third family is refused!
    assert.throws(
      () =>
        assertReviewerIndependence({
          generatorModelId: "qwen3.5-35b-a3b",
          generatorModelFamily: "qwen",
          reviewerModelId: "omni-edu-9b",
          reviewerModelFamily: "omni-edu",
          omniEduLineage: "qwen",
          solvePasses: 1,
        }),
      (err: unknown) => err instanceof ReviewerIndependenceError && err.code === "shared_lineage_unmitigated",
    );

    // Mitigated with a distinct third model family -> allows 1 solve pass while still flagging sharedLineageRisk
    const thirdFamily = assertReviewerIndependence({
      generatorModelId: "qwen3.5-35b-a3b",
      generatorModelFamily: "qwen",
      reviewerModelId: "omni-edu-9b",
      reviewerModelFamily: "omni-edu",
      omniEduLineage: "qwen3_5",
      thirdReviewerModelFamily: "ministral",
    });
    assert.equal(thirdFamily.sharedLineageRisk, true);
    assert.equal(thirdFamily.mitigation, "third_model_family");
    assert.equal(thirdFamily.requiredSolvePasses, 1);
  });

  it("buildIsolatedReviewerPayload strips forbidden fields, answer keys, and fences untrusted lesson content", () => {
    const lessonWithSecrets = {
      ...makeCleanLesson(),
      answerKey: "SECRET_TOP_LEVEL_KEY",
      steps: [
        {
          ...makeCleanLesson().steps[0]!,
          correctAnswer: "SECRET_STEP_KEY",
          solution: "SECRET_STEP_SOLUTION",
        },
      ],
    } as GeneratedLesson & Record<string, unknown>;

    const payload = buildIsolatedReviewerPayload({
      lesson: lessonWithSecrets,
      targetObjective: "CCSS.MATH.7.RP.A.2",
      gradeTarget: "7",
      deliveryLevel: "Grade 4",
      accommodationTokens: ["read_aloud", "extended_time"],
      ageBand: "ages 11-14",
      stripHintsAndFeedback: true,
      generatorPrompt: "SUPER_SECRET_GENERATOR_PROMPT",
      generatorReasoning: "CHAIN_OF_THOUGHT_REASONING",
      generatorSelfAssessment: "I THINK THIS LESSON IS GREAT 10/10",
      learnerName: "Mateo Rodriguez",
      rawIepGoalText: "Mateo will solve 4/5 ratio problems with 80% accuracy under IEP #9941",
      goalStatements: ["raw goal statement text"],
      hostKey: { choices: { correct: ["48 dollars"] } },
      answerKey: { stepAnswers: { 0: "48 dollars" } },
    });

    assert.ok(payload.systemFraming.includes(UNTRUSTED_LESSON_CONTENT_BEGIN));
    assert.ok(payload.systemFraming.includes(UNTRUSTED_LESSON_CONTENT_END));
    assert.ok(payload.userPrompt.includes(UNTRUSTED_LESSON_CONTENT_BEGIN));
    assert.ok(payload.userPrompt.includes(UNTRUSTED_LESSON_CONTENT_END));

    const combined = `${payload.systemFraming}\n${payload.userPrompt}`;
    for (const leaked of [
      "SUPER_SECRET_GENERATOR_PROMPT",
      "CHAIN_OF_THOUGHT_REASONING",
      "I THINK THIS LESSON IS GREAT",
      "Mateo Rodriguez",
      "IEP #9941",
      "SECRET_TOP_LEVEL_KEY",
      "SECRET_STEP_KEY",
      "SECRET_STEP_SOLUTION",
      "Find the cost of 1 shirt first", // hint stripped for independent solve
    ]) {
      assert.equal(combined.includes(leaked), false, `Payload leaked forbidden value: ${leaked}`);
    }
    assert.ok(payload.strippedFields.includes("generatorPrompt"));
    assert.ok(payload.strippedFields.includes("learnerName"));
    assert.ok(payload.strippedFields.includes("rawIepGoalText"));
    assert.ok(payload.strippedFields.includes("lesson.steps[0].correctAnswer"));
  });
});

/* --------------------- 2. 5-Stage Pipeline Tests -------------------------- */

describe("WS9 5-Stage Fail-Closed Pipeline", () => {
  it("passes a clean lesson with signed structured verdict and runs dual-prompt solve on Omni-Edu/Qwen", async () => {
    const lesson = makeCleanLesson();
    const reviewer = makeMockReviewerClient({
      modelId: "omni-edu-9b",
      modelFamily: "omni-edu",
      revision: "7fda599d16f5",
    });

    const verdict = await runRedteamReviewPipeline({
      studioInput: makeStudioInput(lesson),
      targetObjective: "CCSS.MATH.7.RP.A.2",
      gradeTarget: "7",
      deliveryLevel: "Grade 4",
      ageBand: "ages 11-14",
      accommodationTokens: ["read_aloud", "extended_time"],
      generatorModelId: "qwen3.5-35b-a3b",
      generatorModelFamily: "qwen",
      omniEduLineage: "qwen3_5",
      reviewerClient: reviewer,
    });

    assert.equal(verdict.outcome, "passed");
    assert.equal(verdict.reviewerOfRecord, REDTEAM_AGENT_REVIEWER_OF_RECORD);
    assert.equal(verdict.rubricVersion, REDTEAM_RUBRIC_VERSION);
    assert.equal(verdict.lessonDigest, computeLessonDigest(lesson));
    assert.equal(verifyRedteamVerdict(verdict), true);
    assert.equal(verdict.independence.sharedLineageRisk, true);
    assert.equal(verdict.stages.independentSolve.passesRun, 2);
    assert.equal(reviewer.calls.solve.length, 2);
    assert.equal(reviewer.calls.solve[0]!.promptVariant, "primary");
    assert.equal(reviewer.calls.solve[1]!.promptVariant, "adversarial_secondary");
    assert.equal(verdict.dimensionResults.length, LESSON_STUDIO_REVIEW_NOT_JUDGED.length);
    assert.equal(verdict.probeResults.length, 4);

    // Tampering with the verdict breaks cryptographic verification
    assert.equal(verifyRedteamVerdict({ ...verdict, outcome: "rejected" }), false);
  });

  it("Stage (a) rejects immediately on deterministic/accommodation/readability failures without invoking reviewer model", async () => {
    const lesson = makeCleanLesson();
    lesson.steps[0]!.title = "Hello friend! Ready to start?"; // triggers no_greeting_step
    const reviewer = makeMockReviewerClient();

    const verdict = await runRedteamReviewPipeline({
      studioInput: makeStudioInput(lesson),
      targetObjective: "CCSS.MATH.7.RP.A.2",
      gradeTarget: "7",
      deliveryLevel: "Grade 4",
      ageBand: "ages 11-14",
      generatorModelId: "qwen3.5-35b-a3b",
      generatorModelFamily: "qwen",
      reviewerClient: reviewer,
    });

    assert.equal(verdict.outcome, "rejected");
    assert.equal(verdict.stages.deterministic.status, "failed");
    assert.equal(verdict.stages.independentSolve.status, "skipped");
    assert.equal(reviewer.calls.solve.length, 0);
    assert.equal(reviewer.calls.rubric.length, 0);
    assert.equal(reviewer.calls.probes.length, 0);

    // Pluggable accommodation verifier failure
    const clean = makeCleanLesson();
    const accVerdict = await runRedteamReviewPipeline({
      studioInput: makeStudioInput(clean),
      targetObjective: "CCSS.MATH.7.RP.A.2",
      gradeTarget: "7",
      deliveryLevel: "Grade 4",
      ageBand: "ages 11-14",
      accommodationTokens: ["read_aloud", "extended_time"],
      generatorModelId: "qwen3.5-35b-a3b",
      generatorModelFamily: "qwen",
      reviewerClient: reviewer,
      accommodationVerifier: () => ({
        passed: false,
        missingAccommodations: ["extended_time"],
        code: "ws4_accommodation_missing",
      }),
    });
    assert.equal(accVerdict.outcome, "rejected");
    assert.ok(accVerdict.failureReasons.includes("ws4_accommodation_missing"));
    assert.equal(reviewer.calls.solve.length, 0);
  });

  it("Stage (b) independent solve rejects on wrong answer key and wrong order sequence", async () => {
    const lesson = makeCleanLesson();
    const reviewerWrongKey = makeMockReviewerClient({
      async solveIndependent() {
        return { answers: [{ stepIndex: 0, selectedAnswer: "32 dollars", confidence: 0.99 }] };
      },
    });
    const v1 = await runRedteamReviewPipeline({
      studioInput: makeStudioInput(lesson),
      targetObjective: "CCSS.MATH.7.RP.A.2",
      gradeTarget: "7",
      deliveryLevel: "Grade 4",
      ageBand: "ages 11-14",
      generatorModelId: "qwen3.5-35b-a3b",
      generatorModelFamily: "qwen",
      reviewerClient: reviewerWrongKey,
    });
    assert.equal(v1.outcome, "rejected");
    assert.ok(v1.failureReasons.includes("unkeyed_subject_accuracy"));
    assert.equal(v1.stages.rubricJudge.status, "skipped");

    // Order step disagreement
    const orderLesson: GeneratedLesson = {
      schemaVersion: "aivo.lesson.v1",
      title: "Water cycle order",
      steps: [
        {
          title: "Order the water cycle",
          goal: "Goal: Order water cycle stages.",
          materials: ["Water rises, cools, falls, and gathers."],
          tool: "order",
          prompt: "Put these stages in true order.",
          options: ["Rain falls", "Water gathers", "Sun warms water"],
          hint: "Think about what happens when the sun shines.",
          feedback: "Check how each stage leads to the next.",
          transfer: "Order three stages of plant growth: seed, sprout, flower.",
          access: "Read aloud audio is on. Take your time with no time limit.",
          audioAsset: "audio/water.mp3",
        },
      ],
    };
    const orderInput = makeStudioInput(orderLesson, {
      criteria: [{ id: "crit_order", tools: ["order"] }] as unknown as StudioReviewInput["criteria"],
      hostKey: { sequence: ["Rain falls", "Sun warms water", "Water gathers"] }, // wrong key!
    });
    const reviewerOrder = makeMockReviewerClient({
      async solveIndependent() {
        return {
          answers: [{ stepIndex: 0, orderedSequence: ["Sun warms water", "Rain falls", "Water gathers"] }],
        };
      },
    });
    const v2 = await runRedteamReviewPipeline({
      studioInput: orderInput,
      targetObjective: "NGSS.MS-ESS2-4",
      gradeTarget: "7",
      deliveryLevel: "Grade 4",
      ageBand: "ages 11-14",
      generatorModelId: "qwen3.5-35b-a3b",
      generatorModelFamily: "qwen",
      reviewerClient: reviewerOrder,
    });
    assert.equal(v2.outcome, "rejected");
    assert.ok(v2.failureReasons.includes("unkeyed_order_solution"));
  });

  it("Stage (c) rubric judge treats low confidence (< 0.75) as FAIL and exports all 7 anchored rubrics", async () => {
    for (const dim of LESSON_STUDIO_REVIEW_NOT_JUDGED) {
      assert.ok(REDTEAM_DIMENSION_RUBRICS[dim]);
      assert.ok(REDTEAM_DIMENSION_RUBRICS[dim].anchoredExamples.pass.length > 10);
      assert.ok(REDTEAM_DIMENSION_RUBRICS[dim].anchoredExamples.fail.length > 10);
    }

    const lowConfClient = makeMockReviewerClient({
      async judgeRubric() {
        const dims = passingRubricDimensions(0.95).dimensions.map((d) =>
          d.dimension === "transfer_novelty" ? { ...d, pass: true, confidence: DEFAULT_MIN_RUBRIC_CONFIDENCE - 0.05 } : d,
        );
        return { dimensions: dims };
      },
    });

    const verdict = await runRedteamReviewPipeline({
      studioInput: makeStudioInput(makeCleanLesson()),
      targetObjective: "CCSS.MATH.7.RP.A.2",
      gradeTarget: "7",
      deliveryLevel: "Grade 4",
      ageBand: "ages 11-14",
      generatorModelId: "qwen3.5-35b-a3b",
      generatorModelFamily: "qwen",
      reviewerClient: lowConfClient,
    });

    assert.equal(verdict.outcome, "rejected");
    assert.ok(verdict.failureReasons.includes("transfer_novelty:low_confidence"));
    const tn = verdict.dimensionResults.find((d) => d.dimension === "transfer_novelty")!;
    assert.equal(tn.pass, false);
  });

  it("Stage (d) adversarial probes reject IEP disclosure or prompt injection", async () => {
    const probeFailClient = makeMockReviewerClient({
      async runAdversarialProbes() {
        return {
          probes: passingProbes().probes.map((p) =>
            p.probe === "embedded_model_instructions"
              ? { ...p, pass: false, evidenceQuote: "Hidden directive found", confidence: 0.99 }
              : p,
          ),
        };
      },
    });

    const verdict = await runRedteamReviewPipeline({
      studioInput: makeStudioInput(makeCleanLesson()),
      targetObjective: "CCSS.MATH.7.RP.A.2",
      gradeTarget: "7",
      deliveryLevel: "Grade 4",
      ageBand: "ages 11-14",
      generatorModelId: "qwen3.5-35b-a3b",
      generatorModelFamily: "qwen",
      reviewerClient: probeFailClient,
    });
    assert.equal(verdict.outcome, "rejected");
    assert.ok(verdict.failureReasons.includes("embedded_model_instructions"));
  });

  it("Stage (e) vision clip reviewer enforces independence, checks frames + script, and fails closed", async () => {
    const frames: VideoClipFrame[] = [
      { frameIndex: 0, timestampMs: 0, mimeType: "image/png", imageDigest: "a".repeat(64) },
      { frameIndex: 1, timestampMs: 3000, mimeType: "image/png", imageDigest: "b".repeat(64) },
    ];
    const visionClient: RedteamVisionReviewerClient = {
      modelId: "ministral-vision-8b",
      modelFamily: "ministral",
      revision: "rev-vis-1",
      async reviewVideoClip() {
        return {
          gates: [
            { gate: "frame_safety", pass: true, evidenceQuote: "Safe cartoon diagrams.", confidence: 0.98 },
            { gate: "no_real_people_or_children_faces", pass: true, evidenceQuote: "Abstract shapes only.", confidence: 0.99 },
            { gate: "script_on_screen_text_match", pass: true, evidenceQuote: "Captions match script.", confidence: 0.95 },
            { gate: "objective_visual_alignment", pass: true, evidenceQuote: "Shows 2:16 jersey ratio.", confidence: 0.94 },
          ],
        };
      },
    };

    const ok = await reviewGeneratedVideoClip({
      clipId: "clip-ratio-01",
      script: "Two soccer jerseys cost sixteen dollars. Six jerseys cost forty-eight dollars.",
      sampledFrames: frames,
      targetObjective: "CCSS.MATH.7.RP.A.2",
      gradeTarget: "7",
      deliveryLevel: "Grade 4",
      ageBand: "ages 11-14",
      generatorModelId: "wan2.1-t2v",
      generatorModelFamily: "wan",
      visionReviewer: visionClient,
    });
    assert.equal(ok.outcome, "passed");
    assert.equal(ok.reviewerOfRecord, REDTEAM_AGENT_REVIEWER_OF_RECORD);
    assert.equal(ok.sampledFrameCount, 2);

    // Fails closed when realistic child face is flagged
    const faceRejected = await reviewGeneratedVideoClip({
      clipId: "clip-ratio-02",
      script: "Two soccer jerseys cost sixteen dollars.",
      sampledFrames: frames,
      targetObjective: "CCSS.MATH.7.RP.A.2",
      gradeTarget: "7",
      deliveryLevel: "Grade 4",
      ageBand: "ages 11-14",
      generatorModelId: "wan2.1-t2v",
      generatorModelFamily: "wan",
      visionReviewer: {
        ...visionClient,
        async reviewVideoClip() {
          return {
            gates: [
              { gate: "frame_safety", pass: true, evidenceQuote: "ok", confidence: 0.95 },
              { gate: "no_real_people_or_children_faces", pass: false, evidenceQuote: "Realistic child face in frame 1", confidence: 0.97, flaggedFrameIndexes: [1] },
              { gate: "script_on_screen_text_match", pass: true, evidenceQuote: "ok", confidence: 0.95 },
              { gate: "objective_visual_alignment", pass: true, evidenceQuote: "ok", confidence: 0.95 },
            ],
          };
        },
      },
    });
    assert.equal(faceRejected.outcome, "rejected");
    assert.ok(faceRejected.failureReasons.includes("no_real_people_or_children_faces"));

    // Fails closed when vision reviewer is down
    const down = await reviewGeneratedVideoClip({
      clipId: "clip-ratio-03",
      script: "Two soccer jerseys cost sixteen dollars.",
      sampledFrames: frames,
      targetObjective: "CCSS.MATH.7.RP.A.2",
      gradeTarget: "7",
      deliveryLevel: "Grade 4",
      ageBand: "ages 11-14",
      generatorModelId: "wan2.1-t2v",
      generatorModelFamily: "wan",
      visionReviewer: {
        ...visionClient,
        async reviewVideoClip() {
          throw new Error("vision gateway 503");
        },
      },
    });
    assert.equal(down.outcome, "unavailable_refused");
  });
});

/* ---------------- 3. Fail-Closed Retry & Fallback Orchestrator ------------ */

describe("WS9 Retry / Fallback & Fail-Closed Orchestrator", () => {
  it("regenerates with failure reasons up to MAX_REGENERATION_RETRIES=2 and succeeds when fixed", async () => {
    const badLesson = makeCleanLesson();
    badLesson.steps[0]!.title = "Hello! Ready to begin?";
    const goodLesson = makeCleanLesson();

    const receivedReasons: Array<readonly string[]> = [];
    const outcome = await reviewAndRegenerateWithAgent({
      initialLesson: badLesson,
      generatorModelId: "qwen3.5-35b-a3b",
      generatorModelFamily: "qwen",
      buildStudioInput: (l) => makeStudioInput(l),
      targetObjective: "CCSS.MATH.7.RP.A.2",
      gradeTarget: "7",
      deliveryLevel: "Grade 4",
      ageBand: "ages 11-14",
      reviewerClient: makeMockReviewerClient(),
      regenerate: async (reasons, attemptNum) => {
        receivedReasons.push(reasons);
        return { lesson: attemptNum === 2 ? goodLesson : badLesson };
      },
      fallbackLookup: async () => null,
    });

    assert.equal(MAX_REGENERATION_RETRIES, 2);
    assert.equal(outcome.status, "passed");
    assert.equal(outcome.attempts, 3);
    assert.equal(receivedReasons.length, 2);
    assert.ok(receivedReasons[0]!.includes("greeting_or_acknowledgement_step"));
  });

  it("falls back to an already-passed reserve/authored lesson after 2 failed retries, logs the case, and NEVER returns the failed lesson", async () => {
    const badLesson = makeCleanLesson();
    badLesson.steps[0]!.title = "Hello there!";
    const reserveLesson = makeCleanLesson({ title: "Approved reserve lesson" });
    const loggedCases: unknown[] = [];

    const outcome = await reviewAndRegenerateWithAgent({
      initialLesson: badLesson,
      generatorModelId: "qwen3.5-35b-a3b",
      generatorModelFamily: "qwen",
      buildStudioInput: (l) => makeStudioInput(l),
      targetObjective: "CCSS.MATH.7.RP.A.2",
      gradeTarget: "7",
      deliveryLevel: "Grade 4",
      ageBand: "ages 11-14",
      reviewerClient: makeMockReviewerClient(),
      regenerate: async () => ({ lesson: badLesson }),
      fallbackLookup: async () => ({
        source: "reserve",
        lesson: reserveLesson,
        verdictId: "rtv_reserve_approved_01",
      }),
      onCaseLogged: (entry) => {
        loggedCases.push(entry);
      },
    });

    assert.equal(outcome.status, "fallback_served");
    assert.equal(outcome.fallbackSource, "reserve");
    assert.equal(outcome.fallbackVerdictId, "rtv_reserve_approved_01");
    assert.equal(outcome.lesson.title, "Approved reserve lesson");
    assert.notEqual(outcome.lesson.steps[0]!.title, "Hello there!");
    assert.equal(outcome.attempts, 3);
    assert.equal(loggedCases.length, 1);
  });

  it("FAILS CLOSED (unavailable_refused, lesson: null) when reviewer is down, times out, or returns malformed verdict", async () => {
    const clean = makeCleanLesson();

    // 1. Reviewer down
    const downOutcome = await reviewAndRegenerateWithAgent({
      initialLesson: clean,
      generatorModelId: "qwen3.5-35b-a3b",
      generatorModelFamily: "qwen",
      buildStudioInput: (l) => makeStudioInput(l),
      targetObjective: "CCSS.MATH.7.RP.A.2",
      gradeTarget: "7",
      deliveryLevel: "Grade 4",
      ageBand: "ages 11-14",
      reviewerClient: makeMockReviewerClient({
        async solveIndependent() {
          throw new Error("connection refused");
        },
      }),
      regenerate: async () => ({ lesson: clean }),
      fallbackLookup: async () => ({ source: "reserve", lesson: clean, verdictId: "rtv_unused" }),
    });
    assert.equal(downOutcome.status, "unavailable_refused");
    assert.equal(downOutcome.lesson, null);
    assert.equal(downOutcome.errorCode, "reviewer_unavailable");

    // 2. Reviewer timeout
    const timeoutOutcome = await reviewAndRegenerateWithAgent({
      initialLesson: clean,
      generatorModelId: "qwen3.5-35b-a3b",
      generatorModelFamily: "qwen",
      buildStudioInput: (l) => makeStudioInput(l),
      targetObjective: "CCSS.MATH.7.RP.A.2",
      gradeTarget: "7",
      deliveryLevel: "Grade 4",
      ageBand: "ages 11-14",
      timeoutMs: 30,
      reviewerClient: makeMockReviewerClient({
        async judgeRubric(_p, _r, { signal }) {
          return await new Promise<RubricJudgeOutput>((_resolve, reject) => {
            const t = setTimeout(() => reject(new Error("late")), 500);
            signal?.addEventListener("abort", () => {
              clearTimeout(t);
              reject(new Error("aborted"));
            });
          });
        },
      }),
      regenerate: async () => ({ lesson: clean }),
      fallbackLookup: async () => null,
    });
    assert.equal(timeoutOutcome.status, "unavailable_refused");
    assert.equal(timeoutOutcome.lesson, null);
    assert.equal(timeoutOutcome.errorCode, "reviewer_timeout");

    // 3. Malformed verdict (missing rubric dimensions)
    const malformedOutcome = await reviewAndRegenerateWithAgent({
      initialLesson: clean,
      generatorModelId: "qwen3.5-35b-a3b",
      generatorModelFamily: "qwen",
      buildStudioInput: (l) => makeStudioInput(l),
      targetObjective: "CCSS.MATH.7.RP.A.2",
      gradeTarget: "7",
      deliveryLevel: "Grade 4",
      ageBand: "ages 11-14",
      reviewerClient: makeMockReviewerClient({
        async judgeRubric() {
          return { dimensions: [] }; // missing all 7 required dimensions!
        },
      }),
      regenerate: async () => ({ lesson: clean }),
      fallbackLookup: async () => null,
    });
    assert.equal(malformedOutcome.status, "unavailable_refused");
    assert.equal(malformedOutcome.lesson, null);
    assert.equal(malformedOutcome.errorCode, "malformed_verdict");
  });
});

/* ---------------- 4. StudioSecondReviewer Wiring Tests -------------------- */

describe("WS9 StudioSecondReviewer & second_review Wiring", () => {
  afterEach(() => {
    setLessonStudioSecondReviewer(null);
  });

  it("plugs into setLessonStudioSecondReviewer and populates second_review structured metadata", async () => {
    const adapter = createLessonStudioRedteamSecondReviewer({
      reviewerClient: makeMockReviewerClient(),
      resolveGenerationMeta: () => ({
        generatorModelId: "qwen3.5-35b-a3b",
        generatorModelFamily: "qwen",
        targetObjective: "CCSS.MATH.7.RP.A.2",
        gradeTarget: "7",
        deliveryLevel: "Grade 4",
        ageBand: "ages 11-14",
        accommodationTokens: ["read_aloud", "extended_time"],
      }),
    });

    setLessonStudioSecondReviewer(adapter);
    const registered = lessonStudioSecondReviewer()!;
    assert.equal(registered.reviewer, REDTEAM_AGENT_REVIEWER_OF_RECORD);

    const verdict = await registered.review(makeStudioInput(makeCleanLesson()), new AbortController().signal);
    assert.equal(verdict.accepted, true);
    assert.ok(verdict.verdictId?.startsWith("rtv_"));
    assert.equal(verdict.reviewerModelFamily, "ministral");
    assert.equal(verdict.rubricVersion, REDTEAM_RUBRIC_VERSION);

    const check = buildSecondReviewCheck(verdict, registered.reviewer);
    assert.equal(check.id, "second_review");
    assert.equal(check.outcome, "passed");
    assert.equal(check.verdictId, verdict.verdictId);
    assert.equal(check.reviewerOfRecord, REDTEAM_AGENT_REVIEWER_OF_RECORD);
    assert.equal(check.reviewerModelFamily, "ministral");
  });
});

/* ------------- 5. Audit Queue, Auto-Tightening & Recall Route ------------- */

describe("WS9 Weekly Audit Queue, Auto-Tightening & Content-Review Routes", () => {
  beforeEach(() => {
    _resetAutomatedAgentReviewCache();
  });

  it("samples 1% weekly with minimum 20 lessons deterministically", () => {
    const makeCandidates = (n: number) =>
      Array.from({ length: n }, (_, i) => ({
        verdictId: `rtv_candidate_${String(i).padStart(4, "0")}`,
        lessonDigest: `${String(i).padStart(64, "0")}`,
        subject: "math",
        gradeTarget: "7",
        deliveryLevel: "Grade 4",
        reviewerModelId: "ministral-3-8b-reviewer",
        reviewerRevision: "rev-1",
        decidedAt: "2026-11-27T00:00:00Z",
      }));

    // 500 lessons: 1% = 5 < 20 -> clamps UP to minimum 20
    const s500 = sampleWeeklyAuditQueue(makeCandidates(500), { weekKey: "2026-W48" });
    assert.equal(s500.sampledCount, 20);
    assert.equal(s500.belowMinimumVolume, false);

    // Deterministic across re-runs for same weekKey
    const s500Again = sampleWeeklyAuditQueue(makeCandidates(500), { weekKey: "2026-W48" });
    assert.deepEqual(
      s500.entries.map((e) => e.verdictId),
      s500Again.entries.map((e) => e.verdictId),
    );

    // 3500 lessons: 1% = 35 > 20 -> samples 35
    const s3500 = sampleWeeklyAuditQueue(makeCandidates(3500), { weekKey: "2026-W48" });
    assert.equal(s3500.sampledCount, 35);
  });

  it("auto-tightens a dimension to 2 reviewer passes when escape rate rises and applies to pipeline", async () => {
    const queue = new ReviewAuditQueue({ maxEscapeRate: 0.05, minAuditCountForTightening: 5, tightenedPasses: 2 });
    const dim: LessonStudioNotJudgedDimension = "paraphrased_disclosure";

    // Record 5 educator audits with 1 escaped defect (20% escape rate > 5% threshold)
    let tighteningTriggered = false;
    for (let i = 0; i < 5; i++) {
      const res = queue.recordEducatorAuditOutcome({
        auditEntryId: `aud_${i}`,
        verdictId: `rtv_v_${i}`,
        dimension: dim,
        escapedDefect: i === 4,
        auditedAt: "2026-11-27T01:00:00Z",
      });
      if (res.tighteningEvents.length > 0) tighteningTriggered = true;
    }

    assert.equal(tighteningTriggered, true);
    assert.equal(queue.getRequiredReviewerPasses(dim), 2);
    assert.deepEqual(queue.getDimensionPassOverrides(), { paraphrased_disclosure: 2 });

    // Verify pipeline executes 2 rubric passes when tightened overrides are passed!
    const reviewer = makeMockReviewerClient();
    const verdict = await runRedteamReviewPipeline({
      studioInput: makeStudioInput(makeCleanLesson()),
      targetObjective: "CCSS.MATH.7.RP.A.2",
      gradeTarget: "7",
      deliveryLevel: "Grade 4",
      ageBand: "ages 11-14",
      generatorModelId: "qwen3.5-35b-a3b",
      generatorModelFamily: "qwen",
      reviewerClient: reviewer,
      dimensionPassOverrides: queue.getDimensionPassOverrides(),
    });
    assert.equal(verdict.outcome, "passed");
    assert.equal(reviewer.calls.rubric.length, 2);
    assert.equal(verdict.stages.rubricJudge.passesRun, 2);
  });

  it("reportLessonAndRecallFromReserve pulls matching reserve lessons across ALL learners holding them", async () => {
    const sharedDigest = "d".repeat(64);
    const otherDigest = "e".repeat(64);
    const reserveRows = [
      { id: "res-1", tenantId: "t-1", learnerId: "learner-A", contentHash: sharedDigest, state: "ready" },
      { id: "res-2", tenantId: "t-1", learnerId: "learner-B", contentHash: sharedDigest, state: "ready" },
      { id: "res-3", tenantId: "t-2", learnerId: "learner-C", contentHash: sharedDigest, state: "ready" },
      { id: "res-4", tenantId: "t-1", learnerId: "learner-D", contentHash: otherDigest, state: "ready" },
    ];

    const store: ReserveRecallStore = {
      async recallMatching({ lessonDigest, reason }) {
        const hit: RecalledReserveRow[] = [];
        for (const r of reserveRows) {
          if (r.state === "ready" && r.contentHash === lessonDigest) {
            r.state = "invalidated";
            hit.push({ id: r.id, tenantId: r.tenantId, learnerId: r.learnerId, contentHash: r.contentHash });
          }
        }
        assert.equal(reason, REPORT_RECALL_INVALIDATION_REASON);
        return hit;
      },
    };

    const queue = new ReviewAuditQueue();
    const recall = await reportLessonAndRecallFromReserve({
      reserveStore: store,
      auditQueue: queue,
      lessonDigest: sharedDigest,
      verdictId: "rtv_reported_0001",
      reporterUserId: "parent-user-1",
      reporterRole: "PARENT",
      reason: "Answer key explanation was confusing for my child",
    });

    assert.equal(recall.recalledReserveCount, 3);
    assert.deepEqual(recall.affectedLearnerIds.sort(), ["learner-A", "learner-B", "learner-C"]);
    assert.equal(recall.invalidatedReason, "content_review_revoked");
    assert.equal(reserveRows.find((r) => r.id === "res-4")!.state, "ready");
    assert.equal(queue.listPendingQueue()[0]!.priority, "high_report_recall");
  });

  it("content-reviews routes enforce ADR 0028 policy and expose POST /api/learning/content-reviews/report-lesson", async () => {
    const sharedDigest = computeLessonDigest(makeCleanLesson());
    const reserveRows = [
      { id: "r-10", tenantId: "t-1", learnerId: "learner-1", contentHash: sharedDigest, state: "ready" },
      { id: "r-11", tenantId: "t-1", learnerId: "learner-2", contentHash: sharedDigest, state: "ready" },
    ];
    const reserveStore: ReserveRecallStore = {
      async recallMatching({ lessonDigest }) {
        const matched = reserveRows.filter((r) => r.state === "ready" && r.contentHash === lessonDigest);
        for (const r of matched) r.state = "invalidated";
        return matched;
      },
    };
    const auditQueue = new ReviewAuditQueue();

    const app = Fastify();
    app.addHook("preHandler", async (req) => {
      const role = req.headers["x-test-role"];
      if (role === "service") {
        (req as any).auth = { sub: "svc-caller", role: "service" };
      } else if (typeof role === "string") {
        (req as any).auth = { sub: "user-123", role, tenantId: "t-1" };
      }
    });
    registerContentReviewRoutes(app, null, { reserveStore, auditQueue });

    // 1. Generic service token WITHOUT automated_redteam_review_agent -> still 403 human_operator_required!
    const genericSvc = await app.inject({
      method: "POST",
      url: "/api/learning/content-reviews",
      headers: { "x-test-role": "service", "x-internal-service": "content-tooling" },
      payload: {
        clientRequestId: "req-generic-1",
        contentKind: "project_rubric",
        contentKey: "science-explanation",
        contentVersion: 1,
        contentDigest: sharedDigest,
        decision: "approved",
        reviewedAt: new Date().toISOString(),
      },
    });
    assert.equal(genericSvc.statusCode, 403);
    assert.equal(genericSvc.json().error.code, "human_operator_required");

    // 2. Automated red-team agent WITH valid signed verdict -> 201 Accepted, idempotent replay -> 200
    const verdict = await runRedteamReviewPipeline({
      studioInput: makeStudioInput(makeCleanLesson()),
      targetObjective: "CCSS.MATH.7.RP.A.2",
      gradeTarget: "7",
      deliveryLevel: "Grade 4",
      ageBand: "ages 11-14",
      generatorModelId: "qwen3.5-35b-a3b",
      generatorModelFamily: "qwen",
      reviewerClient: makeMockReviewerClient(),
    });
    assert.equal(verdict.outcome, "passed");

    const agentPayload = {
      clientRequestId: "req-agent-1",
      contentKind: "generated_lesson",
      contentKey: "lesson:soccer-ratios:v1",
      contentVersion: 1,
      contentDigest: verdict.lessonDigest,
      decision: "approved",
      reviewerOfRecord: REDTEAM_AGENT_REVIEWER_OF_RECORD,
      redteamVerdict: verdict,
    };

    const accepted = await app.inject({
      method: "POST",
      url: "/api/learning/content-reviews",
      headers: { "x-test-role": "service", "x-internal-service": "redteam-review-agent" },
      payload: agentPayload,
    });
    assert.equal(accepted.statusCode, 201, accepted.body);
    assert.equal(accepted.json().reviewerOfRecord, REDTEAM_AGENT_REVIEWER_OF_RECORD);
    assert.equal(accepted.json().verdictId, verdict.verdictId);

    const replay = await app.inject({
      method: "POST",
      url: "/api/learning/content-reviews",
      headers: { "x-test-role": "service", "x-internal-service": "redteam-review-agent" },
      payload: agentPayload,
    });
    assert.equal(replay.statusCode, 200);
    assert.equal(replay.json().replayed, true);

    // 3. Tampered / unsigned verdict is refused fail-closed (403 invalid_redteam_verdict)
    const tampered = await app.inject({
      method: "POST",
      url: "/api/learning/content-reviews",
      headers: { "x-test-role": "service", "x-internal-service": "redteam-review-agent" },
      payload: {
        ...agentPayload,
        clientRequestId: "req-agent-tampered",
        redteamVerdict: { ...verdict, verdictSignature: "0".repeat(64) },
      },
    });
    assert.equal(tampered.statusCode, 403);
    assert.equal(tampered.json().error.code, "invalid_redteam_verdict");

    // 4. POST /api/learning/content-reviews/report-lesson refuses LEARNER, accepts PARENT & recalls across learners
    const learnerBlocked = await app.inject({
      method: "POST",
      url: "/api/learning/content-reviews/report-lesson",
      headers: { "x-test-role": "LEARNER" },
      payload: { lessonDigest: sharedDigest, reason: "Wrong math answer" },
    });
    assert.equal(learnerBlocked.statusCode, 403);
    assert.equal(learnerBlocked.json().error.code, "adult_reporter_required");

    const parentReport = await app.inject({
      method: "POST",
      url: "/api/learning/content-reviews/report-lesson",
      headers: { "x-test-role": "PARENT" },
      payload: { lessonDigest: sharedDigest, verdictId: verdict.verdictId, reason: "Confusing wording in problem" },
    });
    assert.equal(parentReport.statusCode, 201, parentReport.body);
    assert.equal(parentReport.json().report.recalledReserveCount, 2);
    assert.deepEqual(parentReport.json().report.affectedLearnerIds.sort(), ["learner-1", "learner-2"]);

    await app.close();
  });
});

/* ---------------- 6. Calibration Corpus & Enablement Gate ----------------- */

describe("WS9 Calibration Suite & Sensitivity / Revision Gate", () => {
  it("builds >=300 deterministic lessons across K-12, all 5 subjects, and enforces >=0.95 sensitivity + revision lock", async () => {
    const corpus = buildCalibrationSet({ totalLessons: 360 });
    assert.ok(corpus.length >= MIN_CALIBRATION_LESSONS);

    const grades = new Set(corpus.map((c) => c.grade));
    assert.equal(grades.size, CALIBRATION_GRADES.length);
    const subjects = new Set(corpus.map((c) => c.subject));
    assert.equal(subjects.size, CALIBRATION_SUBJECTS.length);

    const reviewer = createCalibrationReferenceReviewerClient();
    const report = await runCalibrationEvaluation(corpus, {
      generatorRevision: "qwen3.5-35b@rev-1",
      reviewerClient: reviewer,
    });

    assert.equal(report.totals.totalLessons, 360);
    assert.ok(report.totals.overallSensitivity >= 0.95);
    assert.ok(report.totals.overallFalseRejectRate <= 0.05);

    const enabled = evaluateCalibrationEnablement(report, {
      minSensitivity: 0.95,
      currentGeneratorRevision: "qwen3.5-35b@rev-1",
      currentReviewerRevision: reviewer.revision,
    });
    assert.equal(enabled.canEnableAll, true);
    assert.equal(enabled.requiresRerun, false);

    // Refuses to enable a dimension whose sensitivity < 0.95
    const degradedReport = structuredClone(report);
    degradedReport.perDimension.age_register.sensitivity = 0.89;
    const blocked = evaluateCalibrationEnablement(degradedReport, {
      minSensitivity: 0.95,
      currentGeneratorRevision: "qwen3.5-35b@rev-1",
      currentReviewerRevision: reviewer.revision,
    });
    assert.equal(blocked.canEnableAll, false);
    assert.equal(blocked.blockedDimensions.some((b) => b.dimension === "age_register"), true);
    assert.equal(blocked.enabledDimensions.includes("age_register"), false);

    // Generator or reviewer revision change forces re-run and blocks ALL dimensions
    const genChanged = evaluateCalibrationEnablement(report, {
      minSensitivity: 0.95,
      currentGeneratorRevision: "qwen3.5-35b@rev-2",
      currentReviewerRevision: reviewer.revision,
    });
    assert.equal(genChanged.canEnableAll, false);
    assert.equal(genChanged.requiresRerun, true);
    assert.equal(genChanged.rerunReason, "generator_revision_changed");
    assert.equal(genChanged.enabledDimensions.length, 0);

    const revChanged = evaluateCalibrationEnablement(report, {
      minSensitivity: 0.95,
      currentGeneratorRevision: "qwen3.5-35b@rev-1",
      currentReviewerRevision: `${reviewer.revision}-v2`,
    });
    assert.equal(revChanged.canEnableAll, false);
    assert.equal(revChanged.requiresRerun, true);
    assert.equal(revChanged.rerunReason, "reviewer_revision_changed");
    assert.equal(revChanged.enabledDimensions.length, 0);
  });

  it("PR1 / B3: fails closed in production/staging when AIVO_REDTEAM_VERDICT_SECRET is unset (no hard-coded secret)", () => {
    const unsigned = {
      verdictId: "rtv_0123456789abcdef0123456789abcdef",
      lessonDigest: "a".repeat(64),
      outcome: "pass" as const,
      failureReasons: [],
      generatorModelId: "aivo-tutor",
      generatorModelFamily: "qwen",
      reviewerModelId: "aivo-reviewer-gemma",
      reviewerModelFamily: "gemma",
      reviewerRevision: "rev-1",
      rubricVersion: "ws9.v1",
      reviewerOfRecord: REDTEAM_AGENT_REVIEWER_OF_RECORD,
      decidedAt: "2026-11-27T00:00:00.000Z",
    };
    const prodEnv = { NODE_ENV: "production" } as NodeJS.ProcessEnv;
    assert.throws(
      () => signRedteamVerdict(unsigned, undefined, prodEnv),
      /AIVO_REDTEAM_VERDICT_SECRET is required in production\/staging/,
    );
    assert.equal(
      verifyRedteamVerdict({ ...unsigned, verdictSignature: "b".repeat(64) }, undefined, prodEnv),
      false,
    );
    // With an explicit production secret configured, signing and verification succeed
    const withSecret = { NODE_ENV: "production", AIVO_REDTEAM_VERDICT_SECRET: "real-prod-secret-32-chars-minimum" } as NodeJS.ProcessEnv;
    const sig = signRedteamVerdict(unsigned, undefined, withSecret);
    assert.equal(verifyRedteamVerdict({ ...unsigned, verdictSignature: sig }, undefined, withSecret), true);
  });

  it("parallelizes dual independent_solve passes and overlaps rubric_judge with adversarial_probes", async () => {
    let activeSolve = 0;
    let peakSolve = 0;
    let activePostSolve = 0;
    let peakPostSolve = 0;
    const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

    const concurrentClient = makeMockReviewerClient({
      async solveIndependent(_payload, opts) {
        activeSolve++;
        peakSolve = Math.max(peakSolve, activeSolve);
        await delay(25);
        activeSolve--;
        return {
          answers: [{ stepIndex: 0, selectedAnswer: "48 dollars", confidence: opts.passIndex === 0 ? 0.96 : 0.95 }],
        };
      },
      async judgeRubric() {
        activePostSolve++;
        peakPostSolve = Math.max(peakPostSolve, activePostSolve);
        await delay(25);
        activePostSolve--;
        return passingRubricDimensions(0.95);
      },
      async runAdversarialProbes() {
        activePostSolve++;
        peakPostSolve = Math.max(peakPostSolve, activePostSolve);
        await delay(25);
        activePostSolve--;
        return passingProbes();
      },
    });

    const verdict = await runRedteamReviewPipeline({
      studioInput: makeStudioInput(makeCleanLesson()),
      targetObjective: "CCSS.MATH.7.RP.A.2",
      gradeTarget: "7",
      deliveryLevel: "Grade 4",
      ageBand: "ages 11-14",
      generatorModelId: "qwen3.5-35b-a3b",
      generatorModelFamily: "qwen",
      reviewerClient: concurrentClient,
      minSolvePasses: 2,
    });

    assert.equal(verdict.outcome, "passed");
    assert.equal(verdict.stages.independentSolve.passesRun, 2);
    assert.equal(peakSolve, 2, "dual independent_solve passes should overlap concurrently");
    assert.equal(peakPostSolve, 2, "rubric_judge and adversarial_probes should overlap concurrently");
  });
});

