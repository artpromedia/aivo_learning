import {
  NOVA_CANONICAL_SKILLS,
  NOVA_PROPOSED_TOPICS,
  NOVA_TOPIC_FAMILY_DEFINITIONS,
  type NovaTopicFamilyId,
} from "./nova-topic-crosswalk.js";

export function getNovaFamilyReadiness(familyId: NovaTopicFamilyId) {
  const children = NOVA_CANONICAL_SKILLS.filter((skill) => skill.family === familyId);
  const proposed = NOVA_PROPOSED_TOPICS.filter((topic) => topic.family === familyId);
  const complete = (field: "mapped" | "compiled" | "semanticallyValidated" | "renderedWeb" | "renderedNative") =>
    children.filter((child) => child[field]).length;
  return {
    family: NOVA_TOPIC_FAMILY_DEFINITIONS.find((family) => family.id === familyId)!,
    canonicalSkillCount: children.length,
    secondarySkillCount: NOVA_CANONICAL_SKILLS.filter((skill) => skill.secondaryFamily === familyId).length,
    mappedCount: complete("mapped"),
    compiledCount: complete("compiled"),
    semanticallyValidatedCount: complete("semanticallyValidated"),
    renderedWebCount: complete("renderedWeb"),
    renderedNativeCount: complete("renderedNative"),
    zeroEvidenceStatementCount: children.filter((child) => child.zeroEvidenceStatements).length,
    proposedTopicCount: proposed.length,
    readiness: children.length === 0
      ? proposed.length ? "proposed_unbound" as const : "unbound" as const
      : children.every((child) => child.mapped && child.compiled && child.semanticallyValidated && child.renderedWeb && child.renderedNative)
        ? "frontend_ready_backend_blocked" as const
        : "incomplete" as const,
  };
}
