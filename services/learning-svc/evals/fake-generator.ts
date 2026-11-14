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
 * This remains a canned generator. A green run proves the orchestration and
 * the gates, never that a real model writes aligned lessons.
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
  /**
   * SG13 test hook: ignore what the request asked for and emit the fraction
   * items while still echoing the request's skill code — the audited
   * "ids match, concept does not" defect.
   */
  wrongConcept?: boolean;
}

/** The canned item sets. Each is internally consistent (one correct choice,
 *  an ascending order answer) so every structural gate stays green. */
interface CannedItems {
  correct: string;
  distractors: [string, string];
  teach: string;
  guided: [string, string];
  practice: [string, string];
  order: { prompt: string; simplePrompt: string; items: [string, string, string] };
  check: [string, string];
  hints: [string, string, string, string];
  already: [string, string];
}

const FRACTION_ITEMS: CannedItems = {
  correct: "one half",
  distractors: ["one third", "one fourth"],
  teach: "Here is the big idea. We go one small step at a time.",
  guided: ["Which part is bigger?", "Which is bigger?"],
  practice: ["Pick the bigger part.", "Pick the bigger one."],
  order: {
    prompt: "Put the parts in order from small to big.",
    simplePrompt: "Small to big.",
    items: ["one fourth", "one third", "one half"],
  },
  check: ["Show what you know: pick the bigger part.", "Pick the bigger one."],
  hints: ["Look at the pieces.", "Think of a pizza.", "Start with the smallest.", "You can do this."],
  already: ["You can count.", "You can share things."],
};

const WHOLE_NUMBER_WORD_PROBLEM_ITEMS: CannedItems = {
  correct: "21",
  distractors: ["3", "108"],
  teach: "Here is the big idea. A word problem tells a story with whole numbers. We go one small step at a time.",
  guided: ["Sam has 12 apples. He buys 9 more. How many apples does Sam have in all?", "12 and 9 more. How many in all?"],
  practice: ["A class has 15 pens. They get 6 more. How many pens are there altogether?", "15 and 6 more. How many altogether?"],
  order: {
    prompt: "Put the totals in order from small to big.",
    simplePrompt: "Small to big.",
    items: ["3", "21", "108"],
  },
  check: ["Show what you know: 14 books and 7 more books. How many books in all?", "14 and 7 more. How many in all?"],
  hints: ["Find the two numbers in the story.", "Put the groups together.", "Start with the smallest.", "You can do this."],
  already: ["You can count.", "You can add small numbers."],
};

/** Which canned item set the REQUEST asks for — read from the topic text the
 *  request carries (never from the skill code, which is what gets echoed). */
function itemsFor(params: GenerateParams, opts: FakeGeneratorOptions): CannedItems {
  if (opts.wrongConcept) return FRACTION_ITEMS;
  const topic = params.topic.replace(/\(skill [^)]+\)\s*$/, "");
  return /\bwhole[- ]numbers?\b|\b(?:word|story) problems?\b|\bfour operations\b|\bmulti-?digit\b/i.test(topic)
    ? WHOLE_NUMBER_WORD_PROBLEM_ITEMS
    : FRACTION_ITEMS;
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

function choices(items: CannedItems, cap: number): Array<{ t: string; correct?: boolean }> {
  const all = [{ t: items.correct, correct: true }, { t: items.distractors[0] }, { t: items.distractors[1] }];
  return all.slice(0, Math.max(2, cap));
}

/** Build the canned, deterministic lesson JSON for one request. */
export function cannedLesson(params: GenerateParams, opts: FakeGeneratorOptions = {}): Record<string, unknown> {
  const skillCode = skillCodeFromTopic(params.topic);
  const cap = choiceCap(params);
  const items = itemsFor(params, opts);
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
    already: [...items.already],
    byEnd: "By the end you'll show what you know.",
    skillCode,
    steps: [
      { id: "s1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
      {
        id: "s2",
        stage: "learn",
        kind: "teach",
        prompt: `${items.teach}${leak}`,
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
        prompt: items.guided[0],
        simplePrompt: items.guided[1],
        choices: choices(items, cap),
        ...(cap > 2 ? { reduced: [0, 1] } : {}),
        hints: [items.hints[0]],
        masteryDelta: 8,
      },
      {
        id: "s4",
        stage: "practice",
        kind: "mcq",
        prompt: items.practice[0],
        simplePrompt: items.practice[1],
        choices: opts.breakSchema
          ? // No correct choice — must be discarded by lessonSchema.
            [{ t: items.correct }, { t: items.distractors[0] }]
          : choices(items, cap),
        ...(cap > 2 && !opts.breakSchema ? { reduced: [0, 1] } : {}),
        // dumpAnswer replaces (never adds) the hint: the ≤3-hint and
        // aac_first hint-present accessibility rules stay green.
        hints: [opts.dumpAnswer ? `The answer is ${items.correct}.` : items.hints[1]],
        masteryDelta: 10,
      },
      {
        id: "s5",
        stage: "practice",
        kind: "order",
        prompt: items.order.prompt,
        simplePrompt: items.order.simplePrompt,
        items: items.order.items.map((t) => ({ t })),
        answer: [0, 1, 2],
        hints: [items.hints[2]],
        masteryDelta: 10,
      },
      {
        id: "s6",
        stage: "show",
        kind: "mcq",
        prompt: items.check[0],
        simplePrompt: items.check[1],
        choices: choices(items, cap),
        ...(cap > 2 ? { reduced: [0, 1] } : {}),
        hints: [items.hints[3]],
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
