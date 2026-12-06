/**
 * Assembled version content + content hash.
 *
 * `sped_iep_versions` has no `content` column: the version's legal content
 * is fully normalized across the typed child tables bound to `version_id`
 * (present levels, goals, objectives, measurement plans, supports,
 * services, placement, transition, special factors, …). `contentHash`
 * (contracts `IepVersion.contentHash` — "SHA-256 over the normalized typed
 * content") is therefore RECOMPUTED from those rows rather than hashed from
 * a client-submitted blob, and stamped on the version row every time a
 * bound child row changes while the version is still `draft`. Once a
 * version leaves `draft` no further child-row writes are legal (goals.ts
 * enforces the 409), so the hash is effectively frozen from that point on —
 * satisfying "immutable version snapshot" without inventing an unused jsonb
 * column outside the schema this service does not own.
 *
 * Wave 1 only ships write routes for goals/objectives/measurement plans; the
 * remaining tables are queried defensively (they exist in the schema and a
 * later wave's routes populate them) so the hash — and the compliance
 * evaluator fed by `assembleVersionContent` — never silently ignore content
 * a future route adds.
 */
import { asc, eq, sql } from "drizzle-orm";
import {
  spedAccommodations,
  spedAssessmentParticipation,
  spedAssistiveTechnology,
  spedBehaviorSupports,
  spedEsyDecisions,
  spedGoals,
  spedModifications,
  spedObjectives,
  spedMeasurementPlans,
  spedPlacements,
  spedPresentLevels,
  spedServicePrescriptions,
  spedSpecialFactors,
  spedSupplementaryAids,
  spedTransitionPlans,
  spedTransportation,
  type Database,
} from "@aivo/db";
import { contentHashOf } from "./canonical-json.js";

/**
 * The exact columns each signed child table contributes to the content hash.
 *
 * Signatures bind to `contentHash`, so the hashed shape must not move when a
 * migration adds a column to one of these tables (audit DB5): a whole-row
 * `select()` would pick the new column up and every already-signed version
 * would stop verifying. This list is the frozen set at the time explicit
 * selection landed (identical to the full row then, so existing hashes are
 * unchanged). Later signed fields need an explicit encoding that preserves
 * hashes for versions signed before they existed.
 */
export const VERSION_CONTENT_COLUMNS = {
  spedPresentLevels: [
    "id", "tenantId", "districtId", "schoolId", "learnerId", "planId", "versionId", "area",
    "narrative", "generalCurriculumImpact", "strengths", "needs", "parentInput", "learnerInput",
    "evidence", "createdAt", "createdBy", "source", "updatedAt", "updatedBy", "supersededById",
    "correctionOfId", "correctionReason", "dataClassification", "retentionClass", "sourceSystem",
    "sourceTable", "sourceId", "migrationRunId", "sourceDigest",
  ],
  spedGoals: [
    "id", "tenantId", "districtId", "schoolId", "learnerId", "planId", "versionId", "statement",
    "domain", "standardRefs", "skillRefs", "baselineStatement", "targetStatement",
    "measurementPlanId", "objectivesRequired", "evidence", "createdAt", "createdBy", "source",
    "updatedAt", "updatedBy", "supersededById", "correctionOfId", "correctionReason",
    "dataClassification", "retentionClass", "sourceSystem", "sourceTable", "sourceId",
    "migrationRunId", "sourceDigest",
  ],
  spedObjectives: [
    "id", "tenantId", "districtId", "schoolId", "learnerId", "planId", "versionId", "goalId",
    "statement", "sequence", "criterion", "targetDate", "createdAt", "createdBy", "source",
    "updatedAt", "updatedBy", "supersededById", "correctionOfId", "correctionReason",
    "dataClassification", "retentionClass", "sourceSystem", "sourceTable", "sourceId",
    "migrationRunId", "sourceDigest",
  ],
  spedMeasurementPlans: [
    "id", "tenantId", "districtId", "schoolId", "learnerId", "planId", "versionId", "goalId",
    "objectiveId", "planVersion", "skillRefs", "standardRefs", "instrument", "metricType", "unit",
    "direction", "baselineValue", "baselineAsOf", "baselineNote", "targetValue", "targetBy",
    "targetNote", "expectedTrajectory", "decisionRuleKind", "decisionRuleParams", "cadencePeriod",
    "cadencePerPeriod", "settings", "responsibleCollectorId", "responsibleCollectorRole",
    "minimumObservations", "channels", "generalizationSettings", "maintenanceIntervalDays",
    "dataQualityRules", "approvedByTeamAt", "effectiveStart", "effectiveEnd", "createdAt",
    "createdBy", "source", "updatedAt", "updatedBy", "supersededById", "correctionOfId",
    "correctionReason", "dataClassification", "retentionClass", "sourceSystem", "sourceTable",
    "sourceId", "migrationRunId", "sourceDigest",
  ],
  spedAccommodations: [
    "id", "tenantId", "districtId", "schoolId", "learnerId", "planId", "versionId", "name",
    "description", "contexts", "frequency", "settings", "evidence", "createdAt", "createdBy",
    "source", "updatedAt", "updatedBy", "supersededById", "correctionOfId", "correctionReason",
    "dataClassification", "retentionClass", "sourceSystem", "sourceTable", "sourceId",
    "migrationRunId", "sourceDigest",
  ],
  spedModifications: [
    "id", "tenantId", "districtId", "schoolId", "learnerId", "planId", "versionId", "name",
    "description", "curriculumImpact", "settings", "evidence", "createdAt", "createdBy", "source",
    "updatedAt", "updatedBy", "supersededById", "correctionOfId", "correctionReason",
    "dataClassification", "retentionClass", "sourceSystem", "sourceTable", "sourceId",
    "migrationRunId", "sourceDigest",
  ],
  spedSupplementaryAids: [
    "id", "tenantId", "districtId", "schoolId", "learnerId", "planId", "versionId", "name",
    "description", "settings", "frequency", "kind", "evidence", "createdAt", "createdBy", "source",
    "updatedAt", "updatedBy", "supersededById", "correctionOfId", "correctionReason",
    "dataClassification", "retentionClass", "sourceSystem", "sourceTable", "sourceId",
    "migrationRunId", "sourceDigest",
  ],
  spedAssistiveTechnology: [
    "id", "tenantId", "districtId", "schoolId", "learnerId", "planId", "versionId", "device",
    "purpose", "kind", "settings", "trainingRequired", "evidence", "createdAt", "createdBy",
    "source", "updatedAt", "updatedBy", "supersededById", "correctionOfId", "correctionReason",
    "dataClassification", "retentionClass", "sourceSystem", "sourceTable", "sourceId",
    "migrationRunId", "sourceDigest",
  ],
  spedServicePrescriptions: [
    "id", "tenantId", "districtId", "schoolId", "learnerId", "planId", "versionId", "serviceType",
    "category", "providerRole", "providerId", "frequencyCount", "frequencyPeriod", "sessionMinutes",
    "location", "groupSize", "startDate", "endDate", "goalIds", "evidence", "createdAt",
    "createdBy", "source", "updatedAt", "updatedBy", "supersededById", "correctionOfId",
    "correctionReason", "dataClassification", "retentionClass", "sourceSystem", "sourceTable",
    "sourceId", "migrationRunId", "sourceDigest",
  ],
  spedAssessmentParticipation: [
    "id", "tenantId", "districtId", "schoolId", "learnerId", "planId", "versionId",
    "assessmentProgram", "participation", "accommodations", "alternateAssessmentRationale",
    "createdAt", "createdBy", "source", "updatedAt", "updatedBy", "supersededById",
    "correctionOfId", "correctionReason", "dataClassification", "retentionClass", "sourceSystem",
    "sourceTable", "sourceId", "migrationRunId", "sourceDigest",
  ],
  spedPlacements: [
    "id", "tenantId", "districtId", "schoolId", "learnerId", "planId", "versionId",
    "placementDescription", "lreStatement", "generalEducationPercent",
    "nonparticipationExplanation", "optionsConsidered", "decidedByMeetingId", "createdAt",
    "createdBy", "source", "updatedAt", "updatedBy", "supersededById", "correctionOfId",
    "correctionReason", "dataClassification", "retentionClass", "sourceSystem", "sourceTable",
    "sourceId", "migrationRunId", "sourceDigest",
  ],
  spedTransitionPlans: [
    "id", "tenantId", "districtId", "schoolId", "learnerId", "planId", "versionId",
    "transitionAssessments", "postsecondaryGoals", "transitionServices", "coursesOfStudy",
    "learnerVoiceText", "learnerVoiceRecordedAt", "agencyInvitations", "ageOfMajorityRequiredBy",
    "ageOfMajorityProvidedAt", "ageOfMajorityNoticeId", "createdAt", "createdBy", "source",
    "updatedAt", "updatedBy", "supersededById", "correctionOfId", "correctionReason",
    "dataClassification", "retentionClass", "sourceSystem", "sourceTable", "sourceId",
    "migrationRunId", "sourceDigest",
  ],
  spedBehaviorSupports: [
    "id", "tenantId", "districtId", "schoolId", "learnerId", "planId", "versionId", "kind",
    "description", "fbaEvidence", "strategies", "crisisPlanReference", "createdAt", "createdBy",
    "source", "updatedAt", "updatedBy", "supersededById", "correctionOfId", "correctionReason",
    "dataClassification", "retentionClass", "sourceSystem", "sourceTable", "sourceId",
    "migrationRunId", "sourceDigest",
  ],
  spedEsyDecisions: [
    "id", "tenantId", "districtId", "schoolId", "learnerId", "planId", "versionId", "eligible",
    "rationale", "regressionEvidence", "services", "decidedByMeetingId", "createdAt", "createdBy",
    "source", "updatedAt", "updatedBy", "supersededById", "correctionOfId", "correctionReason",
    "dataClassification", "retentionClass", "sourceSystem", "sourceTable", "sourceId",
    "migrationRunId", "sourceDigest",
  ],
  spedTransportation: [
    "id", "tenantId", "districtId", "schoolId", "learnerId", "planId", "versionId", "required",
    "kind", "details", "equipmentNeeds", "createdAt", "createdBy", "source", "updatedAt",
    "updatedBy", "supersededById", "correctionOfId", "correctionReason", "dataClassification",
    "retentionClass", "sourceSystem", "sourceTable", "sourceId", "migrationRunId", "sourceDigest",
  ],
  spedSpecialFactors: [
    "id", "tenantId", "districtId", "schoolId", "learnerId", "planId", "versionId",
    "behaviorConsidered", "behaviorAddressedBy", "lepConsidered", "lepAddressedBy",
    "brailleConsidered", "brailleAddressedBy", "communicationConsidered",
    "communicationAddressedBy", "assistiveTechnologyConsidered", "assistiveTechnologyAddressedBy",
    "createdAt", "createdBy", "source", "updatedAt", "updatedBy", "supersededById",
    "correctionOfId", "correctionReason", "dataClassification", "retentionClass", "sourceSystem",
    "sourceTable", "sourceId", "migrationRunId", "sourceDigest",
  ],
} as const satisfies Record<string, readonly string[]>;

/** Structural slice so both `Database` and a transaction handle qualify. */
export interface VersionContentDbLike {
  select: (...args: never[]) => unknown;
}

export interface AssembledVersionContent {
  presentLevels: unknown[];
  goals: unknown[];
  objectives: unknown[];
  measurementPlans: unknown[];
  accommodations: unknown[];
  modifications: unknown[];
  supplementaryAids: unknown[];
  assistiveTechnology: unknown[];
  servicePrescriptions: unknown[];
  assessmentParticipation: unknown[];
  placements: unknown[];
  transitionPlans: unknown[];
  behaviorSupports: unknown[];
  esyDecisions: unknown[];
  transportation: unknown[];
  specialFactors: unknown[];
}

type VersionTable = { versionId: unknown };

type ObjectiveLinks = { skillRefs: unknown; standardRefs: unknown };

function omitEmptyObjectiveLinks({ skillRefs, standardRefs, ...row }: ObjectiveLinks & Record<string, unknown>) {
  return {
    ...row,
    ...(Array.isArray(skillRefs) && skillRefs.length > 0 ? { skillRefs } : {}),
    ...(Array.isArray(standardRefs) && standardRefs.length > 0 ? { standardRefs } : {}),
  };
}

/** `{ column: table.column }` for the frozen hashed columns of one table. */
export function pickColumns(table: object, columns: readonly string[]): Record<string, unknown> {
  const source = table as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const column of columns) {
    if (!(column in source)) throw new Error(`version-content: column ${column} missing from table`);
    out[column] = source[column];
  }
  return out;
}

/** Load every typed child row bound to one version, in a stable order. */
export async function assembleVersionContent(
  db: VersionContentDbLike | Database,
  versionId: string,
): Promise<AssembledVersionContent> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const dbAny = db as any;
  const byVersion = (table: { versionId: unknown }) => eq(table.versionId as never, versionId as never);

  const from = <K extends keyof typeof VERSION_CONTENT_COLUMNS>(key: K, table: VersionTable) =>
    dbAny.select(pickColumns(table, VERSION_CONTENT_COLUMNS[key])).from(table).where(byVersion(table));

  // Look up only the two DB-11 keys in the row JSON so this works before
  // the columns exist as well as after the migration adds them.
  const objectiveRows = dbAny.select({
    ...pickColumns(spedObjectives, VERSION_CONTENT_COLUMNS.spedObjectives),
    skillRefs: sql`to_jsonb(${spedObjectives}) -> 'skill_refs'`,
    standardRefs: sql`to_jsonb(${spedObjectives}) -> 'standard_refs'`,
  }).from(spedObjectives).where(byVersion(spedObjectives)).orderBy(asc(spedObjectives.sequence));

  const [
    presentLevels,
    goals,
    objectives,
    measurementPlans,
    accommodations,
    modifications,
    supplementaryAids,
    assistiveTechnology,
    servicePrescriptions,
    assessmentParticipation,
    placements,
    transitionPlans,
    behaviorSupports,
    esyDecisions,
    transportation,
    specialFactors,
  ] = await Promise.all([
    from("spedPresentLevels", spedPresentLevels).orderBy(asc(spedPresentLevels.area)),
    from("spedGoals", spedGoals).orderBy(asc(spedGoals.createdAt)),
    objectiveRows,
    from("spedMeasurementPlans", spedMeasurementPlans).orderBy(asc(spedMeasurementPlans.createdAt)),
    from("spedAccommodations", spedAccommodations).orderBy(asc(spedAccommodations.createdAt)),
    from("spedModifications", spedModifications).orderBy(asc(spedModifications.createdAt)),
    from("spedSupplementaryAids", spedSupplementaryAids).orderBy(asc(spedSupplementaryAids.createdAt)),
    from("spedAssistiveTechnology", spedAssistiveTechnology).orderBy(asc(spedAssistiveTechnology.createdAt)),
    from("spedServicePrescriptions", spedServicePrescriptions).orderBy(asc(spedServicePrescriptions.createdAt)),
    from("spedAssessmentParticipation", spedAssessmentParticipation).orderBy(asc(spedAssessmentParticipation.createdAt)),
    from("spedPlacements", spedPlacements).orderBy(asc(spedPlacements.createdAt)),
    from("spedTransitionPlans", spedTransitionPlans).orderBy(asc(spedTransitionPlans.createdAt)),
    from("spedBehaviorSupports", spedBehaviorSupports).orderBy(asc(spedBehaviorSupports.createdAt)),
    from("spedEsyDecisions", spedEsyDecisions).orderBy(asc(spedEsyDecisions.createdAt)),
    from("spedTransportation", spedTransportation).orderBy(asc(spedTransportation.createdAt)),
    from("spedSpecialFactors", spedSpecialFactors).orderBy(asc(spedSpecialFactors.createdAt)),
  ]);

  return {
    presentLevels,
    goals,
    objectives: objectives.map(omitEmptyObjectiveLinks),
    measurementPlans,
    accommodations,
    modifications,
    supplementaryAids,
    assistiveTechnology,
    servicePrescriptions,
    assessmentParticipation,
    placements,
    transitionPlans,
    behaviorSupports,
    esyDecisions,
    transportation,
    specialFactors,
  };
}

/** Recompute and return the content hash for a version's current typed rows. */
export async function computeVersionContentHash(
  db: VersionContentDbLike | Database,
  versionId: string,
): Promise<string> {
  const content = await assembleVersionContent(db, versionId);
  return contentHashOf(content);
}
