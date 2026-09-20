/**
 * Progress computation + immutable progress-report routes.
 *
 * `computeGoalProgress` (domain/progress/compute.ts) is the ONLY pathway to
 * a `GoalProgressStatus` — no route here bands a raw percentage. Wave 1
 * ships no AI narrative drafting: every report goal narrative is supplied
 * by the caller and stored with `narrativeProvenance: "team"` — there is no
 * server-side pathway to stamp `"ai_summary"` in this wave.
 */
import { and, desc, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import {
  spedGoalObservations,
  spedGoals,
  spedIepPlans,
  spedMeasurementPlans,
  spedProgressReports,
  spedProgressSnapshots,
  type Database,
} from "@aivo/db";
import type { IepGoalMeasurementPlan, IepGoalObservation } from "@aivo/iep-contracts";
import { computeGoalProgress } from "../domain/progress/compute.js";
import { authenticate, supportReasonFrom } from "../lib/auth.js";
import { requireStaffOnLearner } from "../lib/authz.js";
import { authorizeIepAction } from "../lib/iep-actions.js";
import { emitIepAudit } from "../lib/audit.js";
import { enqueueOutboxEvent } from "../lib/outbox.js";
import { contentHashOf } from "../lib/canonical-json.js";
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

      const observationRows = await db.select().from(spedGoalObservations).where(eq(spedGoalObservations.goalId, goalId));
      const asOfIso = asOf ?? new Date().toISOString();

      const [priorSnapshot] = await db
        .select()
        .from(spedProgressSnapshots)
        .where(eq(spedProgressSnapshots.goalId, goalId))
        .orderBy(desc(spedProgressSnapshots.computedAt))
        .limit(1);

      const computation = computeGoalProgress({
        plan: toContractPlan(planRow),
        observations: observationRows.map(toContractObservation),
        asOf: asOfIso,
        previouslyMastered: priorSnapshot?.status === "mastered" || priorSnapshot?.status === "maintaining",
      });

      // Cheap idempotency heuristic (no dedicated "inputs hash" column on
      // sped_progress_snapshots): reuse the latest snapshot when its stored
      // outputs already match what a fresh computation just produced for
      // this exact measurement-plan version — a real input change always
      // changes at least one of these fields.
      const reusable =
        priorSnapshot &&
        priorSnapshot.measurementPlanId === goal.measurementPlanId &&
        priorSnapshot.measurementPlanVersion === planRow.planVersion &&
        priorSnapshot.status === computation.status &&
        priorSnapshot.observationCount === computation.observationCount &&
        (priorSnapshot.dataFreshAsOf?.toISOString() ?? null) === (computation.dataFreshAsOf ?? null);

      if (reusable) {
        return reply.send(priorSnapshot);
      }

      const [snapshot] = await db
        .insert(spedProgressSnapshots)
        .values({
          tenantId: goal.tenantId,
          districtId: goal.districtId,
          schoolId: goal.schoolId,
          learnerId: goal.learnerId,
          planId: goal.planId,
          versionId: goal.versionId,
          goalId,
          measurementPlanId: goal.measurementPlanId,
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

      await enqueueOutboxEvent(db, {
        eventType: EVENTS.IEP_GOAL_PROGRESS_COMPUTED,
        tenantId: goal.tenantId,
        learnerId: goal.learnerId,
        correlationId: req.id,
        payload: { goalId, snapshotId: snapshot!.id, status: computation.status },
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

      const goalEntries: Record<string, unknown>[] = [];
      for (const g of body.goals) {
        // A caller-supplied goalId resolves ONLY within this plan's own
        // tenant+plan scope — a foreign goal (even one with snapshots) gets
        // the byte-identical missing_snapshot response as an unknown id.
        const [snapshot] = await db
          .select()
          .from(spedProgressSnapshots)
          .where(and(eq(spedProgressSnapshots.goalId, g.goalId), eq(spedProgressSnapshots.tenantId, plan.tenantId), eq(spedProgressSnapshots.planId, plan.id)))
          .orderBy(desc(spedProgressSnapshots.computedAt))
          .limit(1);
        if (!snapshot) {
          return reply.status(400).send({
            error: `No progress snapshot for goal ${g.goalId} — GET its progress first.`,
            code: "missing_snapshot",
          });
        }
        goalEntries.push({
          goalId: g.goalId,
          measurementPlanId: snapshot.measurementPlanId,
          measurementPlanVersion: snapshot.measurementPlanVersion,
          progressSnapshotId: snapshot.id,
          status: snapshot.status,
          narrative: g.narrative,
          narrativeProvenance: "team",
          evidence: [],
        });
      }

      // Service-delivery fidelity context is out of wave-1 route scope
      // (sped_service_deliveries has no write route yet) — an empty array
      // is honest ("no fidelity data collected"), never a fabricated figure.
      const serviceFidelityContext: unknown[] = [];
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

      const [report] = await db
        .select()
        .from(spedProgressReports)
        .where(and(eq(spedProgressReports.id, id), eq(spedProgressReports.tenantId, claims.tenantId ?? "")));
      if (!report) return reply.status(404).send({ error: "Not found" });

      const access = await authorizeIepAction(req, reply, db, "progress.release", { learnerId: report.learnerId, planId: report.planId });
      if (!access) return;
      if (report.releasedAt) {
        return reply.status(409).send({ error: "Progress report already released.", code: "already_released" });
      }

      const [updated] = await db
        .update(spedProgressReports)
        .set({
          releasedBy: claims.sub,
          releasedAt: new Date(),
          deliveryMethod: body.deliveryMethod,
          updatedBy: claims.sub,
          updatedAt: new Date(),
        })
        .where(eq(spedProgressReports.id, id))
        .returning();

      await enqueueOutboxEvent(db, {
        eventType: EVENTS.IEP_PROGRESS_REPORT_RELEASED,
        tenantId: report.tenantId,
        learnerId: report.learnerId,
        correlationId: req.id,
        payload: { progressReportId: id, planId: report.planId, releasedBy: claims.sub },
      });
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
