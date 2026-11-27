import type { CanonicalCurriculumTargetLike } from "@aivo/pedagogy";
import { canonicalizeSubject, tutorForSubject } from "@aivo/aivo-intelligence-contracts";
import { normalizeCurriculumSkillId, SERVING_GRAPHS } from "@aivo/skill-graphs";
import { graphsForSubject } from "./serving-subject-graphs.js";

/** Use the same reviewed graph and node IDs the adaptive sequencer can actually teach. */
export function assignmentSkills(subject: string) {
  const graphs = subject ? graphsForSubject(subject) : SERVING_GRAPHS;
  return [
    ...new Map(
      graphs.flatMap((graph) => graph.skills.map((skill) => [skill.id, skill] as const)),
    ).values(),
  ];
}

export function assignmentObjective(subject: string, skillCode: unknown, standardCode: unknown) {
  if (
    typeof skillCode !== "string" ||
    !skillCode.trim() ||
    (standardCode != null && typeof standardCode !== "string")
  )
    return null;
  const normalized = normalizeCurriculumSkillId(skillCode);
  const skill = assignmentSkills(subject).find(
    (node) => normalizeCurriculumSkillId(node.id) === normalized,
  );
  const domain = canonicalizeSubject(skill?.subject);
  if (!skill || !domain) return null;
  const ref = skill.frameworkRefs.find(
    (item) => standardCode === item.code || standardCode === `${item.framework}:${item.code}`,
  );
  if (standardCode && !ref) return null;
  return {
    tutorSlug: tutorForSubject(domain),
    skillCode: skill.id,
    skillIds: [skill.id],
    objectiveText: skill.title,
    standardCode: ref?.code ?? null,
    framework: ref?.framework ?? null,
    priorityObjective: true,
    adaptiveLeveling: "per_learner",
  };
}

/** Bind an explicit teacher launch to graph skills while honoring the learner's alignment policy. */
export function assignmentPlannerTarget(input: {
  subject: string;
  snapshot: Record<string, unknown>;
  assignmentId: string | null;
  grade: string | null;
  teacherAlignment: "on" | "off";
  hasPublishedTarget: boolean;
}) {
  const { subject, snapshot, assignmentId, grade, teacherAlignment, hasPublishedTarget } = input;
  const priority =
    snapshot.priorityObjective === true
      ? assignmentObjective(subject, snapshot.skillCode, snapshot.standardCode)
      : null;
  if (hasPublishedTarget && !priority) return null;
  const graphIds = new Set(assignmentSkills(subject).map((skill) => skill.id));
  const matchedSkillIds =
    priority?.skillIds ??
    (Array.isArray(snapshot.skillIds)
      ? snapshot.skillIds.filter((id): id is string => typeof id === "string" && graphIds.has(id))
      : []);
  const standard = priority ? priority.standardCode : snapshot.standardCode;
  const target: CanonicalCurriculumTargetLike | null =
    teacherAlignment === "off" || !matchedSkillIds.length
      ? null
      : {
          // An assignment version is bound by the lesson entry. It is not a published curriculum version.
          curriculumVersionId: null,
          unitId: null,
          unitTitle: null,
          objectiveId: assignmentId,
          objectiveText:
            priority?.objectiveText ??
            (typeof snapshot.objectiveText === "string" ? snapshot.objectiveText : null),
          standardCodes: typeof standard === "string" && standard ? [standard] : [],
          framework: priority?.framework ?? null,
          gradeTarget:
            typeof snapshot.targetGrade === "string" && snapshot.targetGrade
              ? snapshot.targetGrade
              : grade,
          sourceType: "teacher_uploaded_plan",
          skillRefs: matchedSkillIds,
          mappingStatus: "confirmed",
          unboundReason: null,
        };
  return { target, matchedSkillIds };
}
