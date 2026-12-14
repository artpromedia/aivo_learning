import { SERVING_GRAPHS, type SkillGraph } from "@aivo/skill-graphs";
import { canonicalSubjectKey, umbrellaSubjectKeys } from "@aivo/scoring";

/**
 * Serving graphs whose subject canonicalises to a key the given subject
 * spans. Umbrella tutor domains (Sage's "Reading & Writing", Compass's
 * "Executive Function & Life Skills") span both constituent curricula, so
 * sequencing walks the union of their graphs.
 */
export function graphsForSubject(subject: string): SkillGraph[] {
  const keys = umbrellaSubjectKeys(subject);
  if (keys.length === 0) return [];
  // SERVING_GRAPHS, not SEED_GRAPHS: draft graphs (unreviewed authoring
  // waves like K12-2) must never enter lesson selection — their K-8 span
  // otherwise sorts their skills ahead of every production graph's and
  // displaces template-bound picks (the coverage-matrix regression).
  return SERVING_GRAPHS.filter((g) => {
    const key = canonicalSubjectKey(g.subject);
    return key !== null && keys.includes(key);
  });
}

export function graphSkillRefsFor(subject: string, skillId: string): { skillGraphId: string; skillId: string }[] {
  return graphsForSubject(subject)
    .filter((graph) => graph.skills.some((skill) => skill.id === skillId))
    .map((graph) => ({ skillGraphId: graph.id, skillId }));
}
