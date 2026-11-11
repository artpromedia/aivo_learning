/**
 * Progress computation + immutable progress-report routes.
 *
 * `computeGoalProgress` (domain/progress/compute.ts) is the ONLY pathway to
 * a `GoalProgressStatus` — no route here bands a raw percentage. Wave 1
 * ships no AI narrative drafting: every report goal narrative is supplied
 * by the caller and stored with `narrativeProvenance: "team"` — there is no
 * server-side pathway to stamp `"ai_summary"` in this wave.
 */
import { and, desc, eq, gte, inArray, isNull, lte } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import {
  spedGoalObservations,
  spedGoals,
  spedIepPlans,
  spedMeasurementPlans,
  spedNotices,
  spedProgressReports,
  spedProgressSnapshots,
  spedServiceDeliveries,
  spedServicePrescriptions,
  type Database,
} from "@aivo/db";
import type { IepGoalMeasurementPlan, IepGoalObservation } from "@aivo/iep-contracts";
import { computeGoalProgress, type ProgressComputation } from "../domain/progress/compute.js";
import { authenticate, supportReasonFrom } from "../lib/auth.js";
import { requireStaffOnLearner } from "../lib/authz.js";
import { authorizeIepAction } from "../lib/iep-actions.js";
import { emitIepAudit } from "../lib/audit.js";
import { enqueueOutboxEvent } from "../lib/outbox.js";
import { contentHashOf } from "../lib/canonical-json.js";
import { resolveGoalLineage, resolveMeasurementSeries } from "../lib/version-lineage.js";
import { EVENTS } from "@aivo/events";
import {
  createIepProgressReportSchema,
  getIepGoalProgressSchema,
  getIepProgressReportSchema,
  listIepProgressReportsSchema,
  releaseIepProgressReportSchema,
} from "./schemas.js";

function toContractPlan(row: typeof spedMeasurementPlans.$inferSelect): IepGoalMeasurementPlan {
  return {
    ...(row as unknown as IepGoalMeasurementPlan),
    baseline: { value: row.baselineValue, asOf: row.baselineAsOf, note: row.baselineNote ?? undefined },
    target: { value: row.targetValue, by: row.targetBy, note: row.targetNote ?? undefined },
    decisionRule: { kind: row.decisionRuleKind, params: row.decisionRuleParams as Record<string, number | string | boolean> },
    cadence: { period: row.cadencePeriod as never, perPeriod: row.cadencePerPeriod },
    responsibleCollector: { personId: row.responsibleCollectorId ?? undefined, role: row.responsibleCollectorRole },
    effectivePeriod: { start: row.effectiveStart, end: row.effectiveEnd ?? undefined },
    channels: row.channels as never,
    expectedTrajectory: row.expectedTrajectory as never,
  };
}

function toContractObservation(row: typeof spedGoalObservations.$inferSelect): IepGoalObservation {
  return {
    ...(row as unknown as IepGoalObservation),
    value: { raw: row.valueRaw, numerator: row.valueNumerator ?? undefined, denominator: row.valueDenominator ?? undefined },
    observedAt: row.observedAt.toISOString(),
    excluded: row.excludedAt
      ? { reason: row.excludedReason ?? "", by: row.excludedBy ?? "", at: row.excludedAt.toISOString() }
      : undefined,
  };
}

function sortedIds(value: unknown): string[] {
  return Array.isArray(value) ? [...(value as string[])].sort() : [];
}

/**
 * IEP-05: Canonical snapshot reuse predicate.
 * Reuses a prior snapshot ONLY when its measurement plan + version AND every
 * authoritative computed output and provenance set (included/excluded
 * observation IDs, currentLevel values, trend, expectedValueNow, status,
 * observationCount, and freshness watermark) match the fresh computation.
 * A corrected observation at the same timestamp with the same count/status
 * changes `includedObservationIds`, `excludedObservationIds`, and
 * `currentLevel`, so stale snapshots are never reused.
 */
export function isSnapshotReusable(
  priorSnapshot: typeof spedProgressSnapshots.$inferSelect | undefined,
  measurementPlanId: string,
  planVersion: number,
  computation: ProgressComputation,
  expectedAsOfIso: string,
): boolean {
  if (!priorSnapshot) return false;
  const expectedFreshMs = Date.parse(computation.dataFreshAsOf ?? expectedAsOfIso);
  const priorFreshMs = priorSnapshot.dataFreshAsOf?.getTime() ?? NaN;
  if (
    priorSnapshot.measurementPlanId !== measurementPlanId ||
    priorSnapshot.measurementPlanVersion !== planVersion ||
    priorSnapshot.status !== computation.status ||
    priorSnapshot.observationCount !== computation.observationCount ||
    !Number.isFinite(expectedFreshMs) ||
    priorFreshMs !== expectedFreshMs
  ) {
    return false;
  }
  const priorIncluded = sortedIds(priorSnapshot.includedObservationIds);
  const nextIncluded = sortedIds(computation.includedObservationIds);
  if (
    priorIncluded.length !== nextIncluded.length ||
    priorIncluded.some((id, i) => id !== nextIncluded[i])
  ) {
    return false;
  }
  const priorExcluded = sortedIds(priorSnapshot.excludedObservationIds);
  const nextExcluded = sortedIds(computation.excludedObservationIds);
  if (
    priorExcluded.length !== nextExcluded.length ||
    priorExcluded.some((id, i) => id !== nextExcluded[i])
  ) {
    return false;
  }
  if (
    contentHashOf(priorSnapshot.currentLevel ?? {}) !== contentHashOf(computation.currentLevel ?? {}) ||
    contentHashOf(priorSnapshot.trend ?? {}) !== contentHashOf(computation.trend ?? {}) ||
    (priorSnapshot.expectedValueNow ?? null) !== (computation.expectedValueNow ?? null)
  ) {
    return false;
  }
  return true;
}

/**
 * The evidence one goal's progress is computed from, resolved ONE way for the
 * live read and for report generation:
 *
 *   - the comparable measurement SERIES — this goal's plan plus the plans it
 *     was copied forward from across amendments with the same measurement
 *     definition (`lib/version-lineage.ts`), so an amendment that leaves a
 *     goal's measurement alone keeps its history, and one that changes the
 *     construct or instrument starts a new series;
 *   - exactly ONE effective revision per logical observation: a row that has
 *     been corrected (`superseded_by_id` set) is history, not evidence. Its
 *     replacement stands in for it — including when the replacement is later
 *     excluded, which excludes the observation rather than resurrecting the
 *     value that was corrected away.
 */
async function loadGoalEvidence(db: Database, goal: typeof spedGoals.$inferSelect, planRow: typeof spedMeasurementPlans.$inferSelect) {
  const series = await resolveMeasurementSeries(db, planRow);
  const rows = await db
    .select()
    .from(spedGoalObservations)
    .where(
      and(
        eq(spedGoalObservations.tenantId, goal.tenantId),
        eq(spedGoalObservations.learnerId, goal.learnerId),
        inArray(spedGoalObservations.measurementPlanId, series.measurementPlanIds),
      ),
    );
  const effective = rows.filter((r) => !r.supersededById);
  const observations = effective.map((r) => ({
    ...toContractObservation(r),
    // Ancestor-plan observations are presented under the current plan's id:
    // the series resolver has already proven them comparable.
    measurementPlanId: planRow.id,
  }));
  const standingIds = new Set(effective.filter((r) => !r.excludedAt).map((r) => r.id));
  const goalIds = await resolveGoalLineage(db, goal);
  return { series, observations, standingIds, goalIds, supersededCount: rows.length - effective.length };
}

/**
 * Whether the goal was already mastered as of `asOfIso` (maintenance mode).
 *
 * Decided from the snapshot with the most recent EVIDENCE at or before the
 * cutoff — never from whichever snapshot was computed last. A snapshot
 * written while generating an older period's report has an older evidence
 * watermark and so cannot change the current view; a later period's snapshot
 * cannot reach back into an earlier period's report. A prior "mastered" that
 * rested on an observation since corrected or excluded no longer stands.
 */
async function resolvePreviouslyMastered(
  db: Database,
  goal: typeof spedGoals.$inferSelect,
  goalIds: string[],
  standingIds: ReadonlySet<string>,
  asOfIso: string,
): Promise<boolean> {
  const [prior] = await db
    .select()
    .from(spedProgressSnapshots)
    .where(
      and(
        eq(spedProgressSnapshots.tenantId, goal.tenantId),
        eq(spedProgressSnapshots.learnerId, goal.learnerId),
        inArray(spedProgressSnapshots.goalId, goalIds),
        lte(spedProgressSnapshots.dataFreshAsOf, new Date(asOfIso)),
      ),
    )
    .orderBy(desc(spedProgressSnapshots.dataFreshAsOf), desc(spedProgressSnapshots.computedAt))
    .limit(1);
  if (!prior || (prior.status !== "mastered" && prior.status !== "maintaining")) return false;
  const included = Array.isArray(prior.includedObservationIds) ? (prior.includedObservationIds as string[]) : [];
  return included.every((id) => standingIds.has(id));
}

/** The newest stored snapshot of this goal that says exactly what `computation` says (or undefined). */
async function findReusableSnapshot(
  db: Database,
  goal: typeof spedGoals.$inferSelect,
  planRow: typeof spedMeasurementPlans.$inferSelect,
  computation: ProgressComputation,
  asOfIso: string,
) {
  const candidates = await db
    .select()
    .from(spedProgressSnapshots)
    .where(and(eq(spedProgressSnapshots.goalId, goal.id), eq(spedProgressSnapshots.tenantId, goal.tenantId), eq(spedProgressSnapshots.versionId, goal.versionId)))
    .orderBy(desc(spedProgressSnapshots.computedAt))
    .limit(25);
  return candidates.find((c) => isSnapshotReusable(c, planRow.id, planRow.planVersion, computation, asOfIso));
}

export function registerProgressRoutes(app: FastifyInstance, db: Database): void {
  app.get(
    "/api/iep/goals/:goalId/progress",
    { schema: getIepGoalProgressSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { goalId } = req.params as { goalId: string };
      const { asOf } = (req.query as { asOf?: string }) ?? {};

      const [goal] = await db.select().from(spedGoals).where(and(eq(spedGoals.id, goalId), eq(spedGoals.tenantId, claims.tenantId ?? "")));
      if (!goal) return reply.status(404).send({ error: "Not found" });

      const access = await requireStaffOnLearner(db, claims, goal.learnerId, "iep_progress_read", {
        supportReason: supportReasonFrom(req),
      });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });

      if (!goal.measurementPlanId) {
        return reply.status(400).send({ error: "Goal has no team-approved measurement plan.", code: "no_measurement_plan" });
      }
      const [planRow] = await db.select().from(spedMeasurementPlans).where(eq(spedMeasurementPlans.id, goal.measurementPlanId));
      if (!planRow) return reply.status(400).send({ error: "Measurement plan not found.", code: "no_measurement_plan" });

      const asOfIso = asOf ?? new Date().toISOString();
      if (Number.isNaN(Date.parse(asOfIso))) {
        return reply.status(400).send({ error: "Invalid asOf timestamp.", code: "invalid_as_of" });
      }

      const evidence = await loadGoalEvidence(db, goal, planRow);
      const computation = computeGoalProgress({
        plan: toContractPlan(planRow),
        observations: evidence.observations,
        asOf: asOfIso,
        previouslyMastered: await resolvePreviouslyMastered(db, goal, evidence.goalIds, evidence.standingIds, asOfIso),
      });

      const reusable = await findReusableSnapshot(db, goal, planRow, computation, asOfIso);
      if (reusable) return reply.send(reusable);

      // IEP-07: Persist snapshot and enqueue IEP_GOAL_PROGRESS_COMPUTED inside ONE transaction.
      const snapshot = await db.transaction(async (tx) => {
        const [inserted] = await tx
          .insert(spedProgressSnapshots)
          .values({
            tenantId: goal.tenantId,
            districtId: goal.districtId,
            schoolId: goal.schoolId,
            learnerId: goal.learnerId,
            planId: goal.planId,
            versionId: goal.versionId,
            goalId,
            measurementPlanId: goal.measurementPlanId!,
            measurementPlanVersion: planRow.planVersion,
            computedAt: new Date(),
            status: computation.status,
            currentLevel: computation.currentLevel,
            trend: computation.trend,
            expectedValueNow: computation.expectedValueNow,
            sufficiency: computation.sufficiency,
            observationCount: computation.observationCount,
            includedObservationIds: computation.includedObservationIds,
            excludedObservationIds: computation.excludedObservationIds,
            dataFreshAsOf: computation.dataFreshAsOf ? new Date(computation.dataFreshAsOf) : new Date(asOfIso),
            decisionTrace: computation.decisionTrace,
            createdBy: claims.sub,
            source: "system",
          })
          .returning();

        await enqueueOutboxEvent(tx, {
          eventType: EVENTS.IEP_GOAL_PROGRESS_COMPUTED,
          tenantId: goal.tenantId,
          learnerId: goal.learnerId,
          correlationId: req.id,
          payload: { goalId, snapshotId: inserted!.id, status: computation.status },
        });
        return inserted!;
      });

      return reply.send(snapshot);
    },
  );

  app.post(
    "/api/iep/plans/:planId/progress-reports",
    { schema: createIepProgressReportSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { planId } = req.params as { planId: string };
      const body = req.body as {
        reportingPeriod: { start: string; end: string; label: string };
        goals: { goalId: string; narrative: string }[];
        language?: string;
      };

      const [plan] = await db.select().from(spedIepPlans).where(and(eq(spedIepPlans.id, planId), eq(spedIepPlans.tenantId, claims.tenantId ?? "")));
      if (!plan) return reply.status(404).send({ error: "Not found" });
      if (!plan.activeVersionId) {
        return reply.status(400).send({ error: "Plan has no active version.", code: "no_active_version" });
      }

      const access = await authorizeIepAction(req, reply, db, "progress.draft", { learnerId: plan.learnerId, planId: plan.id });
      if (!access) return;

      const periodEndIso = `${body.reportingPeriod.end}T23:59:59.999Z`;
      const periodStartDate = new Date(`${body.reportingPeriod.start}T00:00:00.000Z`);
      const periodEndDate = new Date(periodEndIso);

      const goalEntries: Record<string, unknown>[] = [];
      for (const g of body.goals) {
        // IEP-06 + F04: A caller-supplied goalId resolves ONLY within this plan's
        // own tenant + plan + activeVersionId scope — foreign, unknown, or
        // superseded-version goals all receive the byte-identical missing_snapshot
        // response (no cross-tenant or cross-version leakage).
        const [goalRow] = await db
          .select()
          .from(spedGoals)
          .where(
            and(
              eq(spedGoals.id, g.goalId),
              eq(spedGoals.tenantId, plan.tenantId),
              eq(spedGoals.planId, plan.id),
              eq(spedGoals.versionId, plan.activeVersionId),
            ),
          )
          .limit(1);
        if (!goalRow) {
          return reply.status(400).send({
            error: `No progress snapshot for goal ${g.goalId} — GET its progress first.`,
            code: "missing_snapshot",
          });
        }

        let [snapshot] = await db
          .select()
          .from(spedProgressSnapshots)
          .where(
            and(
              eq(spedProgressSnapshots.goalId, g.goalId),
              eq(spedProgressSnapshots.tenantId, plan.tenantId),
              eq(spedProgressSnapshots.planId, plan.id),
              eq(spedProgressSnapshots.versionId, plan.activeVersionId),
            ),
          )
          .orderBy(desc(spedProgressSnapshots.computedAt))
          .limit(1);

        // IEP-06: When the goal has an approved measurement plan AND observations
        // exist in sped_goal_observations, ensure the report binds a snapshot
        // computed through `reportingPeriod.end` (never contaminated by post-period
        // observations or stale after in-period corrections).
        if (goalRow.measurementPlanId) {
          const [planRow] = await db
            .select()
            .from(spedMeasurementPlans)
            .where(eq(spedMeasurementPlans.id, goalRow.measurementPlanId));
          const evidence = planRow ? await loadGoalEvidence(db, goalRow, planRow) : null;
          if (planRow && evidence && evidence.observations.length > 0) {
            const periodComputation = computeGoalProgress({
              plan: toContractPlan(planRow),
              observations: evidence.observations,
              asOf: periodEndIso,
              // Mastery as of the period's end, from evidence at or before
              // it — a later period's snapshot never reaches back here.
              previouslyMastered: await resolvePreviouslyMastered(db, goalRow, evidence.goalIds, evidence.standingIds, periodEndIso),
            });
            const reusable = await findReusableSnapshot(db, goalRow, planRow, periodComputation, periodEndIso);
            if (reusable) {
              snapshot = reusable;
            } else {
              snapshot = await db.transaction(async (tx) => {
                const [inserted] = await tx
                  .insert(spedProgressSnapshots)
                  .values({
                    tenantId: goalRow.tenantId,
                    districtId: goalRow.districtId,
                    schoolId: goalRow.schoolId,
                    learnerId: goalRow.learnerId,
                    planId: goalRow.planId,
                    versionId: goalRow.versionId,
                    goalId: g.goalId,
                    measurementPlanId: goalRow.measurementPlanId!,
                    measurementPlanVersion: planRow.planVersion,
                    computedAt: new Date(),
                    status: periodComputation.status,
                    currentLevel: periodComputation.currentLevel,
                    trend: periodComputation.trend,
                    expectedValueNow: periodComputation.expectedValueNow,
                    sufficiency: periodComputation.sufficiency,
                    observationCount: periodComputation.observationCount,
                    includedObservationIds: periodComputation.includedObservationIds,
                    excludedObservationIds: periodComputation.excludedObservationIds,
                    dataFreshAsOf: periodComputation.dataFreshAsOf
                      ? new Date(periodComputation.dataFreshAsOf)
                      : periodEndDate,
                    decisionTrace: periodComputation.decisionTrace,
                    createdBy: claims.sub,
                    source: "system",
                  })
                  .returning();
                await enqueueOutboxEvent(tx, {
                  eventType: EVENTS.IEP_GOAL_PROGRESS_COMPUTED,
                  tenantId: goalRow.tenantId,
                  learnerId: goalRow.learnerId,
                  correlationId: req.id,
                  payload: { goalId: g.goalId, snapshotId: inserted!.id, status: periodComputation.status },
                });
                return inserted!;
              });
            }
          }
        }

        if (!snapshot) {
          return reply.status(400).send({
            error: `No progress snapshot for goal ${g.goalId} — GET its progress first.`,
            code: "missing_snapshot",
          });
        }

        const includedIds = Array.isArray(snapshot.includedObservationIds)
          ? (snapshot.includedObservationIds as string[])
          : [];
        goalEntries.push({
          goalId: g.goalId,
          measurementPlanId: snapshot.measurementPlanId,
          measurementPlanVersion: snapshot.measurementPlanVersion,
          progressSnapshotId: snapshot.id,
          status: snapshot.status,
          narrative: g.narrative,
          narrativeProvenance: "team",
          evidence: includedIds.map((obsId) => ({ evidenceId: obsId, kind: "goal_observation" })),
        });
      }

      // IEP-06: Derive real period-scoped service-delivery fidelity context
      // from sped_service_prescriptions (active version) + sped_service_deliveries.
      const prescriptions = await db
        .select()
        .from(spedServicePrescriptions)
        .where(
          and(
            eq(spedServicePrescriptions.tenantId, plan.tenantId),
            eq(spedServicePrescriptions.planId, plan.id),
            eq(spedServicePrescriptions.versionId, plan.activeVersionId),
          ),
        );
      const deliveries =
        prescriptions.length > 0 && !Number.isNaN(periodStartDate.getTime()) && !Number.isNaN(periodEndDate.getTime())
          ? await db
              .select()
              .from(spedServiceDeliveries)
              .where(
                and(
                  eq(spedServiceDeliveries.tenantId, plan.tenantId),
                  eq(spedServiceDeliveries.planId, plan.id),
                  eq(spedServiceDeliveries.versionId, plan.activeVersionId),
                  gte(spedServiceDeliveries.scheduledFor, periodStartDate),
                  lte(spedServiceDeliveries.scheduledFor, periodEndDate),
                ),
              )
          : [];
      const serviceFidelityContext: Record<string, unknown>[] = [];
      for (const rx of prescriptions) {
        const rxDeliveries = deliveries.filter((d) => d.servicePrescriptionId === rx.id);
        if (rxDeliveries.length === 0) continue;
        serviceFidelityContext.push({
          servicePrescriptionId: rx.id,
          serviceType: rx.serviceType,
          category: rx.category,
          prescribedFrequencyCount: rx.frequencyCount,
          prescribedFrequencyPeriod: rx.frequencyPeriod,
          prescribedSessionMinutes: rx.sessionMinutes,
          recordedSessions: rxDeliveries.length,
          deliveredSessions: rxDeliveries.filter((d) => d.outcome === "delivered").length,
          partialSessions: rxDeliveries.filter((d) => d.outcome === "partial").length,
          missedSessions: rxDeliveries.filter((d) => String(d.outcome).startsWith("missed_")).length,
          makeupRequiredCount: rxDeliveries.filter((d) => d.makeupRequired).length,
          deliveredMinutes: rxDeliveries.reduce((sum, d) => sum + (d.deliveredMinutes ?? 0), 0),
        });
      }

      const contentHash = contentHashOf({ goals: goalEntries, reportingPeriod: body.reportingPeriod, serviceFidelityContext });

      const [report] = await db
        .insert(spedProgressReports)
        .values({
          tenantId: plan.tenantId,
          districtId: plan.districtId,
          schoolId: plan.schoolId,
          learnerId: plan.learnerId,
          planId,
          versionId: plan.activeVersionId,
          reportingPeriodStart: body.reportingPeriod.start,
          reportingPeriodEnd: body.reportingPeriod.end,
          reportingPeriodLabel: body.reportingPeriod.label,
          goals: goalEntries,
          serviceFidelityContext,
          language: body.language ?? "en",
          contentHash,
          createdBy: claims.sub,
          source: "human_entry",
        })
        .returning();

      await emitIepAudit({
        db,
        request: req,
        eventType: "IEP_PROGRESS_REPORT_CREATED",
        tenantId: plan.tenantId,
        learnerId: plan.learnerId,
        resourceId: report!.id,
        resourceType: "sped_progress_report",
      });
      return reply.status(201).send(report);
    },
  );

  app.get(
    "/api/iep/plans/:planId/progress-reports",
    { schema: listIepProgressReportsSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { planId } = req.params as { planId: string };
      const [plan] = await db.select().from(spedIepPlans).where(and(eq(spedIepPlans.id, planId), eq(spedIepPlans.tenantId, claims.tenantId ?? "")));
      if (!plan) return reply.status(404).send({ error: "Not found" });

      const access = await requireStaffOnLearner(db, claims, plan.learnerId, "iep_progress_report_list", {
        supportReason: supportReasonFrom(req),
      });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });

      const rows = await db
        .select()
        .from(spedProgressReports)
        .where(eq(spedProgressReports.planId, planId))
        .orderBy(desc(spedProgressReports.reportingPeriodStart));
      return reply.send(rows);
    },
  );

  app.get(
    "/api/iep/progress-reports/:id",
    { schema: getIepProgressReportSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { id } = req.params as { id: string };
      const [report] = await db
        .select()
        .from(spedProgressReports)
        .where(and(eq(spedProgressReports.id, id), eq(spedProgressReports.tenantId, claims.tenantId ?? "")));
      if (!report) return reply.status(404).send({ error: "Not found" });

      const access = await requireStaffOnLearner(db, claims, report.learnerId, "iep_progress_report_read", {
        supportReason: supportReasonFrom(req),
      });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });
      return reply.send(report);
    },
  );

  app.post(
    "/api/iep/progress-reports/:id/release",
    { schema: releaseIepProgressReportSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { id } = req.params as { id: string };
      const body = (req.body as { deliveryMethod?: string }) ?? {};
      const idempotencyHeader = req.headers["x-idempotency-key"];
      const idempotencyKey = Array.isArray(idempotencyHeader) ? idempotencyHeader[0] : idempotencyHeader;

      const [report] = await db
        .select()
        .from(spedProgressReports)
        .where(and(eq(spedProgressReports.id, id), eq(spedProgressReports.tenantId, claims.tenantId ?? "")));
      if (!report) return reply.status(404).send({ error: "Not found" });

      const access = await authorizeIepAction(req, reply, db, "progress.release", { learnerId: report.learnerId, planId: report.planId });
      if (!access) return;

      // IEP-07: Idempotent retry when caller supplies an explicit x-idempotency-key
      // and the report was already released by the same actor with the same deliveryMethod;
      // otherwise return 409 already_released, and use atomic CAS + transaction so
      // concurrent requests never emit duplicate release events or lose the outbox row.
      if (report.releasedAt) {
        if (
          idempotencyKey &&
          report.releasedBy === claims.sub &&
          (report.deliveryMethod ?? null) === (body.deliveryMethod ?? null)
        ) {
          return reply.send(report);
        }
        return reply.status(409).send({ error: "Progress report already released.", code: "already_released" });
      }

      const updated = await db.transaction(async (tx) => {
        const now = new Date();
        const [casRow] = await tx
          .update(spedProgressReports)
          .set({
            releasedBy: claims.sub,
            releasedAt: now,
            deliveryMethod: body.deliveryMethod,
            updatedBy: claims.sub,
            updatedAt: now,
          })
          .where(and(eq(spedProgressReports.id, id), isNull(spedProgressReports.releasedAt)))
          .returning();
        if (!casRow) return null;

        // Release is not delivery. The delivery record is created HERE, in
        // the release transaction, so every released report has one and its
        // state (issued → delivered → viewed → acknowledged, or
        // delivery_failed) is tracked on its own from this moment
        // (routes/progress-report-delivery.ts; POST /notices/:id/deliver).
        const [delivery] = await tx
          .insert(spedNotices)
          .values({
            tenantId: report.tenantId,
            districtId: report.districtId,
            schoolId: report.schoolId,
            learnerId: report.learnerId,
            planId: report.planId,
            noticeType: "progress_report_delivery",
            documentId: id,
            language: report.language,
            deliveryState: "issued",
            issuedBy: claims.sub,
            issuedAt: now,
            deliveryMethod: body.deliveryMethod,
            createdBy: claims.sub,
            source: "system",
          })
          .returning({ id: spedNotices.id });
        await enqueueOutboxEvent(tx, {
          eventType: EVENTS.IEP_PROGRESS_REPORT_RELEASED,
          tenantId: report.tenantId,
          learnerId: report.learnerId,
          correlationId: req.id,
          payload: { progressReportId: id, planId: report.planId, releasedBy: claims.sub, contentHash: report.contentHash, deliveryNoticeId: delivery!.id },
        });
        await enqueueOutboxEvent(tx, {
          eventType: EVENTS.IEP_NOTICE_ISSUED,
          tenantId: report.tenantId,
          learnerId: report.learnerId,
          correlationId: req.id,
          payload: { noticeId: delivery!.id, noticeType: "progress_report_delivery", issuedBy: claims.sub, progressReportId: id },
        });
        return casRow;
      });

      if (!updated) {
        const [latest] = await db
          .select()
          .from(spedProgressReports)
          .where(and(eq(spedProgressReports.id, id), eq(spedProgressReports.tenantId, claims.tenantId ?? "")));
        if (
          idempotencyKey &&
          latest?.releasedAt &&
          latest.releasedBy === claims.sub &&
          (latest.deliveryMethod ?? null) === (body.deliveryMethod ?? null)
        ) {
          return reply.send(latest);
        }
        return reply.status(409).send({ error: "Progress report already released.", code: "already_released" });
      }

      await emitIepAudit({
        db,
        request: req,
        eventType: "IEP_PROGRESS_REPORT_RELEASED",
        tenantId: report.tenantId,
        learnerId: report.learnerId,
        resourceId: id,
        resourceType: "sped_progress_report",
      });
      return reply.send(updated);
    },
  );
}
