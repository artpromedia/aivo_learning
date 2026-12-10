import { skillCodeMatchesSkill } from "@aivo/pedagogy";
import type { LeveledCell } from "./lesson-script-generator.js";

/**
 * A validated class goal can be more specific than the graph title. Only
 * defer to it for the exact skill and objective the contract will review.
 * Practice and bridge requests must keep teaching their own skill.
 */
export function usesContractTopic(cell: LeveledCell): boolean {
  const c = cell.instructionContract;
  if (!c || c.curriculum.targetStatus !== "validated" || !cell.skillCode) return false;
  const target = c.skills.targetSkill;
  // Use the same display-code and standard-code matching as conformance
  // and servedObjectiveContextOf. A bridge-only contract still exits above.
  if (!target || !skillCodeMatchesSkill(cell.skillCode, target)) return false;
  if (c.curriculum.objectiveBinding && c.curriculum.objectiveBinding.state !== "bound") return false;
  const text = c.sequence.objectives.find((o) => o.kind === "target" && o.skillId === target.id)?.text.trim();
  return Boolean(text && text === c.curriculum.objectiveText?.trim() && (text !== cell.topic || text !== target.title));
}

export function generationTopicFor(cell: LeveledCell): string {
  // ai-svc records the free-form topic in summaries. Keep school text only
  // in curriculum_context.objectives, where it is bounded and quoted as data.
  const topic = usesContractTopic(cell) ? "the target objective quoted in Curriculum Grounding" : cell.topic;
  return `${topic} (skill ${cell.skillCode})`;
}
