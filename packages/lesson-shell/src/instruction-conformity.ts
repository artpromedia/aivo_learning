import { contentInstructionKey, type LessonInstructionContract } from "@aivo/aivo-intelligence-contracts";
import { isScoredKind, type LessonTemplate } from "./types.js";

/** Structural conformance only; not a claim of model/content quality qualification. */
export function conformLessonToInstruction(template: LessonTemplate, contract: LessonInstructionContract): LessonTemplate | null {
  if (template.instructionKey !== contentInstructionKey(contract) || template.skillCode !== contract.target.skillId ||
    template.lesson.skillCode !== contract.target.skillId || template.lesson.objective !== contract.target.objective) return null;
  const scored = template.lesson.steps.filter(s => isScoredKind(s.kind));
  let lastObjective = -1;
  for (const step of scored) {
    const i = step.instruction;
    if (!i || !contract.objectives.some(o => o.role === i.role && o.skillId === i.skillId)) return null;
    if (i.role === "target" && i.objectiveId !== contract.scope.curriculum.objectiveId) return null;
    if (i.role === "bridge" && i.objectiveId === contract.scope.curriculum.objectiveId) return null;
    const objectiveIndex = contract.objectives.findIndex(o => o.role === i.role && o.skillId === i.skillId);
    if (objectiveIndex < lastObjective) return null;
    lastObjective = objectiveIndex;
  }
  if (!scored.some(s => s.isCheck && s.instruction?.role === "target" && s.kind !== "guided")) return null;
  if (contract.objectives.some(o => !scored.some(s => s.instruction?.skillId === o.skillId))) return null;
  return { ...template, lesson: { ...template.lesson, steps: template.lesson.steps.map(s =>
    s.instruction?.role === "bridge" ? { ...s, prompt: s.prompt.startsWith("Bridge: ") ? s.prompt : `Bridge: ${s.prompt}`, masteryDelta: 0, isCheck: false } : s) } };
}
