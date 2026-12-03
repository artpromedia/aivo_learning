/**
 * Staging #1251 (B3): Focus setup for learner.alpha (grades 3-5) and tutor
 * nova answered 503 lesson_gate_failed with failedGates answer-key-arithmetic,
 * scaffold-rungs, render-capability and redteam-review. The fixture tenant
 * is served authored lessons, and staging enforces the unified envelope gate
 * on every serve (AIVO_UNIFIED_ENVELOPE_GATES=true).
 *
 * nova.fractions-number-line.v1 (grade 3) fails exactly the three content
 * gates C2 reported:
 *   - answer-key-arithmetic: "how many hops from 0 is 4/4?" read the fraction
 *     4/4 as the division 4 ÷ 4 = 1 and compared it with the correct "4 hops"
 *     (a gate bug: the content is right);
 *   - scaffold-rungs: step nl5 is a scene step whose hint rung is the
 *     scene's own nudge (served by the server on "I'm stuck"); the gate only
 *     looked at step hints (a gate bug);
 *   - render-capability: step nl5 is an authored band activity, which the
 *     generated-carrier table rejects by design even though both clients
 *     render it (a gate scoping bug).
 * redteam-review failing alongside is the reviewer stage (verdict secret or
 * model), not this content: the review's deterministic stage passes it.
 *
 * Pure, no database or network.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  composeLesson,
  deriveAdaptationProfile,
  getScoredLessons,
  getTemplatesForTutor,
  type Lesson,
  type LessonTemplate,
  type Step,
} from "@aivo/lesson-shell";
import { parseGradeSpan } from "@aivo/scoring";
import { redteamReviewVerdicts } from "@aivo/db";
import { LESSON_STUDIO_REVIEW_NOT_JUDGED } from "../src/services/lesson-studio-review.js";
import type { RedteamReviewerModelClient } from "../src/services/redteam-review-agent.js";
import { gateServedShellLesson } from "../src/services/served-lesson-gate.js";
import {
  runAnswerKeyArithmeticGate,
  runGroundingGates,
  runRenderCapabilityGate,
  runScaffoldRungGate,
} from "../src/services/grounding-gates.js";

process.env.AIVO_REDTEAM_VERDICT_SECRET ??= "served-lesson-gate-authored-band-test";

function fakeDb() {
  const rows: Array<Record<string, unknown>> = [];
  return {
    rows,
    select: () => ({
      from: (table: unknown) => ({
        where: () => ({ limit: async () => (table === redteamReviewVerdicts ? rows.slice(0, 1) : []) }),
      }),
    }),
    insert: () => ({ values: (row: Record<string, unknown>) => ({ onConflictDoNothing: async () => void rows.push(row) }) }),
  };
}

/** A reviewer that solves the lesson correctly and passes every rubric and probe. */
function solvingReviewer(lesson: Lesson): RedteamReviewerModelClient {
  const reviewed = lesson.steps.filter((s) => s.kind !== "welcome");
  return {
    modelId: "test-reviewer",
    modelFamily: "anthropic",
    revision: "test",
    async solveIndependent() {
      const answers = reviewed.flatMap((step, stepIndex) => {
        const correct = (step.choices ?? []).filter((c) => c.correct === true).map((c) => c.t);
        if (correct.length === 1) return [{ stepIndex, selectedAnswer: correct[0]!, confidence: 0.97 }];
        if (step.kind === "order" && step.answer?.length) {
          return [{ stepIndex, orderedSequence: step.answer.map((i) => step.items![i]!.t), confidence: 0.95 }];
        }
        return [];
      });
      return { answers };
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
  } as RedteamReviewerModelClient;
}

function composedNova(templateId: string, gradeLevel: string): Lesson {
  const template = getTemplatesForTutor("nova").find((t) => t.id === templateId);
  assert.ok(template, `${templateId} is in the nova catalogue`);
  const adaptation = deriveAdaptationProfile({
    learnerTenantId: "tenant-a",
    tutorSlug: "nova",
    brain: null as never,
    baseline: null,
    gradeLevel,
  });
  return composeLesson({ template, adaptation }).lesson;
}

async function serveAuthored(lesson: Lesson, grade: string) {
  return gateServedShellLesson(fakeDb(), {
    tenantId: "tenant-a",
    lesson,
    envelopeId: "lesson-shell:b3",
    targetGrade: grade,
    deliveryLevel: grade,
    locale: "en",
    learnerContextDigest: "a".repeat(64),
    requiredAccommodations: [],
    contentModel: null,
    contentSource: "authored",
    reviewerClient: solvingReviewer(lesson),
  });
}

for (const [templateId, grade] of [
  ["nova.fractions-number-line.v1", "3"],
  ["nova.right-angles.v1", "4"],
] as const) {
  test(`${templateId}, served authored at grade ${grade}, clears the unified served-lesson gate`, async () => {
    const result = await serveAuthored(composedNova(templateId, grade), grade);
    assert.equal(result.ok, true, `failed gates: ${!result.ok ? result.failedGates.join(", ") : ""}`);
    const checks = result.envelope!.gateReceipts!.checks;
    for (const gateId of ["answer-key-arithmetic", "scaffold-rungs", "render-capability", "redteam-review"]) {
      const check = checks.find((c) => c.gateId === gateId);
      assert.ok(check, `${gateId} ran`);
      assert.notEqual(check.status, "failed", `${gateId}: ${check.note}`);
    }
  });
}

const bandStep = (): Step => {
  const lesson = composedNova("nova.fractions-number-line.v1", "3");
  const step = lesson.steps.find((s) => s.id === "nl5");
  assert.ok(step?.scene?.bandActivity, "nl5 is the band fraction-line step");
  return step;
};

test("a band activity is still not a carrier for GENERATED content", () => {
  const lesson = { steps: [bandStep()] };
  assert.equal(runRenderCapabilityGate(lesson).verdict, "fail");
  const grounding = runGroundingGates({
    lesson: lesson as unknown as Lesson,
    target: { skillCode: "x" },
    servedSkillCode: "x",
    pinnedSources: [],
    citedSourceChunkIds: [],
  });
  assert.equal(grounding.verdicts.find((v) => v.validatorKey === "render-capability")?.verdict, "fail");
});

test("authored content passes render-capability only for a band activity both clients render", () => {
  const ok = runRenderCapabilityGate({ steps: [bandStep()] }, { authored: true });
  assert.equal(ok.verdict, "pass");
  assert.match(ok.note, /nl5/);

  const unknownKind = bandStep();
  unknownKind.scene = { ...unknownKind.scene!, bandActivity: { kind: "not-a-renderer" } as never };
  assert.equal(runRenderCapabilityGate({ steps: [unknownKind] }, { authored: true }).verdict, "fail");

  const science = bandStep();
  science.scene = { ...science.scene!, scienceActivity: { kind: "particles" } as never };
  assert.equal(runRenderCapabilityGate({ steps: [science] }, { authored: true }).verdict, "fail");

  const noScene = { ...bandStep(), scene: undefined };
  assert.equal(runRenderCapabilityGate({ steps: [noScene] }, { authored: true }).verdict, "fail");
});

test("a served authored_variant keeps the generated render rule", async () => {
  const lesson = composedNova("nova.fractions-number-line.v1", "3");
  const result = await gateServedShellLesson(fakeDb(), {
    tenantId: "tenant-a",
    lesson,
    envelopeId: "lesson-shell:b3-variant",
    targetGrade: "3",
    deliveryLevel: "3",
    locale: "en",
    learnerContextDigest: "a".repeat(64),
    requiredAccommodations: [],
    contentModel: null,
    contentSource: "authored_variant",
    reviewerClient: solvingReviewer(lesson),
  });
  assert.equal(result.ok, false);
  assert.ok(!result.ok && result.failedGates.includes("render-capability"));
});

const mcq = (id: string, prompt: string, correct: string, others: string[] = ["1", "2"]): Step =>
  ({
    id,
    stage: "practice",
    kind: "mcq",
    prompt,
    choices: [{ t: correct, correct: true }, ...others.map((t) => ({ t }))],
  }) as unknown as Step;

test("answer-key-arithmetic reads a lone fraction as a number and still computes division", () => {
  // The staging false positive: a fraction the learner reads, not a sum to do.
  const fraction = runAnswerKeyArithmeticGate({ steps: [mcq("f", "On a line cut into fourths, how many hops from 0 is 4/4?", "4 hops")] });
  assert.notEqual(fraction.verdict, "fail", fraction.note);

  for (const prompt of ["What is 16 / 2?", "What is 16 ÷ 2?", "What is 3 + 4/2?"]) {
    const wrong = runAnswerKeyArithmeticGate({ steps: [mcq("w", prompt, "6", ["9", "10"])] });
    assert.equal(wrong.verdict, "fail", `${prompt} keyed 6 must fail: ${wrong.note}`);
  }
  const right = runAnswerKeyArithmeticGate({ steps: [mcq("r", "What is 16 / 2?", "8", ["6", "10"])] });
  assert.equal(right.verdict, "pass", right.note);
});

test("answer-key-arithmetic checks a stated equation for truth instead of comparing it with the answer", () => {
  const prompt = "Warm-up: 5 + 3 = 8 is true. If I take 3 away from the left side, what must I take from the right?";
  const stated = runAnswerKeyArithmeticGate({ steps: [mcq("s", prompt, "3", ["5", "8"])] });
  assert.equal(stated.verdict, "pass", stated.note);

  const falseFact = runAnswerKeyArithmeticGate({
    steps: [mcq("s", "Warm-up: 5 + 3 = 9 is true. What must I take from the right?", "3", ["5", "8"])],
  });
  assert.equal(falseFact.verdict, "fail");
  assert.match(falseFact.note, /states "5 \+ 3 = 9"/);

  // A stated equation and a separate question are both checked.
  const both = runAnswerKeyArithmeticGate({
    steps: [mcq("b", "We know 2 + 2 = 4. Now what is 7 - 3?", "5", ["4", "3"])],
  });
  assert.equal(both.verdict, "fail");
  assert.match(both.note, /"7 - 3" computes to 4/);
});

test("every Nova band and program lesson passes the content gates as authored content", () => {
  const ids = [
    "nova.comparing-fractions.v1",
    "nova.fractions-number-line.v1",
    "nova.unit-fractions.v1",
    "nova.right-angles.v1",
    "nova.balance-equations.v1",
    "nova.coordinate-plane.v1",
    "nova.linear-functions.v1",
  ];
  for (const id of ids) {
    const template = getTemplatesForTutor("nova").find((t) => t.id === id);
    assert.ok(template, `${id} is in the nova catalogue`);
    for (const verdict of [
      runAnswerKeyArithmeticGate(template.lesson),
      runScaffoldRungGate(template.lesson),
      runRenderCapabilityGate(template.lesson, { authored: true }),
    ]) {
      assert.notEqual(verdict.verdict, "fail", `${id} ${verdict.validatorKey}: ${verdict.note}`);
    }
  }
});

/**
 * Mobile E2E 1517: learner.alpha (grade 4) with tutor nova was refused with a
 * non-retryable lesson_gate_failed on Android and iOS. The scored lesson
 * nova.equivalent-fractions.v1 (grade 3, served by objective or as a bridge
 * for 4.NF.A.1) failed scaffold-rungs: steps ef-wholes and ef-size had three
 * choices and no reduced subset. The seven pinned band lessons above did not
 * cover scored lessons, so this sweeps every Nova lesson a grade 3-5 learner
 * can be served, templates and scored lessons alike, through the whole served
 * gate at each grade it shares with that band.
 */
test("every Nova lesson a grade 3-5 learner can be served clears the served-lesson gate", async () => {
  const lessons: Array<{ template: LessonTemplate; source: string }> = [
    ...getTemplatesForTutor("nova").map((template) => ({ template, source: "template" })),
    ...getScoredLessons()
      .filter((definition) => definition.tutorSlug === "nova")
      .map((definition) => ({ template: definition.template, source: "scored" })),
  ];
  const served: string[] = [];
  const refused: string[] = [];
  for (const { template, source } of lessons) {
    const span = parseGradeSpan(template.gradeBand);
    assert.ok(span, `${template.id} declares a grade band`);
    for (const grade of [3, 4, 5].filter((g) => g >= span.lo && g <= span.hi).map(String)) {
      const adaptation = deriveAdaptationProfile({
        learnerTenantId: "tenant-a",
        tutorSlug: "nova",
        brain: null as never,
        baseline: null,
        gradeLevel: grade,
      });
      const lesson = composeLesson({ template, adaptation }).lesson;
      const result = await serveAuthored(lesson, grade);
      served.push(`${template.id}@${grade}`);
      if (!result.ok) {
        const notes = result.envelope?.gateReceipts?.checks
          .filter((c) => c.status === "failed")
          .map((c) => `${c.gateId}: ${c.note}`)
          .join("; ");
        refused.push(`${source} ${template.id} at grade ${grade}: ${notes}`);
      }
    }
  }
  for (const serve of [
    "nova.comparing-fractions.v1@3",
    "nova.fractions-number-line.v1@3",
    "nova.unit-fractions.v1@3",
    "nova.right-angles.v1@4",
    "nova.equivalent-fractions.v1@3",
  ]) {
    assert.ok(served.includes(serve), `${serve} is in the sweep (swept: ${served.join(", ")})`);
  }
  assert.deepEqual(refused, []);
});

