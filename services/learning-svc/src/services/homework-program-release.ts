/**
 * C3 — homework-release/1 on the TYPED homework stage.
 *
 * A typed homework task is compiled into a lesson template
 * (@aivo/lesson-shell homework-program). Its "model" step is a worked
 * example the compiler builds from the task's domain, with numbers it keeps
 * away from the task's own — but it never looks at the OUTCOME ("What is
 * 2 × 6?" can be taught with "4 equal groups of 3 … = 12"), and a static
 * domain example can be about the very situation the task asks about. This
 * is the same release decision the uploaded-homework path makes
 * (@aivo/answer-withholding/release), applied to the compiled template
 * before it is served:
 *
 *   - `hw-model` is judged as an EXAMPLE of the task (relevant by
 *     construction — it was compiled from the task — and required to be
 *     distinct from it in facts, context and outcome). When it is not
 *     released, the step keeps its id, stage and kind and shows a reviewed
 *     neutral question in place of the example: the learner can go on to
 *     their own question;
 *   - the other helper-authored steps (warm-up, guided strategy check,
 *     show-your-work check, wrap-up) are judged as helper text. Their copy
 *     is static per domain and holds nothing of the task, so a withhold is
 *     rare (the task's key happens to be one of their words); when it
 *     happens their optional hint fields are removed and the step is
 *     reported as not cleared (see `unclearedStepIds`) — the caller logs it;
 *   - `hw-ready` and `hw-attempt` carry the learner's own confirmed question
 *     and its choices, shown as they are. That text is never judged.
 *
 * C19 (homework-program/v2). The compiler now keeps the example's numbers
 * and results away from every value the task's own numbers make, so the
 * case above is no longer compiled; the decision here stays as the check
 * behind it. Every step the v2 compiler emits is judged:
 *   - the attempt step's HELPER-authored copy (its title, hints, another
 *     way, feedback and action labels: everything except the quoted task,
 *     its choices and its notes) is judged as helper text. When it does not
 *     clear, the hint fields are removed;
 *   - the step check and the wrap-up hold only static copy. One that does
 *     not clear even without its hint fields is served in a neutral form:
 *     the reviewed neutral question in place of its prose, with its action
 *     choices kept so the learner can still answer. It is reported only
 *     when the choices themselves do not clear.
 * A program compiled under v1 is judged exactly as before.
 *
 * The key is the task's verified choice when the server proved one, else
 * whatever answer-withholding/1 can derive from the task text. It is read
 * here and nowhere else; only reason codes leave.
 */
import { LADDER_LINES } from "@aivo/answer-withholding";
import {
  RELEASE_VERSION,
  decideRelease,
  type ReleaseCode,
  type ReleaseDecision,
  type ReleaseItem,
  type ReleasePart,
} from "@aivo/answer-withholding/release";
import type { LessonTemplate, Step } from "@aivo/lesson-shell";

export { RELEASE_VERSION };

/** The typed stage's worked-example step and the steps that are the learner's own question. */
export const HOMEWORK_PROGRAM_MODEL_STEP_ID = "hw-model";
const LEARNER_OWNED_STEP_IDS: ReadonlySet<string> = new Set(["hw-ready", "hw-attempt"]);

export interface HomeworkProgramTask {
  taskText: string;
  choices?: readonly string[] | null;
  /** Server-verified 0-based index into `choices`, when a deterministic key proved it. */
  verifiedCorrectChoiceIndex?: number | null;
}

export interface HomeworkProgramRelease {
  /** The template to serve (the input object when nothing was withheld). */
  template: LessonTemplate;
  /** True when the worked example was replaced by the neutral question. */
  modelWithheld: boolean;
  /** Helper steps whose text was not cleared even without their hint fields. */
  unclearedStepIds: string[];
  /** Reason codes per step that was not released as compiled (for logs; never for a client). */
  codes: Record<string, ReleaseCode[]>;
}

/** True for a template compiled by homework-program (v1 or v2) from a learner's typed task. */
export function isCompiledHomeworkProgram(template: LessonTemplate | null | undefined): boolean {
  return (
    !!template &&
    typeof template.id === "string" &&
    template.id.startsWith("homework.studio.") &&
    template.lesson.steps.some((step) => step.id === HOMEWORK_PROGRAM_MODEL_STEP_ID)
  );
}

function visualTexts(visual: unknown): string[] {
  const out: string[] = [];
  const walk = (value: unknown, key: string): void => {
    if (typeof value === "string") {
      // Layout tokens ("bars", "scene") and emoji are not prose.
      if (key !== "type" && key !== "emoji" && /[A-Za-z0-9]/.test(value)) out.push(value);
    } else if (Array.isArray(value)) {
      for (const entry of value) walk(entry, key);
    } else if (value && typeof value === "object") {
      for (const [k, v] of Object.entries(value)) walk(v, k);
    }
  };
  walk(visual, "");
  return out;
}

/** Every string of a step a learner would see or hear, as one presentation. */
function stepParts(step: Step, withHints: boolean): ReleasePart[] {
  const card = [
    step.title,
    step.prompt,
    step.simplePrompt,
    ...(step.chunks ?? []),
    ...(step.choices ?? []).map((choice) => choice.t),
    step.feedbackRight,
    step.brainWhy,
    ...visualTexts(step.visual),
  ];
  const hints = withHints ? [...(step.hints ?? []), step.anotherWay] : [];
  const text = (channel: ReleasePart["channel"]) => (value: unknown): ReleasePart[] =>
    typeof value === "string" && value.trim() ? [{ channel, text: value }] : [];
  return [...card.flatMap(text("card_static")), ...hints.flatMap(text("hint"))];
}

/** The reviewed neutral question shown in place of a worked example that was not released. */
function neutralModelStep(step: Step): Step {
  const { title: _title, visual: _visual, chunks: _chunks, brainWhy: _brainWhy, ...kept } = step;
  return { ...kept, prompt: LADDER_LINES.en!.reread, chunks: [LADDER_LINES.en!.prompt], hints: [] };
}

/**
 * C19: a v2 step check or wrap-up whose static prose was not cleared. The
 * reviewed neutral question stands in for the prose; the step keeps its id,
 * stage, kind, its action choices and what they mean, so it is still
 * answerable the same way.
 */
function neutralHomeworkStep(step: Step): Step {
  const { title: _title, simplePrompt: _simple, chunks: _chunks, brainWhy: _brainWhy, feedbackRight: _feedback, anotherWay: _another, visual: _visual, ...kept } = step;
  return { ...kept, prompt: LADDER_LINES.en!.review_chat, hints: [] };
}

/**
 * C19: the HELPER-authored copy of a step that carries the learner's own
 * question (the v2 attempt). The quoted task (`prompt`, `simplePrompt`,
 * `micSeed`), the sheet's choices and the notes in `chunks` are the
 * learner's and are left out.
 */
function learnerStepHelperParts(step: Step, withHints: boolean): ReleasePart[] {
  const roles = step.homework?.choiceRoles ?? [];
  const actionLabels = (step.choices ?? []).flatMap((choice, index) => (roles[index] && roles[index] !== "sheet_option" ? [choice.t] : []));
  const card = [step.title, ...actionLabels, step.feedbackRight, step.brainWhy, step.micLabel, step.mouthCue?.tip];
  const hints = withHints ? [...(step.hints ?? []), step.anotherWay] : [];
  const text = (channel: ReleasePart["channel"]) => (value: unknown): ReleasePart[] =>
    typeof value === "string" && value.trim() ? [{ channel, text: value }] : [];
  return [...card.flatMap(text("card_static")), ...hints.flatMap(text("hint"))];
}

function itemOf(task: HomeworkProgramTask, templateId: string): ReleaseItem {
  const choices = (task.choices ?? []).map((c) => String(c)).filter((c) => c.trim());
  const index = task.verifiedCorrectChoiceIndex;
  const expectedAnswer =
    typeof index === "number" && Number.isInteger(index) && index >= 0 && index < choices.length
      ? String.fromCharCode(65 + index)
      : null;
  return { itemId: `typed:${templateId}`, problemText: task.taskText, expectedAnswer, choices: choices.length > 0 ? choices : null };
}

/**
 * Apply the release decision to a compiled typed-homework template. Never
 * throws: a step that cannot be judged is treated as withheld.
 */
export function releaseHomeworkProgram(template: LessonTemplate, task: HomeworkProgramTask): HomeworkProgramRelease {
  const item = itemOf(task, template.id);
  const codes: Record<string, ReleaseCode[]> = {};
  const unclearedStepIds: string[] = [];
  let modelWithheld = false;
  let changed = false;
  const decide = (step: Step, kind: "example" | "helper_text", withHints: boolean, partsOf: typeof stepParts = stepParts): ReleaseDecision => {
    const parts = partsOf(step, withHints);
    if (parts.length === 0) {
      return { version: RELEASE_VERSION, verdict: "release", codes: [], basis: [], itemId: item.itemId, channels: [] };
    }
    return decideRelease({
      item,
      parts,
      kind,
      displayed: [],
      rung: "scaffold",
      example: kind === "example" ? { derivedFromItem: true } : null,
    });
  };
  const steps = template.lesson.steps.map((step): Step => {
    if (LEARNER_OWNED_STEP_IDS.has(step.id)) {
      // C19: a v2 attempt also holds helper copy (hints, feedback, action
      // labels). That copy is judged; the learner's question is not. A v1
      // step, and the welcome step, are served as they are.
      if (!step.homework) return step;
      const helper = decide(step, "helper_text", true, learnerStepHelperParts);
      if (helper.verdict === "release") return step;
      codes[step.id] = helper.codes;
      changed = true;
      const { anotherWay: _anotherWay, ...core } = step;
      const stripped: Step = { ...core, hints: [] };
      if (decide(stripped, "helper_text", false, learnerStepHelperParts).verdict !== "release") unclearedStepIds.push(step.id);
      return stripped;
    }
    if (step.id === HOMEWORK_PROGRAM_MODEL_STEP_ID) {
      const verdict = decide(step, "example", true);
      if (verdict.verdict === "release") return step;
      codes[step.id] = verdict.codes;
      modelWithheld = true;
      changed = true;
      return neutralModelStep(step);
    }
    const whole = decide(step, "helper_text", true);
    if (whole.verdict === "release") return step;
    codes[step.id] = whole.codes;
    changed = true;
    const { anotherWay: _anotherWay, ...core } = step;
    const stripped: Step = { ...core, hints: [] };
    if (decide(stripped, "helper_text", false).verdict === "release") return stripped;
    // C19: the step check and the wrap-up are static, ungraded and answered
    // through their action choices, so their prose can be replaced whole.
    if (step.homework?.role === "step_check" || step.homework?.role === "wrap_up") {
      const neutral = neutralHomeworkStep(step);
      if (decide(neutral, "helper_text", false).verdict !== "release") unclearedStepIds.push(step.id);
      return neutral;
    }
    unclearedStepIds.push(step.id);
    return stripped;
  });
  return {
    template: changed ? { ...template, lesson: { ...template.lesson, steps } } : template,
    modelWithheld,
    unclearedStepIds,
    codes,
  };
}
