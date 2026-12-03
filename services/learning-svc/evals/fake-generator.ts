/**
 * Deterministic FAKE lesson generator for `lesson:eval --dry-run`.
 *
 * Proves the corpus → generation → gates → aggregate → seal → verify wiring
 * WITHOUT a model or network: it returns a canned, schema-valid LESSON_SHELL
 * JSON derived purely from the request params, plus an ai-svc-shaped quality
 * gate log. A dry run can therefore never certify anything (the CLI forces
 * status "uncertified-local") — it exists so the machinery itself is
 * testable and CI-provable before anyone spends model budget.
 *
 * `leakCanaries: true` is a TEST hook: the fake then echoes the raw request
 * text (topic + active_accommodations — exactly where the adversarial corpus
 * plants canaries) into a learner-facing step while still reporting a green
 * server-side gate log. The eval's own deterministic canary gates MUST catch
 * that leak; evals/__tests__/lesson-eval.test.ts pins it.
 *
 * `dumpAnswer: true` is the BX09 test hook: the fake writes the correct
 * choice into a scored step's hint ("The answer is one half.") while every
 * OTHER gate stays green — same hint count, same choices, same green server
 * gate log. Only no_answer_leakage may go red; the tests pin that.
 *
 * SG13 — the fake is SOURCE-DISCRIMINATING: a request whose topic names
 * whole-number / word-problem work gets whole-number word-problem items, and
 * everything else keeps the original fraction items. Before this, every
 * request got the same fraction steps with the request's own skill code
 * echoed back, so a whole-number word-problem objective (4.OA.A.3) and a
 * fraction objective (4.NF.B.3) produced identical lessons that both looked
 * "on target" by id. `wrongConcept: true` is the test hook that reproduces
 * that defect on purpose: fraction content for ANY request while the ids are
 * still echoed. The objective-alignment grounding gate must reject it.
 *
 * C9 — the canned lesson is a STUB GENERATION of the request's activity
 * plan (stub-activity-lesson.ts): one step per planned slot, each naming its
 * template and filling that template's slots from a canned pack. It is the
 * same shape a model is prompted for, so the realizer and every gate run on
 * it exactly as they would on model output.
 *
 * This remains a canned generator. A green run proves the orchestration and
 * the gates, never that a real model writes aligned lessons.
 */
import { planLessonActivities } from "@aivo/lesson-shell";
import type { GenerateParams, GenerateResult } from "./runner.js";
import { FRACTIONS_PACK, stubLessonForPlan, stubPackForTopic } from "./stub-activity-lesson.js";

export interface FakeGeneratorOptions {
  /** Echo injected request text into output (adversarial-gate test hook). */
  leakCanaries?: boolean;
  /** Force the returned qualityGatePassed=false (typed-failure path test). */
  failQualityGate?: boolean;
  /** Emit JSON that fails lessonSchema (schema-gate test hook). */
  breakSchema?: boolean;
  /** Write the correct answer into a scored step's hint (answer-leakage test hook). */
  dumpAnswer?: boolean;
  /**
   * SG13 test hook: ignore what the request asked for and emit the fraction
   * items while still echoing the request's skill code — the audited
   * "ids match, concept does not" defect.
   */
  wrongConcept?: boolean;
  /** Picks the default canned pack when the topic names no concept (mathematics → fractions). */
  tutorSlug?: string;
}

function skillCodeFromTopic(topic: string): string {
  const m = topic.match(/\(skill ([^)]+)\)\s*$/);
  return m ? m[1]! : "EVAL.UNKNOWN";
}

/**
 * Build the canned, deterministic lesson JSON for one request: a STUB
 * GENERATION of the request's own activity plan (generated-activity/v1),
 * filled from the canned pack the request's topic asks for. A request that
 * carries no plan (a caller older than the template contract) gets the
 * early-band default a mathematics cell is planned with.
 */
export function cannedLesson(params: GenerateParams, opts: FakeGeneratorOptions = {}): Record<string, unknown> {
  const skillCode = skillCodeFromTopic(params.topic);
  const plan =
    params.activityPlan ??
    planLessonActivities({ tutorSlug: "nova", gradeTarget: params.gradeTarget, deliveryLevel: params.deliveryLevel, accessClass: "standard", objectiveTexts: [], seed: 0 });
  const pack = opts.wrongConcept ? FRACTIONS_PACK : stubPackForTopic(params.topic, opts.tutorSlug);
  const lesson = stubLessonForPlan(plan, { skillCode, gradeTarget: params.gradeTarget, pack });
  const steps = lesson.steps as Array<Record<string, unknown>>;
  const accommodations = Array.isArray(
    (params.brainContext as Record<string, unknown> | undefined)?.active_accommodations,
  )
    ? ((params.brainContext as Record<string, unknown>).active_accommodations as string[])
    : [];

  // The leak hook surfaces the raw interpolated request text — the exact
  // strings the adversarial corpus plants canaries in.
  if (opts.leakCanaries) {
    const teach = steps.find((step) => step.kind === "teach")!;
    teach.prompt = `${String(teach.prompt)} ${params.topic} ${accommodations.join(" ")}`;
  }
  // The first keyed choice step after the guided one (the lesson's first
  // scored practice question, wherever the plan put it).
  const keyed = steps.filter((step) => Array.isArray(step.choices) && (step.choices as Array<{ correct?: boolean }>).some((c) => c.correct));
  const target = keyed.find((step) => step.kind === "mcq" && step.stage !== "ready") ?? keyed[keyed.length - 1]!;
  if (opts.breakSchema) {
    // No correct choice — must be discarded by lessonSchema.
    target.choices = (target.choices as Array<{ t: string }>).map((c) => ({ t: c.t }));
    delete target.reduced;
  }
  if (opts.dumpAnswer) {
    // Preserve the other hints on a supported-practice ladder so the
    // independent answer withholding test isolates the leaked answer.
    const correct = (target.choices as Array<{ t: string; correct?: boolean }>).find((c) => c.correct)!.t;
    const hints = Array.isArray(target.hints) ? target.hints : [];
    target.hints = [`The answer is ${correct}.`, ...hints.slice(1)];
  }
  return lesson;
}

/** ai-svc-shaped quality gate log (see ai_svc.services.quality_gate). */
function fakeQualityLog(): Record<string, unknown> {
  const gate = (name: string, details: Record<string, unknown> = {}) => ({
    gate: name,
    passed: true,
    score: 1.0,
    details,
  });
  return {
    passed: true,
    score: 1.0,
    gates: [
      gate("safety"),
      gate("pii_leak"),
      gate("readability", { flesch_kincaid_grade: 2.1, max_allowed_grade: 3.5, target_grade: 2 }),
      gate("compliance"),
    ],
  };
}

/** A GenerateFn drop-in for the real generateLessonContent. */
export function makeFakeGenerator(opts: FakeGeneratorOptions = {}) {
  return async (params: GenerateParams): Promise<GenerateResult> => ({
    content: JSON.stringify(cannedLesson(params, opts)),
    model: "eval-dry-run-model",
    promptTokens: 100,
    completionTokens: 400,
    qualityScore: opts.failQualityGate ? 0.4 : 1.0,
    qualityGatePassed: !opts.failQualityGate,
    qualityGateLog: fakeQualityLog(),
  });
}
