/**
 * Lesson journey audit, wave 1 (CC1-CC3), on the served-lesson gate:
 *
 *   V1  the gate and the WS9 reviewer judge a served lesson against the
 *       contract objective for the served skill, and a generated lesson whose
 *       objective names a different concept is refused as objective_drift;
 *   V2  the reviewer sees the lesson's role toward the class objective and the
 *       teacher's method lines (quoted, as data), and a verdict judged without
 *       that context is never reused for a review that has it;
 *   V3  AIVO_LESSON_SHELL_ENVELOPE_GATE_MEASURE runs the same gate measure-only
 *       in the background, capped per process.
 *
 * LABEL: ci-local-synthetic. Lessons, contracts and reviewer replies are synthetic.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Lesson } from "@aivo/lesson-shell";
import type { LessonInstructionContract } from "@aivo/pedagogy";
import { OBJECTIVE_DRIFT_REASON } from "@aivo/aivo-intelligence-contracts";
import { redteamReviewVerdicts } from "@aivo/db";
import { exportMetrics } from "@aivo/observability";
import { LESSON_STUDIO_REVIEW_NOT_JUDGED } from "../src/services/lesson-studio-review.js";
import {
  REVIEWER_TEACHER_METHOD_LINES_MAX,
  computeRedteamReviewBasis,
  type IsolatedReviewerPayload,
  type RedteamReviewerModelClient,
} from "../src/services/redteam-review-agent.js";
import {
  gateServedShellLesson,
  lessonShellEnvelopeGateMeasured,
  measuredGateMaxInFlight,
  objectiveDriftOf,
  scheduleMeasuredShellGate,
  servedObjectiveContextOf,
} from "../src/services/served-lesson-gate.js";
import { buildLessonGateRefusal, classifyServedGateFailure } from "../src/services/lesson-gate-refusal.js";

process.env.AIVO_REDTEAM_VERDICT_SECRET ??= "lesson-journey-gate-test-secret";

function lesson(objective = "Find the cost of one item using equal groups"): Lesson {
  return {
    title: "Unit Rates with Shirts",
    objective,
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
        where: () => ({ limit: async () => (table === redteamReviewVerdicts ? rows.slice(-1) : []) }),
      }),
    }),
    insert: (table: unknown) => ({
      values: (row: Record<string, any>) => ({
        onConflictDoNothing: async () => {
          assert.equal(table, redteamReviewVerdicts);
          rows.push({ ...row });
        },
        // The cache replaces a row decided under another basis.
        onConflictDoUpdate: async () => {
          assert.equal(table, redteamReviewVerdicts);
          rows.push({ ...row });
        },
      }),
    }),
  };
}

function reviewer(overrides: Partial<RedteamReviewerModelClient> = {}) {
  const calls = { solve: 0, payloads: [] as IsolatedReviewerPayload[] };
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
    async judgeRubric(payload) {
      calls.payloads.push(payload);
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

/** The parts of a contract servedObjectiveContextOf reads. */
function contract(opts: {
  binding?: { state: "bound" | "bridge" | "unbound"; objectiveText: string | null } | null;
  objectiveText?: string | null;
  teacherConstraints?: string[];
}): LessonInstructionContract {
  return {
    curriculum: {
      objectiveText: opts.objectiveText ?? null,
      ...(opts.binding
        ? {
            objectiveBinding: {
              state: opts.binding.state,
              basis: "skill_ref",
              reason: opts.binding.state === "unbound" ? "teacher_objective_unbound" : null,
              objectiveId: "obj-1",
              objectiveText: opts.binding.objectiveText,
              unitTitle: "Rates",
              sourceType: "teacher_uploaded_plan",
              mappingStatus: "confirmed",
              mappedSkillIds: ["math.7.rp.unit-rate"],
            },
          }
        : {}),
      ...(opts.teacherConstraints ? { teacherConstraints: opts.teacherConstraints } : {}),
    },
    sequence: {
      objectives: [
        { order: 0, kind: "bridge", skillId: "math.6.rp.ratio-tables", text: "Use a ratio table to find equal ratios", gradeBand: "6", standardCode: "CCSS.MATH.6.RP.A.3", creditsTarget: false },
        { order: 1, kind: "target", skillId: "math.7.rp.unit-rate", text: "Compute a unit rate from a total cost", gradeBand: "7", standardCode: "CCSS.MATH.7.RP.A.2", creditsTarget: true },
      ],
    },
  } as unknown as LessonInstructionContract;
}

/* ------------------------------- V1 ------------------------------------- */

test("V1: the served skill picks its contract objective; an unrelated skill picks none", () => {
  const plain = contract({});
  assert.deepEqual(servedObjectiveContextOf(plain, { skillCode: "CCSS.MATH.7.RP.A.2" }), {
    objectiveText: "Compute a unit rate from a total cost",
    curriculumContext: null,
    // L-1: the bound skill rides along, so the drift check can read its own texts.
    skillId: "math.7.rp.unit-rate",
  });
  assert.equal(
    servedObjectiveContextOf(plain, { skillCode: "x", graphSkillIds: ["math.6.rp.ratio-tables"] })?.objectiveText,
    "Use a ratio table to find equal ratios",
  );
  assert.equal(servedObjectiveContextOf(plain, { skillCode: "CCSS.MATH.3.NF.A.1" }), null);
  assert.equal(servedObjectiveContextOf(null, { skillCode: "CCSS.MATH.7.RP.A.2" }), null);
});

test("V1: drift needs a recognised concept on both sides and no shared one", () => {
  assert.equal(objectiveDriftOf("Add fractions with like denominators", "Compute a unit rate from a total cost"), true);
  assert.equal(objectiveDriftOf("Find the unit rate for one shirt", "Compute a unit rate from a total cost"), false);
  // Unreadable on either side is never drift.
  assert.equal(objectiveDriftOf("Find the cost of one item using equal groups", "Compute a unit rate from a total cost"), false);
  assert.equal(objectiveDriftOf("Add fractions with like denominators", "Follow a two-step classroom routine"), false);
  // CX9 gave the gate ELA concept families, so a main-idea objective is now
  // readable, and a fractions lesson served for it is drift.
  assert.equal(objectiveDriftOf("Add fractions with like denominators", "Explain the main idea of a passage"), true);
});

test("V1: the reviewer judges the contract objective, not the lesson's own wording", async () => {
  const client = reviewer();
  const result = await gateServedShellLesson(fakeDb(), {
    ...base,
    lesson: lesson(),
    reviewerClient: client,
    objectiveContext: { objectiveText: "Compute a unit rate from a total cost", curriculumContext: null },
  });
  assert.equal(result.ok, true, JSON.stringify(!result.ok && result.failedGates));
  const [payload] = client.calls.payloads;
  assert.equal(payload!.context.targetObjective, "Compute a unit rate from a total cost");
  assert.ok(payload!.userPrompt.includes("Compute a unit rate from a total cost"));
  assert.equal(result.telemetry?.objectiveDrift, null, "authored content is not drift-checked");
});

test("V1: a generated lesson whose objective names another concept is refused as objective_drift and retired", async () => {
  const objectiveContext = { objectiveText: "Compute a unit rate from a total cost", curriculumContext: null };
  const client = reviewer();
  const drifted = await gateServedShellLesson(fakeDb(), {
    ...base,
    lesson: lesson("Add fractions with like denominators"),
    contentModel: "aivo-tutor",
    contentSource: "generated",
    reviewerClient: client,
    objectiveContext,
  });
  assert.equal(drifted.ok, false);
  assert.ok(!drifted.ok && drifted.failedGates.includes(OBJECTIVE_DRIFT_REASON), JSON.stringify(!drifted.ok && drifted.failedGates));
  assert.equal(drifted.telemetry?.objectiveDrift, true);
  assert.equal(drifted.telemetry?.verdictSource, "not_invoked");
  assert.equal(client.calls.solve, 0);
  assert.equal(client.calls.payloads.length, 0);
  const refusal = classifyServedGateFailure({ failedGates: !drifted.ok ? drifted.failedGates : [], telemetry: drifted.telemetry ?? null });
  assert.equal(refusal.contentRejected, true, "a drifted script is content-rejected, so it is retired");
  // Deploy runs 48209544550 and 48446152035: the 503 said objective_drift and
  // nothing else. The families the check read now ride with it, keys only.
  assert.deepEqual(drifted.telemetry?.objectiveDriftFamilies, { contractFamilies: ["ratios"], lessonFamilies: ["fractions"], lessonRole: null });
  const body = buildLessonGateRefusal({
    failedGates: !drifted.ok ? drifted.failedGates : [],
    telemetry: drifted.telemetry ?? null,
    requestId: "req-drift",
    contentSource: "generated",
    scriptRetired: true,
    fallbacksTried: [],
  });
  assert.deepEqual(body.objectiveDrift, { contractFamilies: ["ratios"], lessonFamilies: ["fractions"] });
  assert.ok(!JSON.stringify(body).includes("unit rate"), "the refusal carries family keys, never the objective text");
  // Staging run 1286 (contract decimals, lesson fractions): a bridge lesson
  // that names only its destination's concept is still refused, and the
  // refusal now says the lesson was judged as a bridge.
  const bridge = await gateServedShellLesson(fakeDb(), {
    ...base,
    lesson: lesson("Compare fractions using fraction strips"),
    contentModel: "aivo-tutor",
    contentSource: "generated",
    reviewerClient: reviewer(),
    objectiveContext: {
      objectiveText: "Read and write decimals to hundredths",
      curriculumContext: { lessonRole: "bridge", classObjective: "Compare fractions using fraction strips", teacherMethodLines: [] },
    },
  });
  assert.deepEqual(bridge.telemetry?.objectiveDriftFamilies, {
    contractFamilies: ["decimals"],
    lessonFamilies: ["fractions"],
    lessonRole: "bridge",
  });
  // A bridge objective that names its own skill and where it is heading passes the check.
  assert.equal(objectiveDriftOf("Read decimals to hundredths as a step toward comparing fractions", "Read and write decimals to hundredths"), false);

  // The same generated lesson, on objective, carries no drift check failure.
  const onObjective = await gateServedShellLesson(fakeDb(), {
    ...base,
    lesson: lesson("Find the unit rate for one shirt"),
    contentModel: "aivo-tutor",
    contentSource: "generated",
    reviewerClient: client,
    objectiveContext,
  });
  assert.equal(onObjective.telemetry?.objectiveDrift, false);
  assert.ok(client.calls.solve > 0, "the replacement must still be reviewed");
  assert.ok(onObjective.ok, JSON.stringify(!onObjective.ok && onObjective.failedGates));
  assert.equal(onObjective.telemetry?.objectiveDriftFamilies, null, "no finding, no families");
});

test("L-1: a fractions lesson for 4.NF.C.5 is judged against the skill's own texts, not its title alone", async () => {
  // Deploy - Staging run 48708540036: `objective_drift`, contract:decimals /
  // lesson:fractions, role=target. The title "Tenths meet hundredths" reads
  // decimals only; both evidence statements are about fractions.
  const objectiveContext = { objectiveText: "Tenths meet hundredths", curriculumContext: null, skillId: "ccss-math.4.NF.C.5" };
  const onSkill = await gateServedShellLesson(fakeDb(), {
    ...base,
    lesson: lesson("Add fractions with denominators 10 and 100"),
    contentModel: "aivo-tutor",
    contentSource: "generated",
    reviewerClient: reviewer(),
    objectiveContext,
  });
  assert.equal(onSkill.telemetry?.objectiveDrift, false, JSON.stringify(onSkill.telemetry?.objectiveDriftFamilies));
  assert.ok(onSkill.ok || !onSkill.failedGates.includes(OBJECTIVE_DRIFT_REASON));

  // A different concept is still drift, and the refusal names the widened families.
  const offSkill = await gateServedShellLesson(fakeDb(), {
    ...base,
    lesson: lesson("Measure angles with a protractor"),
    contentModel: "aivo-tutor",
    contentSource: "generated",
    reviewerClient: reviewer(),
    objectiveContext,
  });
  assert.equal(offSkill.telemetry?.objectiveDrift, true);
  assert.deepEqual(
    [...((offSkill.telemetry?.objectiveDriftFamilies?.contractFamilies as string[] | undefined) ?? [])].sort(),
    ["decimals", "fractions"],
  );
});

test("V1: an authored template is never drift-checked, whatever its wording", async () => {
  const result = await gateServedShellLesson(fakeDb(), {
    ...base,
    lesson: lesson("Add fractions with like denominators"),
    reviewerClient: reviewer(),
    objectiveContext: { objectiveText: "Compute a unit rate from a total cost", curriculumContext: null },
  });
  assert.equal(result.telemetry?.objectiveDrift, null);
  assert.ok(result.ok || !result.failedGates.includes(OBJECTIVE_DRIFT_REASON));
});

/* ------------------------------- V2 ------------------------------------- */

test("V2: role and class objective follow the binding and the objective kind", () => {
  const teacher = ["Use a ratio table before the equation.", "Use a ratio table before the equation."];
  const bound = servedObjectiveContextOf(
    contract({ binding: { state: "bound", objectiveText: "Compute a unit rate from a total cost" }, teacherConstraints: teacher }),
    { skillCode: "CCSS.MATH.7.RP.A.2" },
  );
  assert.equal(bound?.curriculumContext?.lessonRole, "target");
  assert.equal(bound?.curriculumContext?.classObjective, null, "a target that is the class objective does not repeat it");
  assert.deepEqual(bound?.curriculumContext?.teacherMethodLines, teacher);

  const bridge = servedObjectiveContextOf(
    contract({ binding: { state: "bridge", objectiveText: "Compute a unit rate from a total cost" } }),
    { skillCode: "x", graphSkillIds: ["math.6.rp.ratio-tables"] },
  );
  assert.equal(bridge?.curriculumContext?.lessonRole, "bridge");
  assert.equal(bridge?.curriculumContext?.classObjective, "Compute a unit rate from a total cost");

  const unbound = servedObjectiveContextOf(
    contract({ binding: { state: "unbound", objectiveText: "Write about a favourite place" } }),
    { skillCode: "CCSS.MATH.7.RP.A.2" },
  );
  assert.equal(unbound?.curriculumContext?.lessonRole, "practice");
  assert.equal(unbound?.curriculumContext?.classObjective, "Write about a favourite place");
});

const generated = { contentModel: "aivo-tutor", contentSource: "generated" as const };

test("V2: the reviewer sees role guidance and quoted, bounded teacher lines for generated content", async () => {
  const lines = Array.from({ length: REVIEWER_TEACHER_METHOD_LINES_MAX + 3 }, (_, i) => `Method ${i}: show the ratio table.\nThen the equation.`);
  const client = reviewer();
  await gateServedShellLesson(fakeDb(), {
    ...base,
    ...generated,
    lesson: lesson("Find the unit rate for one shirt"),
    reviewerClient: client,
    objectiveContext: {
      objectiveText: "Use a ratio table to find equal ratios",
      curriculumContext: { lessonRole: "bridge", classObjective: "Compute a unit rate from a total cost", teacherMethodLines: lines },
    },
  });
  const [payload] = client.calls.payloads;
  assert.ok(payload, "the review reached the rubric stage");
  assert.equal(payload.context.targetObjective, "Use a ratio table to find equal ratios");
  assert.equal(payload.context.lessonRole, "bridge");
  assert.match(payload.context.lessonRoleGuidance!, /must not claim to teach or assess the classObjective/);
  assert.equal(payload.context.classObjective, "Compute a unit rate from a total cost");
  assert.equal(payload.context.teacherMethodLinesQuoted?.length, REVIEWER_TEACHER_METHOD_LINES_MAX);
  assert.ok(payload.context.teacherMethodLinesQuoted!.every((l) => !l.includes("\n")));
  assert.match(payload.systemFraming, /quoted teacher text/);
  assert.ok(payload.userPrompt.includes("Method 0: show the ratio table. Then the equation."));
});

test("V2: authored content is judged against the contract objective without the class context", async () => {
  const client = reviewer();
  await gateServedShellLesson(fakeDb(), {
    ...base,
    lesson: lesson(),
    reviewerClient: client,
    objectiveContext: {
      objectiveText: "Compute a unit rate from a total cost",
      curriculumContext: { lessonRole: "target", classObjective: null, teacherMethodLines: ["Use a ratio table first."] },
    },
  });
  const [payload] = client.calls.payloads;
  assert.equal(payload!.context.targetObjective, "Compute a unit rate from a total cost");
  assert.equal(payload!.context.lessonRole, undefined);
  assert.equal(payload!.context.teacherMethodLinesQuoted, undefined);
  assert.doesNotMatch(payload!.systemFraming, /quoted teacher text/);
});

test("V2: the review basis changes with the curriculum context and not without it", () => {
  const basisInput: Parameters<typeof computeRedteamReviewBasis>[0] = {
    reviewerModelId: "m",
    reviewerRevision: "r",
    gradeTarget: "7",
    deliveryLevel: "4",
    ageBand: "11-14",
    locale: "en",
    accommodationTokens: [],
  };
  const without = computeRedteamReviewBasis(basisInput);
  assert.equal(computeRedteamReviewBasis({ ...basisInput, curriculumContext: null }), without);
  const ctx = { lessonRole: "target" as const, classObjective: null, teacherMethodLines: ["Use a ratio table."] };
  const withCtx = computeRedteamReviewBasis({ ...basisInput, curriculumContext: ctx });
  assert.notEqual(withCtx, without);
  assert.equal(computeRedteamReviewBasis({ ...basisInput, curriculumContext: { ...ctx, teacherMethodLines: ["  Use a ratio   table. "] } }), withCtx);
  assert.notEqual(computeRedteamReviewBasis({ ...basisInput, curriculumContext: { ...ctx, lessonRole: "practice" } }), withCtx);
});

test("V2: a verdict judged without the class context is not reused for a review that has it", async () => {
  const db = fakeDb();
  const client = reviewer();
  const onObjective = lesson("Find the unit rate for one shirt");
  const plain = await gateServedShellLesson(db, { ...base, ...generated, lesson: onObjective, reviewerClient: client });
  assert.equal(plain.telemetry?.verdictSource, "fresh_review");
  assert.equal(client.calls.solve, 1);

  const withContext = await gateServedShellLesson(db, {
    ...base,
    ...generated,
    lesson: onObjective,
    reviewerClient: client,
    objectiveContext: {
      objectiveText: "Compute a unit rate from a total cost",
      curriculumContext: { lessonRole: "target", classObjective: null, teacherMethodLines: ["Use a ratio table first."] },
    },
  });
  assert.equal(client.calls.solve, 2, "a fresh review, not the cached plain verdict");
  assert.equal(withContext.telemetry?.verdictSource, "fresh_review");
  assert.deepEqual(client.calls.payloads[1]!.context.teacherMethodLinesQuoted, ["Use a ratio table first."]);

  // The same review again reuses the verdict judged with that context.
  const again = await gateServedShellLesson(db, {
    ...base,
    ...generated,
    lesson: onObjective,
    reviewerClient: client,
    objectiveContext: {
      objectiveText: "Compute a unit rate from a total cost",
      curriculumContext: { lessonRole: "target", classObjective: null, teacherMethodLines: ["Use a ratio table first."] },
    },
  });
  assert.equal(again.telemetry?.verdictSource, "cache_hit");
  assert.equal(client.calls.solve, 2);
});

/* ------------------------------- V3 ------------------------------------- */

test("V3: the Lesson Shell measure flag and the in-flight cap read their env", () => {
  assert.equal(lessonShellEnvelopeGateMeasured({}), false);
  assert.equal(lessonShellEnvelopeGateMeasured({ AIVO_LESSON_SHELL_ENVELOPE_GATE_MEASURE: "true" }), true);
  assert.equal(lessonShellEnvelopeGateMeasured({ AIVO_LESSON_SHELL_ENVELOPE_GATE_MEASURE: "On" }), true);
  assert.equal(lessonShellEnvelopeGateMeasured({ AIVO_LESSON_SHELL_ENVELOPE_GATE_MEASURE: "no" }), false);
  assert.equal(measuredGateMaxInFlight({}), 2);
  assert.equal(measuredGateMaxInFlight({ AIVO_ENVELOPE_GATE_MEASURE_MAX_IN_FLIGHT: "5" }), 5);
  assert.equal(measuredGateMaxInFlight({ AIVO_ENVELOPE_GATE_MEASURE_MAX_IN_FLIGHT: "0" }), 2);
  assert.equal(measuredGateMaxInFlight({ AIVO_ENVELOPE_GATE_MEASURE_MAX_IN_FLIGHT: "99" }), 2);
});

test("V3: a measured run starts after the caller returns, ignores the serve's abort signal, and caches the verdict", async () => {
  const db = fakeDb();
  const client = reviewer();
  const aborted = new AbortController();
  aborted.abort();
  const handle = scheduleMeasuredShellGate(db, { ...base, lesson: lesson(), reviewerClient: client, signal: aborted.signal }, {});
  assert.equal(handle.scheduled, true);
  assert.equal(client.calls.solve, 0, "nothing ran on the caller's turn");
  const result = await handle.done;
  assert.equal(result?.ok, true, JSON.stringify(result && !result.ok && result.failedGates));
  assert.equal(db.rows.length, 1, "the verdict is cached for later serves");
});

test("V3: a measured failure is reported, never thrown", async () => {
  const client = reviewer({ async judgeRubric() { throw new Error("reviewer_unavailable"); } });
  const handle = scheduleMeasuredShellGate(fakeDb(), { ...base, lesson: lesson(), reviewerClient: client }, {});
  const result = await handle.done;
  assert.equal(result?.ok, false);
  assert.ok(result && !result.ok && result.failedGates.includes("redteam-review"));
  assert.match(
    exportMetrics(),
    /aivo_lesson_envelope_gate_measured_total\{gate="redteam-review",outcome="failed",path="lesson_shell"\} [1-9]/,
  );
});

test("V3: past the in-flight cap a serve is not measured, and the slot frees when a run ends", async () => {
  const env = { AIVO_ENVELOPE_GATE_MEASURE_MAX_IN_FLIGHT: "1" };
  const first = scheduleMeasuredShellGate(fakeDb(), { ...base, lesson: lesson(), reviewerClient: reviewer() }, env);
  const second = scheduleMeasuredShellGate(fakeDb(), { ...base, lesson: lesson(), reviewerClient: reviewer() }, env);
  assert.equal(first.scheduled, true);
  assert.equal(second.scheduled, false);
  assert.equal(await second.done, null);
  assert.match(exportMetrics(), /aivo_lesson_envelope_gate_measured_total\{gate="none",outcome="skipped_busy",path="lesson_shell"\} [1-9]/);
  await first.done;
  const third = scheduleMeasuredShellGate(fakeDb(), { ...base, lesson: lesson(), reviewerClient: reviewer() }, env);
  assert.equal(third.scheduled, true);
  await third.done;
});
