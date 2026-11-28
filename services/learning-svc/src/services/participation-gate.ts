/**
 * LS4 step 2 — the participation gate: learners do and produce, not tap through.
 *   - at least 40% of guided, practice and check steps are arrangement,
 *     construction, manipulation or inquiry (production) steps;
 *   - no more than one passive step in a row;
 *   - a lesson is never only teach + multiple choice;
 *   - a keyed multiple-choice step offers at least 3 options, except where
 *     a reduced-choices accommodation sets 2.
 */
import type { Lesson } from "@aivo/lesson-shell";
import type { LessonEnvelopeGateCheck } from "@aivo/lesson-studio";
import type { GeneratedLesson } from "./generated-studio-v1/model-kit/validate.js";
import type { StudioReviewCheck } from "./lesson-studio-review.js";

const PARTICIPATION_MIN_PRODUCTION_RATIO = 0.4;

const PRODUCTION_KINDS: ReadonlySet<string> = new Set(["order", "manipulate", "ink", "speak", "pads", "move", "game"]);
const PASSIVE_KINDS: ReadonlySet<string> = new Set(["welcome", "teach", "story"]);
const SELECTION_KINDS: ReadonlySet<string> = new Set(["mcq", "guided", "checkin"]);
const ASSESSED_STAGES: ReadonlySet<string> = new Set(["guided", "practice", "show"]);

/** The participation problems of a lesson-shell lesson (empty: it passes). */
export interface ParticipationContext {
  reducedChoices?: boolean;
  /**
   * The learner responds by AAC symbol grid, switch scanning or another
   * assisted selection (aac_first access plan, NON_VERBAL / PRE_SYMBOLIC
   * functioning level, or switch scanning on). Their accommodated plans swap
   * production steps for selections on purpose, so an interactive selection
   * counts as participation; pacing and the 2-option minimum still apply.
   */
  aacFirst?: boolean;
  /**
   * Legacy hand-authored content (authored / authored_fallback / variant).
   * Its 40% production ratio and "only teach + MCQ" rules are advisory while
   * the templates are upgraded tutor by tutor: stamped on the receipt as
   * `advisory_authored_legacy`, never silent. Pacing and the choice-count
   * minimum stay blocking.
   */
  authoredLegacy?: boolean;
}

const AUTHORED_LEGACY_ADVISORY = "advisory_authored_legacy";

interface ParticipationProblem {
  text: string;
  /** The production-ratio family of rules, advisory for legacy authored content. */
  ratioRule: boolean;
}

function participationProblems(lesson: Pick<Lesson, "steps">, opts: ParticipationContext = {}): ParticipationProblem[] {
  const problems: ParticipationProblem[] = [];
  const assessed = lesson.steps.filter((step) => ASSESSED_STAGES.has(step.stage) && !PASSIVE_KINDS.has(step.kind));
  const production = assessed.filter((step) => PRODUCTION_KINDS.has(step.kind)).length;
  // D-18: an AAC/switch selection is counted apart from production, and only
  // for a learner whose approved access is AAC or switch; it never makes a
  // non-AAC lesson pass the production floor.
  const aacSelections =
    opts.aacFirst === true
      ? assessed.filter((step) => SELECTION_KINDS.has(step.kind) && (step.choices?.length ?? 0) > 0).length
      : 0;
  const floor = `${PARTICIPATION_MIN_PRODUCTION_RATIO * 100}%`;
  if (assessed.length === 0) {
    problems.push({ text: "no guided, practice or check step to weigh: participation not run, failing closed", ratioRule: true });
  } else if ((production + aacSelections) / assessed.length < PARTICIPATION_MIN_PRODUCTION_RATIO) {
    problems.push({
      text: opts.aacFirst
        ? `production steps ${production} + AAC/switch selections ${aacSelections} of ${assessed.length} below ${floor}`
        : `production steps ${production}/${assessed.length} below ${floor}`,
      ratioRule: true,
    });
  }
  // The welcome greets; it is not a passive teaching step of the run.
  const paced = lesson.steps.filter((step) => step.kind !== "welcome");
  for (let i = 1; i < paced.length; i++) {
    if (PASSIVE_KINDS.has(paced[i]!.kind) && PASSIVE_KINDS.has(paced[i - 1]!.kind)) {
      problems.push({ text: `passive steps ${paced[i - 1]!.id} and ${paced[i]!.id} in a row`, ratioRule: false });
      break;
    }
  }
  const active = lesson.steps.filter((step) => !PASSIVE_KINDS.has(step.kind) && step.stage !== "reflect");
  if (!opts.aacFirst && active.length > 0 && active.every((step) => SELECTION_KINDS.has(step.kind))) {
    problems.push({ text: "lesson is only teach + multiple choice", ratioRule: true });
  }
  if (opts.aacFirst) {
    const unreachable = active.find((step) => SELECTION_KINDS.has(step.kind) && (step.choices?.length ?? 0) === 0);
    if (unreachable) problems.push({ text: `step ${unreachable.id}: selection with no AAC/switch-reachable choices`, ratioRule: false });
  }
  const minOptions = opts.reducedChoices || opts.aacFirst ? 2 : 3;
  for (const step of lesson.steps) {
    const choices = step.choices ?? [];
    if (choices.some((c) => c.correct === true) && choices.length < minOptions) {
      problems.push({ text: `step ${step.id}: keyed choice set has ${choices.length} options (minimum ${minOptions})`, ratioRule: false });
    }
  }
  return problems;
}

/** The participation gate as an envelope gate check. */
export function participationGateCheck(lesson: Pick<Lesson, "steps">, opts: ParticipationContext = {}): LessonEnvelopeGateCheck {
  const problems = participationProblems(lesson, opts);
  const blocking = problems.filter((p) => !(opts.authoredLegacy && p.ratioRule));
  if (blocking.length) {
    return { gateId: "participation", status: "failed", note: problems.map((p) => p.text).join("; ").slice(0, 500) };
  }
  if (problems.length) {
    return {
      gateId: "participation",
      status: "passed",
      note: `${AUTHORED_LEGACY_ADVISORY}: ${problems.map((p) => p.text).join("; ")}`.slice(0, 500),
    };
  }
  return {
    gateId: "participation",
    status: "passed",
    note: opts.aacFirst
      ? "AAC/switch selections counted as participation; pacing and choice-count rules met"
      : "production, pacing and choice-count rules met",
  };
}

/** The advisory note when legacy authored content passed only because its ratio rules are advisory. */
export function authoredLegacyAdvisoryOf(check: LessonEnvelopeGateCheck): string | null {
  return check.status === "passed" && check.note?.startsWith(AUTHORED_LEGACY_ADVISORY) ? check.note : null;
}

const STUDIO_PRODUCTION_TOOLS: ReadonlySet<string> = new Set(["order", "model", "compose", "sketch", "board"]);

/** The same 40% rule for a generated studio lesson of two or more working steps (all but observe). */
export function studioParticipationCheck(lesson: GeneratedLesson, opts: Pick<ParticipationContext, "aacFirst"> = {}): StudioReviewCheck {
  const working = lesson.steps.filter((step) => step.tool !== "observe");
  const production = working.filter((step) => STUDIO_PRODUCTION_TOOLS.has(step.tool)).length;
  // A one-task studio step is a single task, not a lesson sequence: the ratio has nothing to weigh.
  if (working.length < 2) return { id: "participation", outcome: "not_run", code: "single_task" };
  if (production / working.length >= PARTICIPATION_MIN_PRODUCTION_RATIO) return { id: "participation", outcome: "passed" };
  // D-18: an AAC/switch learner's mark selections are counted apart, never for anyone else.
  const aacSelections = opts.aacFirst ? working.filter((step) => step.tool === "mark").length : 0;
  return (production + aacSelections) / working.length >= PARTICIPATION_MIN_PRODUCTION_RATIO
    ? { id: "participation", outcome: "passed", code: "aac_selections_counted" }
    : { id: "participation", outcome: "failed", code: "production_steps_below_40_percent" };
}
