/**
 * Adult debrief at the end of a co-learning session (co-learning-debrief/v1).
 *
 * Pure. Built from the lesson state the server holds (graded outcomes in the
 * co-learning window) plus the co-learning ledger. "Demonstrated
 * independently" means a correct, hint-free, non-guided outcome on an item
 * no adult help touched; everything an adult helped with is listed under
 * neededSupport with the help the adult reported. Adult observations are
 * echoed as observations — never as validated evidence.
 */
import {
  maxItemEffect,
  type CoLearningDebrief,
  type CoLearningFollowUp,
  type CoLearningHelpGiven,
  type CoLearningItemEffect,
  type CoLearningObservation,
} from "@aivo/aivo-intelligence-contracts";
import { isScoredKind, type Lesson, type LessonShellState } from "@aivo/lesson-shell";
import { itemRootOf } from "./cues.js";

export interface DebriefEvent {
  kind: string;
  stepId: string | null;
  itemRootId: string | null;
  itemEffect: CoLearningItemEffect;
  helpGiven: CoLearningHelpGiven[];
  observation: CoLearningObservation | null;
  createdAt: Date;
}

const ADULT_EFFECTS: ReadonlySet<CoLearningItemEffect> = new Set(["assisted", "exposed", "unconfirmed"]);

export function buildDebrief(input: {
  sessionId: string;
  lesson: Lesson;
  state: LessonShellState;
  windowStart: Date;
  events: DebriefEvent[];
  followUp: CoLearningFollowUp | null;
  nextReviewAt: Date | null;
}): CoLearningDebrief {
  const effectByRoot = new Map<string, CoLearningItemEffect>();
  const helpByRoot = new Map<string, Set<CoLearningHelpGiven>>();
  for (const e of input.events) {
    if (!e.itemRootId) continue;
    effectByRoot.set(e.itemRootId, maxItemEffect(effectByRoot.get(e.itemRootId) ?? "none", e.itemEffect));
    const set = helpByRoot.get(e.itemRootId) ?? new Set<CoLearningHelpGiven>();
    for (const h of e.helpGiven) if (h !== "none") set.add(h);
    helpByRoot.set(e.itemRootId, set);
  }

  const windowed = input.state.outcomes.filter(
    (o) => isScoredKind(o.kind) && new Date(o.answeredAt).getTime() >= input.windowStart.getTime() - 1000,
  );
  const demonstrated: CoLearningDebrief["demonstrated"] = [];
  const neededSupport: CoLearningDebrief["neededSupport"] = [];
  const seenSupport = new Set<string>();
  for (const o of windowed) {
    const root = itemRootOf(o.stepId);
    const effect = effectByRoot.get(root) ?? "none";
    const help = [...(helpByRoot.get(root) ?? [])];
    const supported = ADULT_EFFECTS.has(effect) || o.practice === "guided" || o.hintsUsed > 0 || o.result === "support";
    if (o.result === "correct") demonstrated.push({ stepId: o.stepId, independent: !supported });
    if ((supported || o.result === "incorrect") && !seenSupport.has(root)) {
      seenSupport.add(root);
      neededSupport.push({ stepId: o.stepId, effect, help });
    }
  }
  // Items an adult helped with that were not (yet) answered still needed support.
  for (const [root, effect] of effectByRoot) {
    if (ADULT_EFFECTS.has(effect) && !seenSupport.has(root)) {
      seenSupport.add(root);
      neededSupport.push({ stepId: root, effect, help: [...(helpByRoot.get(root) ?? [])] });
    }
  }

  const adultObservations = input.events
    .filter((e) => e.kind === "observation" && e.observation)
    .map((e) => ({ stepId: e.stepId, observation: e.observation! }));

  // A fresh, still-unanswered scored item ahead that no adult help touched.
  const answered = new Set(input.state.outcomes.map((o) => itemRootOf(o.stepId)));
  const exposedLedger = new Set((input.state.adaptive?.exposedItemIds ?? []).map(itemRootOf));
  const fresh = input.lesson.steps
    .slice(input.state.stepIndex)
    .find((s) => isScoredKind(s.kind) && !answered.has(itemRootOf(s.id)) && !effectByRoot.has(itemRootOf(s.id)) && !exposedLedger.has(itemRootOf(s.id)));
  const nextCheck: CoLearningDebrief["nextCheck"] = fresh
    ? { kind: "fresh_item_in_lesson", at: null, note: "There is a fresh question ahead in this lesson for your child to try on their own." }
    : input.nextReviewAt
      ? { kind: "scheduled_review", at: input.nextReviewAt.toISOString(), note: "A short review is scheduled so your child can show this on their own later." }
      : { kind: "none_planned", at: null, note: "No independent check is scheduled yet; your child's next lesson will check this again." };

  return {
    contract: "co-learning-debrief/v1",
    sessionId: input.sessionId,
    objective: input.lesson.objective,
    demonstrated,
    neededSupport,
    adultObservations,
    followUp: input.followUp,
    nextCheck,
    evidenceNote: "observations_are_not_validated_evidence",
  };
}
