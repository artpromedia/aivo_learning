/**
 * Amendment-version construction: copy-forward + typed patch application.
 *
 * `sped_iep_versions` carries no content column — every version's legal
 * content is the set of typed child rows bound to its `version_id`
 * (`lib/version-content.ts`). An amendment therefore needs its OWN full set
 * of child rows, not a diff: this module copies every base-version row
 * forward onto the new (draft) amendment version with FRESH ids (each
 * version's rows are distinct legal-record rows; the base version's rows
 * are never mutated or reparented), then applies the recommendation's
 * validated `IepPatch[]` on top of the copies.
 *
 * Patches carry ids from the BASE version (that is what a recommendation
 * was computed against) — `CopyResult`'s id maps translate every
 * patch-embedded id to its copy on the new version before any mutation.
 * `from` values are checked against the COPY (identical to the base row at
 * copy time) so a stale patch — the referenced content changed since the
 * recommendation was drafted — fails loudly instead of silently overwriting.
 *
 * An unrecognized patch `kind` throws `UnknownPatchKindError` — the closed
 * union in `@aivo/iep-contracts` is exhaustively handled below; anything
 * else is a defect, never a silent no-op.
 */
import { eq, getTableName } from "drizzle-orm";
import { spedIepPlans, spedAccommodations, spedAssessmentParticipation, spedAssistiveTechnology, spedBehaviorSupports, spedEsyDecisions, spedGoals, spedIepVersions, spedMeasurementPlans, spedModifications, spedObjectives, spedPlacements, spedPresentLevels, spedServicePrescriptions, spedSpecialFactors, spedSupplementaryAids, spedTransitionPlans, spedTransportation } from "@aivo/db";
import type { IepPatch } from "@aivo/iep-contracts";
import { VERSION_COPY_SOURCE } from "./version-lineage.js";

export class StalePatchError extends Error {
  constructor(message: string) {
    super(message);
  }
}

export class UnknownPatchKindError extends Error {
  constructor(kind: string) {
    super(`unknown patch kind: ${kind}`);
  }
}

export interface AmendmentScope {
  tenantId: string;
  districtId: string;
  schoolId: string;
  learnerId: string;
  planId: string;
  /**
   * `source` stamped on the copied rows. Defaults to `applied_recommendation`
   * (an amendment); a draft opened from a migrated record passes `human_entry`.
   */
  recordSource?: string;
}

export interface CopyResult {
  goalIdMap: Map<string, string>;
  objectiveIdMap: Map<string, string>;
  measurementPlanIdMap: Map<string, string>;
  presentLevelIdMap: Map<string, string>;
  accommodationIdMap: Map<string, string>;
  modificationIdMap: Map<string, string>;
  supplementaryAidIdMap: Map<string, string>;
  assistiveTechnologyIdMap: Map<string, string>;
  servicePrescriptionIdMap: Map<string, string>;
  assessmentParticipationIdMap: Map<string, string>;
  transitionPlanIdMap: Map<string, string>;
  behaviorSupportIdMap: Map<string, string>;
  esyDecisionIdMap: Map<string, string>;
  transportationIdMap: Map<string, string>;
}

/**
 * Structural slice so BOTH `Database` and a `db.transaction(async (tx) =>
 * …)` handle qualify — the two nominal drizzle types are not directly
 * assignable to each other, but every method this module calls exists on
 * both. Mirrors `lib/outbox.ts#OutboxTxLike` / `lib/version-content.ts#VersionContentDbLike`.
 */
export interface AmendmentDbLike {
  select: (...args: never[]) => unknown;
  insert: (...args: never[]) => unknown;
  update: (...args: never[]) => unknown;
  delete: (...args: never[]) => unknown;
}
type Tx = AmendmentDbLike;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyTable = any;

async function copyRows(
  tx: Tx,
  table: AnyTable,
  baseVersionId: string,
  newVersionId: string,
  scope: AmendmentScope,
  actorId: string,
  transform?: (row: Record<string, unknown>) => Record<string, unknown>,
): Promise<Map<string, string>> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const dbAny = tx as any;
  const rows: Record<string, unknown>[] = await dbAny.select().from(table).where(eq(table.versionId, baseVersionId));
  const map = new Map<string, string>();
  for (const row of rows) {
    const newId = crypto.randomUUID();
    map.set(row.id as string, newId);
    const {
      id: _id,
      versionId: _versionId,
      createdAt: _createdAt,
      updatedAt: _updatedAt,
      createdBy: _createdBy,
      updatedBy: _updatedBy,
      tenantId: _tenantId,
      districtId: _districtId,
      schoolId: _schoolId,
      learnerId: _learnerId,
      planId: _planId,
      sourceSystem: _sourceSystem,
      sourceTable: _sourceTable,
      sourceId: _sourceId,
      migrationRunId: _migrationRunId,
      sourceDigest: _sourceDigest,
      ...rest
    } = row;
    const values = {
      id: newId,
      tenantId: scope.tenantId,
      districtId: scope.districtId,
      schoolId: scope.schoolId,
      learnerId: scope.learnerId,
      planId: scope.planId,
      versionId: newVersionId,
      ...rest,
      ...(transform ? transform(row) : {}),
      createdBy: actorId,
      source: scope.recordSource ?? "applied_recommendation",
      // Explicit copy lineage: which row of the base version this row
      // continues. Duties, objectives and comparable measurement history
      // follow a subject across versions through this stamp
      // (`lib/version-lineage.ts`); the base row itself is never touched.
      sourceSystem: VERSION_COPY_SOURCE,
      sourceTable: getTableName(table),
      sourceId: row.id as string,
    };
    await dbAny.insert(table).values(values);
  }
  return map;
}

/**
 * Copy every typed child row from `baseVersionId` onto `newVersionId`.
 * Cross-referencing tables (objectives/measurement-plans -> goals) are
 * copied in dependency order so their `goal_id` FK can be remapped.
 */
export async function copyVersionContentForward(
  tx: Tx,
  scope: AmendmentScope,
  baseVersionId: string,
  newVersionId: string,
  actorId: string,
): Promise<CopyResult> {
  const goalIdMap = await copyRows(tx, spedGoals, baseVersionId, newVersionId, scope, actorId, () => ({
    // measurementPlanId is fixed up once measurement plans are copied below.
    measurementPlanId: null,
  }));

  const presentLevelIdMap = await copyRows(tx, spedPresentLevels, baseVersionId, newVersionId, scope, actorId);

  const objectiveIdMap = await copyRows(tx, spedObjectives, baseVersionId, newVersionId, scope, actorId, (row) => ({
    goalId: goalIdMap.get(row.goalId as string) ?? (row.goalId as string),
  }));

  // A measurement plan scoped to an objective must follow that objective to
  // its copy: left pointing at the base version's objective id, the amended
  // version's plan would measure an objective that is not on the version.
  const measurementPlanIdMap = await copyRows(tx, spedMeasurementPlans, baseVersionId, newVersionId, scope, actorId, (row) => ({
    goalId: goalIdMap.get(row.goalId as string) ?? (row.goalId as string),
    objectiveId: row.objectiveId ? (objectiveIdMap.get(row.objectiveId as string) ?? null) : null,
  }));

  // Fix up each copied goal's measurementPlanId to point at its own copy.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const dbAny = tx as any;
  for (const [oldGoalId, newGoalId] of goalIdMap) {
    const [baseGoal] = await dbAny.select({ measurementPlanId: spedGoals.measurementPlanId }).from(spedGoals).where(eq(spedGoals.id, oldGoalId));
    const newPlanId = baseGoal?.measurementPlanId ? measurementPlanIdMap.get(baseGoal.measurementPlanId as string) : null;
    if (newPlanId) {
      await dbAny.update(spedGoals).set({ measurementPlanId: newPlanId }).where(eq(spedGoals.id, newGoalId));
    }
  }

  const accommodationIdMap = await copyRows(tx, spedAccommodations, baseVersionId, newVersionId, scope, actorId);
  const modificationIdMap = await copyRows(tx, spedModifications, baseVersionId, newVersionId, scope, actorId);
  const supplementaryAidIdMap = await copyRows(tx, spedSupplementaryAids, baseVersionId, newVersionId, scope, actorId);
  const assistiveTechnologyIdMap = await copyRows(tx, spedAssistiveTechnology, baseVersionId, newVersionId, scope, actorId);
  const servicePrescriptionIdMap = await copyRows(tx, spedServicePrescriptions, baseVersionId, newVersionId, scope, actorId);
  const assessmentParticipationIdMap = await copyRows(tx, spedAssessmentParticipation, baseVersionId, newVersionId, scope, actorId);
  await copyRows(tx, spedPlacements, baseVersionId, newVersionId, scope, actorId);
  const transitionPlanIdMap = await copyRows(tx, spedTransitionPlans, baseVersionId, newVersionId, scope, actorId);
  const behaviorSupportIdMap = await copyRows(tx, spedBehaviorSupports, baseVersionId, newVersionId, scope, actorId);
  const esyDecisionIdMap = await copyRows(tx, spedEsyDecisions, baseVersionId, newVersionId, scope, actorId);
  const transportationIdMap = await copyRows(tx, spedTransportation, baseVersionId, newVersionId, scope, actorId);
  await copyRows(tx, spedSpecialFactors, baseVersionId, newVersionId, scope, actorId);

  return {
    goalIdMap,
    objectiveIdMap,
    measurementPlanIdMap,
    presentLevelIdMap,
    accommodationIdMap,
    modificationIdMap,
    supplementaryAidIdMap,
    assistiveTechnologyIdMap,
    servicePrescriptionIdMap,
    assessmentParticipationIdMap,
    transitionPlanIdMap,
    behaviorSupportIdMap,
    esyDecisionIdMap,
    transportationIdMap,
  };
}

/**
 * Contract -> column mapping for an accommodation. The contract field is
 * `context`; the column is `contexts`. Spread straight into the insert, the
 * unknown key was dropped and every amended accommodation was stored with
 * NO context (instruction / assessment / environment …) at all.
 */
function accommodationColumns<T extends object>(draft: T): Omit<T, "context"> & { contexts?: unknown } {
  const { context, ...rest } = draft as T & { context?: unknown };
  return context === undefined ? rest : { ...rest, contexts: context };
}

function mapped(map: Map<string, string>, oldId: string): string {
  const next = map.get(oldId);
  if (!next) throw new StalePatchError(`referenced id ${oldId} was not present on the base version's copy`);
  return next;
}

/** Apply one validated `IepPatch` against the freshly copied rows. Throws on staleness or an unknown kind. */
export async function applyPatch(
  tx: Tx,
  scope: AmendmentScope,
  newVersionId: string,
  copy: CopyResult,
  patch: IepPatch,
  actorId: string,
  approvedAt: Date,
): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const dbAny = tx as any;
  const base = { tenantId: scope.tenantId, districtId: scope.districtId, schoolId: scope.schoolId, learnerId: scope.learnerId, planId: scope.planId, versionId: newVersionId, createdBy: actorId, source: "applied_recommendation" as const };

  switch (patch.kind) {
    case "add_goal": {
      const [plan] = await dbAny.select({ planType: spedIepPlans.planType }).from(spedIepPlans).where(eq(spedIepPlans.id, scope.planId)).limit(1);
      if (plan?.planType === "section_504") throw new Error("no_goals_on_504_plan: a Section 504 plan carries accommodations, not annual goals (D9)");
      await dbAny.insert(spedGoals).values({ id: crypto.randomUUID(), ...base, ...patch.goal });
      return;
    }
    case "retire_goal": {
      const goalId = mapped(copy.goalIdMap, patch.goalId);
      const [row] = await dbAny.select({ statement: spedGoals.statement }).from(spedGoals).where(eq(spedGoals.id, goalId));
      if (!row || row.statement !== patch.from.statement) throw new StalePatchError(`retire_goal: goal ${patch.goalId} no longer matches its recommended base statement`);
      await dbAny.delete(spedObjectives).where(eq(spedObjectives.goalId, goalId));
      await dbAny.delete(spedMeasurementPlans).where(eq(spedMeasurementPlans.goalId, goalId));
      await dbAny.delete(spedGoals).where(eq(spedGoals.id, goalId));
      return;
    }
    case "update_goal_target": {
      const goalId = mapped(copy.goalIdMap, patch.goalId);
      const [row] = await dbAny.select({ targetStatement: spedGoals.targetStatement }).from(spedGoals).where(eq(spedGoals.id, goalId));
      if (!row || row.targetStatement !== patch.from.targetStatement) throw new StalePatchError(`update_goal_target: goal ${patch.goalId} target no longer matches`);
      await dbAny.update(spedGoals).set({ targetStatement: patch.to.targetStatement, updatedBy: actorId, updatedAt: new Date() }).where(eq(spedGoals.id, goalId));
      return;
    }
    case "update_goal_statement": {
      const goalId = mapped(copy.goalIdMap, patch.goalId);
      const [row] = await dbAny.select({ statement: spedGoals.statement }).from(spedGoals).where(eq(spedGoals.id, goalId));
      if (!row || row.statement !== patch.from.statement) throw new StalePatchError(`update_goal_statement: goal ${patch.goalId} statement no longer matches`);
      await dbAny.update(spedGoals).set({ statement: patch.to.statement, updatedBy: actorId, updatedAt: new Date() }).where(eq(spedGoals.id, goalId));
      return;
    }
    case "update_measurement_plan": {
      const goalId = mapped(copy.goalIdMap, patch.goalId);
      const measurementPlanId = mapped(copy.measurementPlanIdMap, patch.measurementPlanId);
      const [current] = await dbAny.select({ planVersion: spedMeasurementPlans.planVersion }).from(spedMeasurementPlans).where(eq(spedMeasurementPlans.id, measurementPlanId));
      if (!current || current.planVersion !== patch.from.planVersion) throw new StalePatchError(`update_measurement_plan: plan ${patch.measurementPlanId} version no longer matches`);
      const newPlanId = crypto.randomUUID();
      await dbAny.insert(spedMeasurementPlans).values({
        id: newPlanId,
        ...base,
        goalId,
        planVersion: current.planVersion + 1,
        ...patch.to,
        approvedByTeamAt: approvedAt,
      });
      await dbAny.update(spedGoals).set({ measurementPlanId: newPlanId }).where(eq(spedGoals.id, goalId));
      return;
    }
    case "update_present_level": {
      const presentLevelId = mapped(copy.presentLevelIdMap, patch.presentLevelId);
      const [row] = await dbAny.select({ narrative: spedPresentLevels.narrative }).from(spedPresentLevels).where(eq(spedPresentLevels.id, presentLevelId));
      if (!row || row.narrative !== patch.from.narrative) throw new StalePatchError(`update_present_level: ${patch.presentLevelId} no longer matches`);
      await dbAny.update(spedPresentLevels).set({ narrative: patch.to.narrative, updatedBy: actorId, updatedAt: new Date() }).where(eq(spedPresentLevels.id, presentLevelId));
      return;
    }
    case "add_accommodation": {
      await dbAny.insert(spedAccommodations).values({ id: crypto.randomUUID(), ...base, ...accommodationColumns(patch.accommodation) });
      return;
    }
    case "remove_accommodation": {
      const id = mapped(copy.accommodationIdMap, patch.accommodationId);
      const [row] = await dbAny.select({ name: spedAccommodations.name }).from(spedAccommodations).where(eq(spedAccommodations.id, id));
      if (!row || row.name !== patch.from.name) throw new StalePatchError(`remove_accommodation: ${patch.accommodationId} no longer matches`);
      await dbAny.delete(spedAccommodations).where(eq(spedAccommodations.id, id));
      return;
    }
    case "update_accommodation": {
      const id = mapped(copy.accommodationIdMap, patch.accommodationId);
      const [row] = await dbAny.select({ name: spedAccommodations.name, description: spedAccommodations.description }).from(spedAccommodations).where(eq(spedAccommodations.id, id));
      if (!row || row.name !== patch.from.name || row.description !== patch.from.description) throw new StalePatchError(`update_accommodation: ${patch.accommodationId} no longer matches`);
      await dbAny.update(spedAccommodations).set({ ...accommodationColumns(patch.to), updatedBy: actorId, updatedAt: new Date() }).where(eq(spedAccommodations.id, id));
      return;
    }
    case "add_modification": {
      await dbAny.insert(spedModifications).values({ id: crypto.randomUUID(), ...base, ...patch.modification });
      return;
    }
    case "remove_modification": {
      const id = mapped(copy.modificationIdMap, patch.modificationId);
      const [row] = await dbAny.select({ name: spedModifications.name }).from(spedModifications).where(eq(spedModifications.id, id));
      if (!row || row.name !== patch.from.name) throw new StalePatchError(`remove_modification: ${patch.modificationId} no longer matches`);
      await dbAny.delete(spedModifications).where(eq(spedModifications.id, id));
      return;
    }
    case "add_supplementary_aid": {
      await dbAny.insert(spedSupplementaryAids).values({ id: crypto.randomUUID(), ...base, ...patch.supplementaryAid });
      return;
    }
    case "remove_supplementary_aid": {
      const id = mapped(copy.supplementaryAidIdMap, patch.supplementaryAidId);
      const [row] = await dbAny.select({ name: spedSupplementaryAids.name }).from(spedSupplementaryAids).where(eq(spedSupplementaryAids.id, id));
      if (!row || row.name !== patch.from.name) throw new StalePatchError(`remove_supplementary_aid: ${patch.supplementaryAidId} no longer matches`);
      await dbAny.delete(spedSupplementaryAids).where(eq(spedSupplementaryAids.id, id));
      return;
    }
    case "add_assistive_technology": {
      await dbAny.insert(spedAssistiveTechnology).values({ id: crypto.randomUUID(), ...base, ...patch.assistiveTechnology });
      return;
    }
    case "remove_assistive_technology": {
      const id = mapped(copy.assistiveTechnologyIdMap, patch.assistiveTechnologyId);
      const [row] = await dbAny.select({ device: spedAssistiveTechnology.device }).from(spedAssistiveTechnology).where(eq(spedAssistiveTechnology.id, id));
      if (!row || row.device !== patch.from.device) throw new StalePatchError(`remove_assistive_technology: ${patch.assistiveTechnologyId} no longer matches`);
      await dbAny.delete(spedAssistiveTechnology).where(eq(spedAssistiveTechnology.id, id));
      return;
    }
    case "add_service_prescription": {
      await dbAny.insert(spedServicePrescriptions).values({ id: crypto.randomUUID(), ...base, ...patch.prescription });
      return;
    }
    case "update_service_prescription": {
      const id = mapped(copy.servicePrescriptionIdMap, patch.servicePrescriptionId);
      const [row] = await dbAny.select({ frequencyCount: spedServicePrescriptions.frequencyCount, frequencyPeriod: spedServicePrescriptions.frequencyPeriod, sessionMinutes: spedServicePrescriptions.sessionMinutes }).from(spedServicePrescriptions).where(eq(spedServicePrescriptions.id, id));
      if (!row || row.frequencyCount !== patch.from.frequency.count || row.frequencyPeriod !== patch.from.frequency.period || row.sessionMinutes !== patch.from.sessionMinutes) {
        throw new StalePatchError(`update_service_prescription: ${patch.servicePrescriptionId} no longer matches`);
      }
      await dbAny
        .update(spedServicePrescriptions)
        .set({
          frequencyCount: patch.to.frequency.count,
          frequencyPeriod: patch.to.frequency.period,
          sessionMinutes: patch.to.sessionMinutes,
          ...(patch.to.location ? { location: patch.to.location } : {}),
          ...(patch.to.groupSize ? { groupSize: patch.to.groupSize } : {}),
          updatedBy: actorId,
          updatedAt: new Date(),
        })
        .where(eq(spedServicePrescriptions.id, id));
      return;
    }
    case "end_service_prescription": {
      const id = mapped(copy.servicePrescriptionIdMap, patch.servicePrescriptionId);
      const [row] = await dbAny.select({ endDate: spedServicePrescriptions.endDate }).from(spedServicePrescriptions).where(eq(spedServicePrescriptions.id, id));
      if (!row || row.endDate !== patch.from.endDate) throw new StalePatchError(`end_service_prescription: ${patch.servicePrescriptionId} no longer matches`);
      await dbAny.update(spedServicePrescriptions).set({ endDate: patch.to.endDate, updatedBy: actorId, updatedAt: new Date() }).where(eq(spedServicePrescriptions.id, id));
      return;
    }
    case "update_assessment_participation": {
      const id = mapped(copy.assessmentParticipationIdMap, patch.assessmentParticipationId);
      const [row] = await dbAny.select({ participation: spedAssessmentParticipation.participation }).from(spedAssessmentParticipation).where(eq(spedAssessmentParticipation.id, id));
      if (!row || row.participation !== patch.from.participation) throw new StalePatchError(`update_assessment_participation: ${patch.assessmentParticipationId} no longer matches`);
      await dbAny.update(spedAssessmentParticipation).set({ ...patch.to, updatedBy: actorId, updatedAt: new Date() }).where(eq(spedAssessmentParticipation.id, id));
      return;
    }
    case "update_transition_plan": {
      const id = mapped(copy.transitionPlanIdMap, patch.transitionPlanId);
      const [row] = await dbAny.select({ postsecondaryGoals: spedTransitionPlans.postsecondaryGoals }).from(spedTransitionPlans).where(eq(spedTransitionPlans.id, id));
      if (!row || JSON.stringify(row.postsecondaryGoals) !== JSON.stringify(patch.from.postsecondaryGoals)) {
        throw new StalePatchError(`update_transition_plan: ${patch.transitionPlanId} no longer matches`);
      }
      await dbAny.update(spedTransitionPlans).set({ ...patch.to, updatedBy: actorId, updatedAt: new Date() }).where(eq(spedTransitionPlans.id, id));
      return;
    }
    case "update_behavior_support": {
      const id = mapped(copy.behaviorSupportIdMap, patch.behaviorSupportId);
      const [row] = await dbAny.select({ description: spedBehaviorSupports.description }).from(spedBehaviorSupports).where(eq(spedBehaviorSupports.id, id));
      if (!row || row.description !== patch.from.description) throw new StalePatchError(`update_behavior_support: ${patch.behaviorSupportId} no longer matches`);
      await dbAny.update(spedBehaviorSupports).set({ ...patch.to, updatedBy: actorId, updatedAt: new Date() }).where(eq(spedBehaviorSupports.id, id));
      return;
    }
    case "update_esy_decision": {
      const id = mapped(copy.esyDecisionIdMap, patch.esyDecisionId);
      const [row] = await dbAny.select({ eligible: spedEsyDecisions.eligible }).from(spedEsyDecisions).where(eq(spedEsyDecisions.id, id));
      if (!row || row.eligible !== patch.from.eligible) throw new StalePatchError(`update_esy_decision: ${patch.esyDecisionId} no longer matches`);
      await dbAny.update(spedEsyDecisions).set({ ...patch.to, updatedBy: actorId, updatedAt: new Date() }).where(eq(spedEsyDecisions.id, id));
      return;
    }
    case "set_effective_start": {
      // The amended version carries the base version's window (copied at
      // create). The new start may not precede the base version's start (no
      // retroactive amendment) and may not fall after its end.
      const [row] = await dbAny.select({ effectiveStart: spedIepVersions.effectiveStart, effectiveEnd: spedIepVersions.effectiveEnd }).from(spedIepVersions).where(eq(spedIepVersions.id, newVersionId));
      if (!row || (row.effectiveStart ?? null) !== (patch.from.effectiveStart ?? null)) throw new StalePatchError("set_effective_start: the base version's start date no longer matches");
      if (row.effectiveStart && patch.to.effectiveStart < row.effectiveStart) throw new StalePatchError("set_effective_start: an amendment cannot take effect before the plan it amends");
      if (row.effectiveEnd && patch.to.effectiveStart > row.effectiveEnd) throw new StalePatchError("set_effective_start: the start date falls after the plan's end date");
      await dbAny.update(spedIepVersions).set({ effectiveStart: patch.to.effectiveStart }).where(eq(spedIepVersions.id, newVersionId));
      return;
    }
    case "update_transportation": {
      const id = mapped(copy.transportationIdMap, patch.transportationId);
      const [row] = await dbAny.select({ required: spedTransportation.required }).from(spedTransportation).where(eq(spedTransportation.id, id));
      if (!row || row.required !== patch.from.required) throw new StalePatchError(`update_transportation: ${patch.transportationId} no longer matches`);
      await dbAny.update(spedTransportation).set({ ...patch.to, updatedBy: actorId, updatedAt: new Date() }).where(eq(spedTransportation.id, id));
      return;
    }
    default: {
      // Exhaustiveness guard: every IEP_PATCH_KINDS member is handled above.
      throw new UnknownPatchKindError((patch as { kind: string }).kind);
    }
  }
}

/** Apply every patch in order; the FIRST failure aborts (caller rolls back the transaction). */
export async function applyPatches(
  tx: Tx,
  scope: AmendmentScope,
  newVersionId: string,
  copy: CopyResult,
  patches: readonly IepPatch[],
  actorId: string,
  approvedAt: Date,
): Promise<void> {
  for (const patch of patches) {
    await applyPatch(tx, scope, newVersionId, copy, patch, actorId, approvedAt);
  }
}
