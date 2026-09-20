/**
 * Shared evidence -> goal-observation ingestion core.
 *
 * Used by BOTH the direct `POST /api/iep/observations` route and the
 * internal event consumer (`workers/consumers.ts`) so linkage/idempotency/
 * unlinked-task behavior is identical regardless of entry point. See
 * `routes/observations.ts` module doc for the two schema-driven design
 * notes this implementation follows (no nullable "unlinked observation"
 * row; multi-goal source-event-id suffixing).
 */
import { and, eq } from "drizzle-orm";
import {
  spedGoalObservations,
  spedGoals,
  spedIepPlans,
  spedMeasurementPlans,
  spedTasks,
  type Database,
} from "@aivo/db";
import { EVENTS } from "@aivo/events";
import type { IepGoal, IepGoalMeasurementPlan } from "@aivo/iep-contracts";
import { resolveGoalLinks, type IncomingEvidence } from "../domain/progress/linkage.js";
import { enqueueOutboxEvent } from "./outbox.js";

export interface EvidenceInput {
  tenantId: string;
  learnerId: string;
  planId?: string;
  goalId?: string;
  objectiveId?: string;
  skillRefs?: { skillGraphId: string; skillId: string }[];
  sourceKind: string;
  instrument: string;
  observerId?: string;
  observerRole: string;
  setting: string;
  channel: "independent" | "supported";
  supportDetail?: string;
  accessBarriers?: string[];
  /**
   * Absent = the source reported NO measurement: persisted as an explicit
   * unknown (NULL value_raw), never a fabricated 0 — a measured zero and
   * "not reported" must stay distinguishable in the legal record. The
   * direct human route keeps `value` required in its body schema.
   */
  value?: { raw: number; numerator?: number; denominator?: number };
  normalizedValue?: number;
  quality: "high" | "medium" | "low";
  observedAt: string;
  evidenceArtifact?: unknown;
  sourceEventId: string;
  /**
   * The human actor's uuid (`created_by`). ABSENT for system-produced
   * consumer rows: `created_by` is a uuid column that is null only for
   * system rows (schema doc), and `recordSource` carries the provenance —
   * a fake "system:*" string is not a uuid and would fail every insert.
   */
  actorId?: string;
  /** contracts RECORD_SOURCES member — "human_entry" for a direct API call, "integration_sync" for a durable consumer. */
  recordSource: "human_entry" | "integration_sync" | "system";
  correlationId?: string;
}

export type EvidenceIngestionResult =
  | { linked: true; observations: unknown[] }
  | { linked: false; reason: string; taskId: string | null; observationId: string | null };

async function loadActivePlanGoals(db: Database, tenantId: string, learnerId: string, planId?: string) {
  const [plan] = planId
    ? await db.select().from(spedIepPlans).where(and(eq(spedIepPlans.id, planId), eq(spedIepPlans.tenantId, tenantId)))
    : await db
        .select()
        .from(spedIepPlans)
        .where(and(eq(spedIepPlans.tenantId, tenantId), eq(spedIepPlans.learnerId, learnerId), eq(spedIepPlans.lifecycleState, "active")));
  if (!plan || !plan.activeVersionId) {
    return { plan: plan ?? null, goals: [] as IepGoal[], activePlansByGoal: new Map<string, IepGoalMeasurementPlan>() };
  }

  const goalRows = await db.select().from(spedGoals).where(eq(spedGoals.versionId, plan.activeVersionId));
  const activePlansByGoal = new Map<string, IepGoalMeasurementPlan>();
  const measurementPlanIds = goalRows.map((g) => g.measurementPlanId).filter((id): id is string => !!id);
  if (measurementPlanIds.length > 0) {
    const measurementPlanRows = await db.select().from(spedMeasurementPlans).where(eq(spedMeasurementPlans.tenantId, tenantId));
    const byId = new Map(measurementPlanRows.map((mp) => [mp.id, mp]));
    for (const g of goalRows) {
      if (!g.measurementPlanId) continue;
      const mp = byId.get(g.measurementPlanId);
      if (mp) activePlansByGoal.set(g.id, mp as unknown as IepGoalMeasurementPlan);
    }
  }
  return { plan, goals: goalRows as unknown as IepGoal[], activePlansByGoal };
}

/**
 * Resolve linkage and persist: either one `sped_goal_observations` row per
 * matched goal, or (no match) a LITERAL `sped_goal_observations` row with
 * null goal/measurement-plan/version links (the observed evidence itself is
 * still real and worth keeping — only the goal binding is missing) plus a
 * `sped_tasks` unlinked-evidence-assignment row so a human can resolve it
 * (`PATCH /api/iep/observations/:id/assign-goal`). Never guesses which goal
 * — see linkage.ts. The null-link row can never enter progress computation
 * (`domain/progress/compute.ts` filters on an exact `measurementPlanId`
 * match, and `null` never equals a uuid).
 */
export async function ingestEvidence(db: Database, input: EvidenceInput): Promise<EvidenceIngestionResult> {
  const { plan, goals, activePlansByGoal } = await loadActivePlanGoals(db, input.tenantId, input.learnerId, input.planId);
  if (!plan) {
    return { linked: false, reason: "no_active_plan", taskId: null, observationId: null };
  }

  const evidence: IncomingEvidence = {
    sourceEventId: input.sourceEventId,
    skillRefs: input.skillRefs ?? [],
    explicitGoalId: input.goalId,
    explicitObjectiveId: input.objectiveId,
  };
  const resolution = resolveGoalLinks(evidence, goals, activePlansByGoal);

  if (resolution.outcome === "unlinked") {
    const [observationRow] = await db
      .insert(spedGoalObservations)
      .values({
        tenantId: input.tenantId,
        districtId: plan.districtId,
        schoolId: plan.schoolId,
        learnerId: input.learnerId,
        planId: plan.id,
        versionId: plan.activeVersionId ?? undefined,
        // goalId / measurementPlanId / measurementPlanVersion stay null —
        // this is the literal unlinked-evidence row.
        sourceKind: input.sourceKind,
        instrument: input.instrument,
        skillRefs: input.skillRefs ?? [],
        observerId: input.observerId,
        observerRole: input.observerRole,
        setting: input.setting,
        channel: input.channel,
        supportDetail: input.supportDetail,
        accessBarriers: input.accessBarriers ?? [],
        valueRaw: input.value?.raw,
        valueNumerator: input.value?.numerator,
        valueDenominator: input.value?.denominator,
        normalizedValue: input.normalizedValue,
        quality: input.quality,
        observedAt: new Date(input.observedAt),
        evidenceArtifact: input.evidenceArtifact,
        sourceEventId: input.sourceEventId,
        createdBy: input.actorId,
        source: input.recordSource,
      })
      .onConflictDoNothing({ target: [spedGoalObservations.tenantId, spedGoalObservations.sourceEventId] })
      .returning({ id: spedGoalObservations.id });

    const dedupeKey = `unlinked-evidence:${input.tenantId}:${input.sourceEventId}`;
    const [task] = await db
      .insert(spedTasks)
      .values({
        tenantId: input.tenantId,
        districtId: plan.districtId,
        schoolId: plan.schoolId,
        learnerId: input.learnerId,
        planId: plan.id,
        kind: "unlinked_evidence_assignment",
        title: `Unlinked evidence needs a goal (${input.sourceKind})`,
        description: `Observation source event ${input.sourceEventId} did not resolve to any goal (${resolution.reason}). Assign it to a goal or discard.`,
        deepLink: `/iep/plans/${plan.id}/observations/unlinked/${encodeURIComponent(input.sourceEventId)}`,
        assigneeRole: "case_manager",
        dedupeKey,
        payload: { ...input, resolutionReason: resolution.reason, observationId: observationRow?.id ?? null },
      })
      .onConflictDoNothing({ target: [spedTasks.tenantId, spedTasks.dedupeKey] })
      .returning({ id: spedTasks.id });
    return { linked: false, reason: resolution.reason, taskId: task?.id ?? null, observationId: observationRow?.id ?? null };
  }

  const multiLink = resolution.links.length > 1;
  const created: unknown[] = [];
  for (const link of resolution.links) {
    const perGoalSourceEventId = multiLink ? `${input.sourceEventId}:${link.goalId}` : input.sourceEventId;
    const measurementPlan = activePlansByGoal.get(link.goalId);
    const inserted = await db
      .insert(spedGoalObservations)
      .values({
        tenantId: input.tenantId,
        districtId: plan.districtId,
        schoolId: plan.schoolId,
        learnerId: input.learnerId,
        planId: plan.id,
        versionId: plan.activeVersionId!,
        goalId: link.goalId,
        objectiveId: link.objectiveId,
        measurementPlanId: link.measurementPlanId,
        measurementPlanVersion: measurementPlan?.planVersion ?? 1,
        sourceKind: input.sourceKind,
        instrument: input.instrument,
        skillRefs: input.skillRefs ?? [],
        observerId: input.observerId,
        observerRole: input.observerRole,
        setting: input.setting,
        channel: input.channel,
        supportDetail: input.supportDetail,
        accessBarriers: input.accessBarriers ?? [],
        valueRaw: input.value?.raw,
        valueNumerator: input.value?.numerator,
        valueDenominator: input.value?.denominator,
        normalizedValue: input.normalizedValue,
        quality: input.quality,
        observedAt: new Date(input.observedAt),
        evidenceArtifact: input.evidenceArtifact,
        sourceEventId: perGoalSourceEventId,
        createdBy: input.actorId,
        source: input.recordSource,
      })
      .onConflictDoNothing({ target: [spedGoalObservations.tenantId, spedGoalObservations.sourceEventId] })
      .returning();

    if (inserted.length > 0) {
      const row = inserted[0]!;
      created.push(row);
      await enqueueOutboxEvent(db, {
        eventType: EVENTS.IEP_GOAL_OBSERVATION_RECORDED,
        tenantId: input.tenantId,
        learnerId: input.learnerId,
        correlationId: input.correlationId,
        payload: { observationId: row.id, goalId: link.goalId, planId: plan.id, sourceEventId: perGoalSourceEventId },
      });
    } else {
      const [existing] = await db
        .select()
        .from(spedGoalObservations)
        .where(and(eq(spedGoalObservations.tenantId, input.tenantId), eq(spedGoalObservations.sourceEventId, perGoalSourceEventId)));
      if (existing) created.push(existing);
    }
  }

  return { linked: true, observations: created };
}
