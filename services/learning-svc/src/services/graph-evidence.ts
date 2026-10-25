/**
 * BX01 — mastery evidence lands on skill-graph nodes.
 *
 * A completed lesson used to record movements, observations and scaffold
 * evidence against the template's DISPLAY skillCode ("ELA.3.R.7"), which is
 * not a skill-graph id: the sequencer walk, progress-to-grade-level and the
 * upward delivery-level rule all consume graph ids, so the loop from
 * "practice → mastery → raise level toward grade" never closed. This module
 * resolves the graph key(s) a session's evidence belongs to:
 *
 *   - a step that carries `constructId` (planner-inserted bridge/target
 *     steps) keys its own evidence — that id IS a graph skill;
 *   - otherwise the served template's declared `graphSkillIds` (persisted on
 *     the session at prepare; registry fallback for sessions that predate
 *     the field);
 *   - a `practice_only` template (homework frames) emits NO graph-skill
 *     evidence — session mastery still folds for the tutor;
 *   - with no graph annotation at all the legacy display key survives, so
 *     pre-BX01 sessions complete byte-identically (the backfill script
 *     remaps their historical rows).
 */
import { getTemplateById, type Lesson } from "@aivo/lesson-shell";

export interface EvidenceKeyedShell {
  lesson: Lesson;
  templateId: string;
  graphSkillIds?: string[] | null;
  evidenceRole?: "graph" | "practice_only" | null;
}

export interface GraphEvidenceKeying {
  /** True = emit no graph-skill evidence and no level movement signal. */
  practiceOnly: boolean;
  /** The session's declared graph skills (empty = none resolved). */
  graphSkillIds: string[];
  /** First declared graph skill — the default evidence key. */
  primaryGraphSkillId: string | null;
  /** The evidence key for one graded outcome (graph id when resolvable). */
  keyOf(outcome: { stepId: string; skillCode?: string }): string;
  /** Keys `lesson_sessions.masteryAfter` is written under. */
  masteryAfterKeys: string[];
}

export function resolveGraphEvidenceKeying(shell: EvidenceKeyedShell): GraphEvidenceKeying {
  const fromSession = shell.graphSkillIds ?? null;
  const fromRegistry = fromSession === null ? getTemplateById(shell.templateId) : null;
  const graphSkillIds = (fromSession ?? fromRegistry?.graphSkillIds ?? []).filter(
    (id): id is string => typeof id === "string" && id.length > 0,
  );
  const practiceOnly =
    (shell.evidenceRole ?? fromRegistry?.evidenceRole) === "practice_only";
  const primaryGraphSkillId = practiceOnly ? null : graphSkillIds[0] ?? null;

  const constructByStep = new Map<string, string>();
  for (const step of shell.lesson.steps) {
    if (typeof step.constructId === "string" && step.constructId.length > 0) {
      constructByStep.set(step.id, step.constructId);
    }
  }

  const legacyKeyOf = (outcome: { stepId: string; skillCode?: string }): string =>
    outcome.skillCode || shell.lesson.skillCode;

  return {
    practiceOnly,
    graphSkillIds: practiceOnly ? [] : graphSkillIds,
    primaryGraphSkillId,
    keyOf(outcome) {
      if (practiceOnly) return legacyKeyOf(outcome);
      return constructByStep.get(outcome.stepId) ?? primaryGraphSkillId ?? legacyKeyOf(outcome);
    },
    // ONLY the key the session's outcomes actually landed on (the primary —
    // bridge constructs key their own per-step evidence through keyOf, and
    // the whole-session estimate is not theirs). Writing the estimate under
    // EVERY declared id credited/debited skills with zero outcomes in the
    // session: a K-2 entry template's secondary PreK id collected durable
    // masteryAfter evidence it never earned, inflating the upward
    // delivery-level rule's distinct-skill count, marking the PreK node
    // mastered without one outcome, and flipping it "regressed" off other
    // lessons' estimates (launch red-team review, confirmed P1).
    masteryAfterKeys:
      practiceOnly || primaryGraphSkillId === null
        ? [shell.lesson.skillCode]
        : [primaryGraphSkillId],
  };
}
