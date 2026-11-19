export function learnerSkillState(evidence: { outcome: string; attempted: number; correct: number }) {
  if (evidence.attempted <= 0 || evidence.outcome === "access_barrier") return null;
  if (evidence.outcome === "mastered_independent" && evidence.correct > 0) return "demonstrated";
  if (evidence.outcome === "emerging" || evidence.outcome === "mastered_with_support" || evidence.outcome === "prerequisite_gap") return "emerging";
  return "practised";
}
