import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { consents, curriculumSources, curriculumVersions, curriculumVersionUnits,
  curriculumUnitObjectives, curriculumObjectiveStandards, learnerAdaptiveProfiles, assessmentAttempts } from "@aivo/db";
import { isPurposeActive, purposesForConsentType, sha256Hex, stableStringify,
  type LessonInstructionScope } from "@aivo/aivo-intelligence-contracts";
import { resolveSubjectInstructionalContext, type CanonicalCurriculumTargetLike } from "@aivo/pedagogy";
import { canonicalSubjectKey } from "@aivo/scoring";

type Db = any;

export async function loadInstructionAuthorization(db: Db, tenantId: string, learnerId: string, at: string) {
  try {
  const [revision] = await db.select().from(learnerAdaptiveProfiles).where(and(
    eq(learnerAdaptiveProfiles.tenantId, tenantId), eq(learnerAdaptiveProfiles.learnerId, learnerId),
    eq(learnerAdaptiveProfiles.reviewStatus, "approved"),
  )).orderBy(desc(learnerAdaptiveProfiles.profileVersion)).limit(1);
  const [decision] = await db.select().from(consents).where(and(
    eq(consents.tenantId, tenantId), eq(consents.subjectId, learnerId),
    eq(consents.consentType, "child_data_collection"),
  )).orderBy(desc(consents.createdAt), desc(consents.id)).limit(1);
  if (!revision || revision.guardianReviewStatus === "changes_requested" || !decision) return null;
  const consent: LessonInstructionScope["consent"] = {
    id: decision.id, subjectId: learnerId, tenantId, granted: decision.granted,
    revokedAt: decision.revokedAt?.toISOString() ?? null,
    purpose: decision.purpose ?? purposesForConsentType(decision.consentType)[0],
    effectiveFrom: (decision.effectiveFrom ?? decision.createdAt).toISOString(),
    ...(decision.effectiveUntil ? { effectiveUntil: decision.effectiveUntil.toISOString() } : {}),
    lawfulBasis: "consent",
  };
  if (!consent.granted || consent.revokedAt || consent.purpose !== "runtime-personalization" || !isPurposeActive(consent, at)) return null;
  return { revision, consent };
  } catch {
    throw Object.assign(new Error("Approved instruction profile/readiness is unavailable; retry without discarding progress."), {
      statusCode: 503, code: "instruction_profile_unavailable",
    });
  }
}

/** Hash the actual published version tree, not an unrelated graph-service snapshot. */
export async function loadLessonInstructionScope(db: Db, args: {
  tenantId: string; learnerId: string; subject: string; learnerGrade: string | null;
  canonical: CanonicalCurriculumTargetLike | null; instructionLanguage: string;
  targetLanguage: string | null; alignment: unknown; authorization: NonNullable<Awaited<ReturnType<typeof loadInstructionAuthorization>>>;
  decidedAt: string;
}): Promise<LessonInstructionScope | null> {
  const c = args.canonical;
  if (!c?.curriculumVersionId || !c.unitId || !c.objectiveId || !c.objectiveText) return null;
  const [version] = await db.select().from(curriculumVersions).where(eq(curriculumVersions.id, c.curriculumVersionId)).limit(1);
  if (!version || version.status !== "PUBLISHED" || (version.tenantId && version.tenantId !== args.tenantId)) return null;
  const day = args.decidedAt.slice(0, 10);
  const grade = (v: string | null | undefined) => (v ?? "").trim().replace(/^grade[ _-]*/i, "").toUpperCase();
  if (!c.gradeTarget || grade(version.gradeLevel) !== grade(c.gradeTarget) ||
    canonicalSubjectKey(version.subject) !== canonicalSubjectKey(args.subject) ||
    (version.effectiveFrom && version.effectiveFrom > day) || (version.effectiveTo && version.effectiveTo < day)) return null;
  let authorization: LessonInstructionScope["curriculum"]["authorization"] = null;
  if (grade(c.gradeTarget) !== grade(args.learnerGrade)) {
    const revision = args.authorization.revision;
    const modification = revision.synthesisProfile?.authorizedCurriculumModification;
    if (!modification || !revision.reviewedAt || revision.reviewedBy !== modification.actorId ||
      !["iep", "teacher", "parent"].includes(modification.kind) || !modification.reason ||
      modification.curriculumVersionId !== c.curriculumVersionId || modification.unitId !== c.unitId ||
      modification.objectiveId !== c.objectiveId || grade(modification.targetGrade) !== grade(c.gradeTarget) ||
      grade(revision.targetCurriculumGrade) !== grade(c.gradeTarget)) return null;
    authorization = { id: revision.id, actorId: modification.actorId, kind: modification.kind, reason: modification.reason };
  }
  const [source] = await db.select().from(curriculumSources).where(eq(curriculumSources.id, version.sourceId)).limit(1);
  if (!source || source.verificationStatus !== "verified" || (source.tenantId && source.tenantId !== args.tenantId)) return null;
  const units = await db.select().from(curriculumVersionUnits).where(eq(curriculumVersionUnits.versionId, version.id)).orderBy(asc(curriculumVersionUnits.id));
  if (!units.some((u: any) => u.id === c.unitId)) return null;
  const objectives = await db.select().from(curriculumUnitObjectives).where(inArray(curriculumUnitObjectives.unitId, units.map((u: any) => u.id))).orderBy(asc(curriculumUnitObjectives.id));
  const objective = objectives.find((o: any) => o.id === c.objectiveId && o.unitId === c.unitId);
  if (!objective || objective.objectiveText !== c.objectiveText) return null;
  const standards = await db.select().from(curriculumObjectiveStandards).where(inArray(curriculumObjectiveStandards.objectiveId, objectives.map((o: any) => o.id))).orderBy(asc(curriculumObjectiveStandards.id));
  const codes = standards.filter((s: any) => s.objectiveId === objective.id && s.validationStatus === "valid").map((s: any) => s.standardCode);
  if (!(c.standardCodes ?? []).every(code => codes.includes(code)) || codes.length === 0) return null;
  const context = resolveSubjectInstructionalContext({ requestedSubject: args.subject,
    learnerGradeLevel: args.learnerGrade, curriculumAlignment: args.alignment,
    governingRevision: args.authorization.revision });
  // Assessment-owned work samples are lineage, never theta or mastery.
  const entries = await db.select().from(assessmentAttempts).where(and(
    eq(assessmentAttempts.tenantId, args.tenantId), eq(assessmentAttempts.learnerId, args.learnerId),
    eq(assessmentAttempts.type, "SUBJECT_ENTRY"), eq(assessmentAttempts.status, "COMPLETED"),
    eq(assessmentAttempts.curriculumVersionId, version.id),
    sql`${assessmentAttempts.metadata}->>'version' = 'subject-entry/1'`,
    sql`${assessmentAttempts.metadata}->'descriptor'->>'subject' = ${canonicalSubjectKey(args.subject)}`,
    sql`${assessmentAttempts.metadata}->>'profileRevisionId' = ${args.authorization.revision.id}`,
    sql`${assessmentAttempts.metadata}->>'consentId' = ${args.authorization.consent.id}`,
    sql`${assessmentAttempts.metadata}->>'submittedEvidenceKind' = 'direct_task_performance'`,
    sql`${assessmentAttempts.completedAt} BETWEEN ${new Date(Date.parse(args.decidedAt) - 30 * 24 * 60 * 60 * 1000).toISOString()}::timestamp AND ${args.decidedAt}::timestamp`,
  )).orderBy(desc(assessmentAttempts.completedAt)).limit(1);
  const entry = entries.find((e: any) => e.metadata?.version === "subject-entry/1" &&
    e.metadata?.descriptor?.subject === canonicalSubjectKey(args.subject) &&
    e.metadata?.profileRevisionId === args.authorization.revision.id &&
    e.metadata?.consentId === args.authorization.consent.id &&
    e.completedAt && Date.parse(args.decidedAt) - e.completedAt.getTime() >= 0 &&
    Date.parse(args.decidedAt) - e.completedAt.getTime() <= 30 * 24 * 60 * 60 * 1000);
  const digest = `sha256:${sha256Hex(stableStringify(JSON.parse(JSON.stringify({ source, version, units, objectives, standards }))))}`;
  return {
    profileRevision: { id: args.authorization.revision.id, version: args.authorization.revision.profileVersion },
    consent: args.authorization.consent,
    curriculum: { authority: `${source.authorityType}:${source.id}`, versionId: version.id, digest,
      unitId: c.unitId, objectiveId: c.objectiveId, standardCodes: codes, path: authorization ? "authorized_modified" : "enrolled", authorization },
    instructionLanguage: args.instructionLanguage, targetLanguage: args.targetLanguage ?? (typeof version.provenance?.targetLanguage === "string" ? version.provenance.targetLanguage : null),
    domain: { state: context.academic.state, academic: context.academic, estimate: null, uncertainty: null, sufficiency: context.academic.sufficiency,
      observedAt: context.academic.assessedAt, freshness: "unknown", evidenceIds: entry ? [entry.id] : [] },
    requiredSources: [{ id: source.id, digest, authority: source.authorityName }],
    qualification: { scope: `${args.subject}:${c.gradeTarget}:${args.instructionLanguage}`, status: "unqualified", evidenceId: null },
    decidedAt: args.decidedAt,
  };
}
