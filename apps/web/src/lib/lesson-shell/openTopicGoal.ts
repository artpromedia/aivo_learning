import type { LessonGoal } from "@aivo/lesson-shell";

/**
 * FX04: the goal card for a learner-chosen open topic. It is practice on the
 * learner's topic, never a bound objective or bridge, so warm-up/bridge copy
 * is cleared; the learner's support chips are kept. Always a complete
 * LessonGoal, even when prepare returned no lessonGoal at all.
 */
export function openTopicGoal(base: LessonGoal | null | undefined, label: string): LessonGoal {
  const goal: LessonGoal = { goal: label, warmUp: null, role: "unbound", supports: base?.supports ?? [] };
  // kind/bridgeKind/plannedSessions are newer contract fields some builds of
  // the shared type do not declare yet; GoalCard reads them when present.
  return Object.assign(goal, { kind: "practice" as const, bridgeKind: null, plannedSessions: null });
}
