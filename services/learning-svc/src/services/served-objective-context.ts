/**
 * Audit V1/V2: which contract objective a served (or generated) lesson is
 * judged against. One binding for both sides: the served-lesson gate reads
 * it at serve time and lesson generation reads it before a script is stored,
 * so a lesson that will be refused for objective drift is refused before it
 * is cached or stocked in the reserve.
 *
 * Pure: no IO, no database.
 */
import { graphSkillIdsMatchSkill, skillCodeMatchesSkill, type LessonInstructionContract } from "@aivo/pedagogy";
import type { ReviewerCurriculumContext } from "./redteam-review-agent.js";

/**
 * Audit V1/V2: what the served lesson must be judged against. `objectiveText`
 * is the contract objective for the served skill (the class objective's
 * lesson objective for a bound target, the bridge skill's objective for a
 * bridge). `curriculumContext` carries the lesson's role toward the class
 * objective and the teacher's method lines; null when no class or home
 * source is in play, so reviews of plain skill-graph lessons are unchanged.
 */
export interface ServedObjectiveContext {
  objectiveText: string;
  curriculumContext: ReviewerCurriculumContext | null;
  /**
   * The contract skill the objective is bound to. Its own curriculum text
   * widens the families the drift check reads (contractConceptFamilies).
   * Absent or null: the objective text alone, as before.
   */
  skillId?: string | null;
}

/**
 * Pick the contract objective the served skill belongs to. Null when there is
 * no contract, or the served skill is none of the contract's objectives (the
 * conformance check reports that mismatch; this gate then keeps the lesson's
 * own objective rather than judge it against an unrelated one).
 */
export function servedObjectiveContextOf(
  contract: LessonInstructionContract | null | undefined,
  served: { skillCode: string; graphSkillIds?: readonly string[] | null },
): ServedObjectiveContext | null {
  if (!contract) return null;
  // Contract sequences teach bridges first. Selection and conformance,
  // however, bind a validated target before any matching bridge alias.
  // A graph ID and a display/standard code can legitimately match both.
  const target = contract.curriculum.targetStatus === "validated" ? contract.skills.targetSkill : null;
  const boundTarget = target && (graphSkillIdsMatchSkill(served.graphSkillIds, target) || skillCodeMatchesSkill(served.skillCode, target))
    ? contract.sequence.objectives.find((o) => o.kind === "target" && o.skillId === target.id)
    : null;
  const match = boundTarget ?? contract.sequence.objectives.find((o) => {
    if (!o.skillId) return false;
    const ref = { id: o.skillId, title: o.text, gradeBand: o.gradeBand ?? "", standardCode: o.standardCode };
    return graphSkillIdsMatchSkill(served.graphSkillIds, ref) || skillCodeMatchesSkill(served.skillCode, ref);
  });
  const objectiveText = match?.text?.trim();
  if (!match || !objectiveText) return null;
  const binding = contract.curriculum.objectiveBinding ?? null;
  const classObjective = (binding?.objectiveText ?? contract.curriculum.objectiveText ?? "").trim() || null;
  const teacherMethodLines = [...(contract.curriculum.teacherConstraints ?? [])];
  const hasClassSource = binding !== null || classObjective !== null || teacherMethodLines.length > 0;
  const skillId = match.skillId ?? null;
  if (!hasClassSource) return { objectiveText, curriculumContext: null, skillId };
  const lessonRole: ReviewerCurriculumContext["lessonRole"] =
    binding?.state === "unbound" ? "practice" : match.kind === "bridge" ? "bridge" : "target";
  return {
    objectiveText,
    curriculumContext: {
      lessonRole,
      classObjective: lessonRole === "target" && classObjective === objectiveText ? null : classObjective,
      teacherMethodLines,
    },
    skillId,
  };
}
