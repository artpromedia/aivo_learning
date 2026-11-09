/**
 * Adult coaching cues for co-learning (E1, contract co-learning-cues/v1).
 *
 * Pure: everything is derived from the lesson the learner is ACTUALLY on
 * (`session_data.lessonShell` — the server copy, which still carries answer
 * keys) so the cue matches the current step, its language and its stage.
 * Nothing here is generated: cues come from the step's authored hints,
 * another-way line or teach chunks, else a fixed generic line per step kind.
 *
 * Answer-bearing fields are flagged honestly. The route serves this view to
 * the joined adult's token only; it never appears in a learner response.
 */
import {
  CO_LEARNING_ADULT_ACTIONS,
  type CoLearningActionOption,
  type CoLearningCoachView,
  type CoLearningItemEffect,
  type CoLearningStatus,
} from "@aivo/aivo-intelligence-contracts";
import { effectiveScaffolds, type Lesson, type LessonShellState, type Step } from "@aivo/lesson-shell";

export function itemRootOf(stepId: string): string {
  return stepId.split("~")[0]!;
}

/**
 * Generic coaching cues used when the served step has no authored hint,
 * "another way" or teach chunk. Reviewable content (content-review kind
 * `co_learning_cue_set`, key CO_LEARNING_GENERIC_CUE_SET.key): bump the
 * version whenever the wording changes so a prior human review stops applying.
 */
export const CO_LEARNING_GENERIC_CUE_SET = { key: "co-learning.generic-cues", version: 1 } as const;

export const GENERIC_CUE: Partial<Record<Step["kind"], string>> = {
  teach: "Ask your child to say the main idea in their own words before moving on.",
  mcq: "Ask your child to read each choice and say why one fits better than the others.",
  guided: "Ask your child what the question is asking before they choose.",
  exit: "Ask your child how they will check their answer before they choose.",
  order: "Ask your child which step has to come first, and why.",
  speak: "Let your child try first. Wait a few seconds before saying anything.",
  manipulate: "Let your child try moving the pieces first; ask what they notice.",
  reflect: "Ask your child what helped them most today.",
};
export const DEFAULT_GENERIC_CUE = "Wait a moment, then ask your child what they think the next step is.";

function correctChoiceTexts(step: Step): string[] {
  return (step.choices ?? []).filter((c) => c.correct).map((c) => c.t);
}

/** True when `text` would tell the learner the answer to `step`. */
export function revealsAnswer(step: Step, text: string | null | undefined): boolean {
  if (!text) return false;
  const lower = text.toLowerCase();
  const keys = correctChoiceTexts(step).map((t) => t.toLowerCase().trim()).filter((t) => t.length >= 2);
  if (keys.some((k) => lower.includes(k))) return true;
  if (step.kind === "speak" && step.micSeed && lower.includes(step.micSeed.toLowerCase())) return true;
  return false;
}

function teachSourceFor(lesson: Lesson, step: Step): Step | null {
  if (step.kind === "teach") return step;
  const idx = lesson.steps.findIndex((s) => s.id === step.id);
  for (let i = (idx < 0 ? lesson.steps.length : idx) - 1; i >= 0; i--) {
    if (lesson.steps[i]!.kind === "teach") return lesson.steps[i]!;
  }
  return null;
}

export function deriveCue(lesson: Lesson, step: Step): NonNullable<CoLearningCoachView["cue"]> {
  const scaffolds = effectiveScaffolds(step);
  const hint = scaffolds.hints[0];
  if (hint) return { text: hint, source: "authored_hint", answerBearing: revealsAnswer(step, hint) };
  if (scaffolds.anotherWay)
    return { text: scaffolds.anotherWay, source: "authored_another_way", answerBearing: revealsAnswer(step, scaffolds.anotherWay) };
  const teach = teachSourceFor(lesson, step);
  const chunk = teach?.chunks?.[0] ?? (teach && teach !== step ? teach.prompt : null);
  if (chunk && step.kind !== "teach")
    return { text: `Remind your child: ${chunk}`, source: "teach_chunk", answerBearing: revealsAnswer(step, chunk) };
  return { text: GENERIC_CUE[step.kind] ?? DEFAULT_GENERIC_CUE, source: "generic_policy", answerBearing: false };
}

export function deriveLookFor(step: Step): CoLearningCoachView["lookFor"] {
  const correct = correctChoiceTexts(step);
  if ((step.kind === "mcq" || step.kind === "guided" || step.kind === "exit") && correct.length) {
    return {
      text: `The answer is "${correct.join('" or "')}". Listen for the reason they give, not just the pick.`,
      answerBearing: true,
    };
  }
  if (step.kind === "order" && step.items?.length && step.answer?.length) {
    const labels = step.answer.map((i) => step.items![i]?.t).filter((t): t is string => Boolean(t));
    if (labels.length) return { text: `The right order is: ${labels.join(" → ")}.`, answerBearing: true };
  }
  if (step.kind === "speak" && step.micSeed) return { text: `Listen for something like: "${step.micSeed}".`, answerBearing: true };
  if (step.kind === "teach") return { text: "Look for your child explaining the idea in their own words.", answerBearing: false };
  if (step.scene) return { text: "Look for your child finishing the activity on their own; the app checks it.", answerBearing: false };
  if (step.stage === "reflect") return { text: "Any honest answer is fine here.", answerBearing: false };
  return null;
}

export function deriveOptions(input: {
  step: Step | null;
  lesson: Lesson;
  status: CoLearningStatus;
  supportConfigured: boolean;
}): CoLearningActionOption[] {
  const { step, status } = input;
  const scaffolds = step ? effectiveScaffolds(step) : { hints: [] as string[], anotherWay: undefined };
  const teach = step ? teachSourceFor(input.lesson, step) : null;
  const hasExample = Boolean(scaffolds.anotherWay || (teach?.chunks?.length ?? 0) > 0);
  const coaching = status === "active";
  return CO_LEARNING_ADULT_ACTIONS.map((action): CoLearningActionOption => {
    switch (action) {
      case "wait":
      case "ask_question":
        return { action, available: coaching, unavailableReason: coaching ? null : "not_coaching", exposesAnswer: false };
      case "demonstrate_example":
        if (!coaching) return { action, available: false, unavailableReason: "not_coaching", exposesAnswer: false };
        return hasExample
          ? { action, available: true, unavailableReason: null, exposesAnswer: step ? revealsAnswer(step, scaffolds.anotherWay) : false }
          : { action, available: false, unavailableReason: "no_reviewed_example", exposesAnswer: false };
      case "offer_hint":
        if (!coaching) return { action, available: false, unavailableReason: "not_coaching", exposesAnswer: false };
        return scaffolds.hints.length
          ? { action, available: true, unavailableReason: null, exposesAnswer: step ? revealsAnswer(step, scaffolds.hints[0]) : false }
          : { action, available: false, unavailableReason: "no_hint_authored", exposesAnswer: false };
      case "take_break":
        return status === "paused"
          ? { action, available: false, unavailableReason: "already_on_break", exposesAnswer: false }
          : { action, available: status === "active" || status === "handed_back", unavailableReason: status === "active" || status === "handed_back" ? null : "not_coaching", exposesAnswer: false };
      case "hand_back":
        return { action, available: coaching, unavailableReason: coaching ? null : "not_coaching", exposesAnswer: false };
      case "resume_coaching":
        return {
          action,
          available: status === "handed_back" || status === "paused",
          unavailableReason: status === "handed_back" || status === "paused" ? null : "not_coaching",
          exposesAnswer: false,
        };
      case "request_human_support":
        return {
          action,
          available: input.supportConfigured,
          unavailableReason: input.supportConfigured ? null : "support_unavailable",
          exposesAnswer: false,
        };
    }
  });
}

export function contentReviewOf(input: { contentSource: string | null; isConceptBundle: boolean }): "reviewed" | "draft_pending_review" | "unknown" {
  // Concept bundles carry their own review status; the cells bundle (and every
  // draft bundle) is not reviewed, so the adult view never claims it is.
  if (input.isConceptBundle) return "draft_pending_review";
  if (input.contentSource === "authored" || input.contentSource === "generated_reviewed") return "reviewed";
  if (input.contentSource === "generated" || input.contentSource === "authored_fallback") return "draft_pending_review";
  return "unknown";
}

export interface CoachViewInput {
  sessionId: string;
  status: CoLearningStatus;
  version: number;
  lessonSessionId: string;
  lessonShell: {
    lesson: Lesson;
    state: LessonShellState;
    concept?: { conceptId: string } | null;
  };
  contentSource: string | null;
  languages: { instruction: string | null; ui: string | null };
  adultRole: CoLearningCoachView["adultRole"];
  itemEffect: CoLearningItemEffect;
  supportConfigured: boolean;
  /** Human review of the generic cue set (content-review `co_learning_cue_set`). */
  genericCueSetReviewed?: boolean;
}

export function buildCoachView(input: CoachViewInput): CoLearningCoachView {
  const { lesson, state } = input.lessonShell;
  const step = lesson.steps[state.stepIndex] ?? null;
  const freshCheckRequired = input.itemEffect === "exposed" || input.itemEffect === "unconfirmed";
  // Answer-bearing content only while the adult is actively coaching.
  const withhold = input.status !== "active";
  const cue = step ? deriveCue(lesson, step) : null;
  const lookFor = step ? deriveLookFor(step) : null;
  return {
    contract: "co-learning-cues/v1",
    sessionId: input.sessionId,
    status: input.status,
    version: input.version,
    lessonSessionId: input.lessonSessionId,
    lessonStateVersion: (state.adaptive?.planVersion ?? 0) * 1000 + state.outcomes.length,
    language: input.languages,
    adultRole: input.adultRole,
    goal: { objective: lesson.objective, whyItMatters: lesson.why ?? null, skillCode: lesson.skillCode ?? null },
    currentStep: step
      ? {
          stepId: step.id,
          kind: step.kind,
          stage: step.stage ?? null,
          prompt: step.prompt || step.title || "",
          isCheck: step.isCheck === true,
          position: { index: state.stepIndex, total: lesson.steps.length },
        }
      : null,
    cue: cue && !(withhold && cue.answerBearing) ? cue : null,
    lookFor: lookFor && !(withhold && lookFor.answerBearing) ? lookFor : null,
    itemEffect: input.itemEffect,
    freshCheckRequired,
    answerBearingWithheld: withhold && Boolean(cue?.answerBearing || lookFor?.answerBearing),
    options: deriveOptions({ step, lesson, status: input.status, supportConfigured: input.supportConfigured }),
    cuePolicy: {
      version: "co-learning-cues/v1",
      // A generic policy cue is only as reviewed as the generic cue set.
      contentReview:
        cue?.source === "generic_policy" && !input.genericCueSetReviewed
          ? "draft_pending_review"
          : contentReviewOf({ contentSource: input.contentSource, isConceptBundle: Boolean(input.lessonShell.concept) }),
    },
  };
}
