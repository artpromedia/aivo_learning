import { planAdaptiveLesson } from "../../../services/adaptive-lesson-planner.js";
import type { LessonInstructionScope } from "@aivo/aivo-intelligence-contracts";

/** Synthetic authorization for table-dispatching fake DBs, never serving qualification. */
export function boundInstructionFixture(tenantId: string, learnerId: string, grade = "4", skillId = "fixture-skill", objective = "Fixture objective") {
  const revision = { id: "fixture-revision", profileVersion: 1, reviewStatus: "approved", accessProfile: {}, cognitiveProfile: {} };
  const consentRow = { id: "fixture-consent", granted: true, purpose: "runtime-personalization", createdAt: new Date("2020-01-01T00:00:00.000Z"), effectiveFrom: new Date("2020-01-01T00:00:00.000Z"), revokedAt: null };
  const scope: LessonInstructionScope = {
    profileRevision: { id: revision.id, version: 1 },
    consent: { id: consentRow.id, tenantId, subjectId: learnerId, granted: true, revokedAt: null, purpose: "runtime-personalization", effectiveFrom: consentRow.effectiveFrom.toISOString() },
    curriculum: { authority: "synthetic-fixture", versionId: "fixture-version", digest: "sha256:fixture", unitId: "fixture-unit", objectiveId: "fixture-objective", standardCodes: [skillId], path: "enrolled", authorization: null },
    instructionLanguage: "en", targetLanguage: null,
    domain: { state: "not_assessed", estimate: null, uncertainty: null, sufficiency: null, observedAt: null, freshness: "unknown", evidenceIds: [] },
    requiredSources: [{ id: "fixture-source", digest: "sha256:fixture", authority: "synthetic-fixture" }],
    qualification: { scope: `math:${grade}:en`, status: "unqualified", evidenceId: null }, decidedAt: new Date().toISOString(),
  };
  const plan = planAdaptiveLesson({ learnerId, tenantId, tutorSlug: "nova", subject: "Mathematics", alignment: { grade_band: grade }, learnerGradeLevel: grade,
    functioningLevel: "STANDARD", activeAccommodations: [], scaffoldLevels: null, masteredSkillIds: new Set(), recentSkillIds: new Set(),
    profileRevision: { id: revision.id, profileVersion: 1 }, instructionScope: scope,
    canonicalCurriculumTarget: { curriculumVersionId: "fixture-version", unitId: "fixture-unit", objectiveId: "fixture-objective", objectiveText: objective, gradeTarget: grade, standardCodes: [skillId], skillRefs: [skillId] },
  })!;
  if (!plan.instructionContract) throw new Error(JSON.stringify(plan.unresolved));
  return { plan, revision, consentRow };
}
