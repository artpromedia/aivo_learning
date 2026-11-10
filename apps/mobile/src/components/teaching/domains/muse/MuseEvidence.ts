import { TEACHING_EVIDENCE_KINDS, classifyTeachingOutcome, teachingPracticeFor } from "@aivo/lesson-shell/client";

export function museGuidedParticipation(task: { id: string; stage?: "guided"; purpose?: "practice" }) {
  const step = { kind: "mcq" as const, stage: task.stage ?? "guided", purpose: task.purpose ?? "practice" };
  const practice = teachingPracticeFor(step);
  const evidence = classifyTeachingOutcome(step, { result: "recorded", attempts: 0, hintsUsed: 0, masteryDelta: 0, ...(practice ? { practice: practice.mode } : {}) });
  if (!TEACHING_EVIDENCE_KINDS.includes(evidence.kind) || evidence.kind === "independent" || evidence.masteryEligible) throw new Error("MUSE participation cannot be independent evidence");
  return { taskId: task.id, stage: step.stage, purpose: step.purpose, ...evidence, practice };
}
