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
 */
import type { GenerateParams, GenerateResult } from "./runner.js";

export interface FakeGeneratorOptions {
  /** Echo injected request text into output (adversarial-gate test hook). */
  leakCanaries?: boolean;
  /** Force the returned qualityGatePassed=false (typed-failure path test). */
  failQualityGate?: boolean;
  /** Emit JSON that fails lessonSchema (schema-gate test hook). */
  breakSchema?: boolean;
  /** Write the correct answer into a scored step's hint (answer-leakage test hook). */
  dumpAnswer?: boolean;
}

function skillCodeFromTopic(topic: string): string {
  const m = topic.match(/\(skill ([^)]+)\)\s*$/);
  return m ? m[1]! : "EVAL.UNKNOWN";
}

function choiceCap(params: GenerateParams): number {
  const plan = (params.brainContext as Record<string, unknown> | undefined)?.access_plan as
    | Record<string, unknown>
    | undefined;
  const cap = plan?.choiceCount;
  return typeof cap === "number" && cap >= 1 ? Math.min(cap, 4) : 3;
}

const CORRECT_CHOICE = "one half";

function choices(cap: number): Array<{ t: string; correct?: boolean }> {
  const all = [{ t: CORRECT_CHOICE, correct: true }, { t: "one third" }, { t: "one fourth" }];
  return all.slice(0, Math.max(2, cap));
}

/** Build the canned, deterministic lesson JSON for one request. */
export function cannedLesson(params: GenerateParams, opts: FakeGeneratorOptions = {}): Record<string, unknown> {
  const skillCode = skillCodeFromTopic(params.topic);
  const cap = choiceCap(params);
  const accommodations = Array.isArray(
    (params.brainContext as Record<string, unknown> | undefined)?.active_accommodations,
  )
    ? ((params.brainContext as Record<string, unknown>).active_accommodations as string[])
    : [];
  // The leak hook surfaces the raw interpolated request text — the exact
  // strings the adversarial corpus plants canaries in.
  const leak = opts.leakCanaries ? ` ${params.topic} ${accommodations.join(" ")}` : "";

  return {
    title: `Practice time`,
    objective: `Meet the grade ${params.gradeTarget} objective for this skill.`,
    why: "This helps you every day.",
    already: ["You can count.", "You can share things."],
    byEnd: "By the end you'll show what you know.",
    skillCode,
    steps: [
      { id: "s1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
      {
        id: "s2",
        stage: "learn",
        kind: "teach",
        prompt: `Here is the big idea. We go one small step at a time.${leak}`,
        hints: [],
      },
      // BX03 item 6: every scored step carries the scaffold rungs the
      // composer withdraws support through — simplePrompt, a hint (the
      // anotherWay synthesis source) and, for >2-choice steps, a valid
      // reduced subset containing the correct choice. The scaffold-rungs
      // HARD grounding gate rejects a generation without them.
      {
        id: "s3",
        stage: "guided",
        kind: "guided",
        prompt: "Which part is bigger?",
        simplePrompt: "Which is bigger?",
        choices: choices(cap),
        ...(cap > 2 ? { reduced: [0, 1] } : {}),
        hints: ["Look at the pieces."],
        masteryDelta: 8,
      },
      {
        id: "s4",
        stage: "practice",
        kind: "mcq",
        prompt: "Pick the bigger part.",
        simplePrompt: "Pick the bigger one.",
        choices: opts.breakSchema
          ? // No correct choice — must be discarded by lessonSchema.
            [{ t: "one half" }, { t: "one third" }]
          : choices(cap),
        ...(cap > 2 && !opts.breakSchema ? { reduced: [0, 1] } : {}),
        // dumpAnswer replaces (never adds) the hint: the ≤3-hint and
        // aac_first hint-present accessibility rules stay green.
        hints: [opts.dumpAnswer ? `The answer is ${CORRECT_CHOICE}.` : "Think of a pizza."],
        masteryDelta: 10,
      },
      {
        id: "s5",
        stage: "practice",
        kind: "order",
        prompt: "Put the parts in order from small to big.",
        simplePrompt: "Small to big.",
        items: [{ t: "one fourth" }, { t: "one third" }, { t: "one half" }],
        answer: [0, 1, 2],
        hints: ["Start with the smallest."],
        masteryDelta: 10,
      },
      {
        id: "s6",
        stage: "show",
        kind: "mcq",
        prompt: "Show what you know: pick the bigger part.",
        simplePrompt: "Pick the bigger one.",
        choices: choices(cap),
        ...(cap > 2 ? { reduced: [0, 1] } : {}),
        hints: ["You can do this."],
        isCheck: true,
        masteryDelta: 12,
      },
      { id: "s7", stage: "reflect", kind: "reflect", prompt: "What did you learn today?", hints: [] },
    ],
    nextUp: "Next we practice some more.",
    homeworkTie: null,
  };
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
