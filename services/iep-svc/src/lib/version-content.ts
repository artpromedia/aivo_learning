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
import { asc, eq } from "drizzle-orm";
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

/** Load every typed child row bound to one version, in a stable order. */
export async function assembleVersionContent(
  db: VersionContentDbLike | Database,
  versionId: string,
): Promise<AssembledVersionContent> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const dbAny = db as any;
  const byVersion = (table: { versionId: unknown }) => eq(table.versionId as never, versionId as never);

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
    dbAny.select().from(spedPresentLevels).where(byVersion(spedPresentLevels)).orderBy(asc(spedPresentLevels.area)),
    dbAny.select().from(spedGoals).where(byVersion(spedGoals)).orderBy(asc(spedGoals.createdAt)),
    dbAny.select().from(spedObjectives).where(byVersion(spedObjectives)).orderBy(asc(spedObjectives.sequence)),
    dbAny.select().from(spedMeasurementPlans).where(byVersion(spedMeasurementPlans)).orderBy(asc(spedMeasurementPlans.createdAt)),
    dbAny.select().from(spedAccommodations).where(byVersion(spedAccommodations)).orderBy(asc(spedAccommodations.createdAt)),
    dbAny.select().from(spedModifications).where(byVersion(spedModifications)).orderBy(asc(spedModifications.createdAt)),
    dbAny.select().from(spedSupplementaryAids).where(byVersion(spedSupplementaryAids)).orderBy(asc(spedSupplementaryAids.createdAt)),
    dbAny.select().from(spedAssistiveTechnology).where(byVersion(spedAssistiveTechnology)).orderBy(asc(spedAssistiveTechnology.createdAt)),
    dbAny.select().from(spedServicePrescriptions).where(byVersion(spedServicePrescriptions)).orderBy(asc(spedServicePrescriptions.createdAt)),
    dbAny.select().from(spedAssessmentParticipation).where(byVersion(spedAssessmentParticipation)).orderBy(asc(spedAssessmentParticipation.createdAt)),
    dbAny.select().from(spedPlacements).where(byVersion(spedPlacements)).orderBy(asc(spedPlacements.createdAt)),
    dbAny.select().from(spedTransitionPlans).where(byVersion(spedTransitionPlans)).orderBy(asc(spedTransitionPlans.createdAt)),
    dbAny.select().from(spedBehaviorSupports).where(byVersion(spedBehaviorSupports)).orderBy(asc(spedBehaviorSupports.createdAt)),
    dbAny.select().from(spedEsyDecisions).where(byVersion(spedEsyDecisions)).orderBy(asc(spedEsyDecisions.createdAt)),
    dbAny.select().from(spedTransportation).where(byVersion(spedTransportation)).orderBy(asc(spedTransportation.createdAt)),
    dbAny.select().from(spedSpecialFactors).where(byVersion(spedSpecialFactors)).orderBy(asc(spedSpecialFactors.createdAt)),
  ]);

  return {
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
