/**
 * Goals / objectives / measurement-plan routes — CRUD-with-lineage on a
 * DRAFT version ONLY. Once a version leaves `draft` its bound content is
 * frozen (the activation gate depends on that): any mutation attempt on a
 * non-draft version's goals/objectives/measurement-plans is a 409, never a
 * silent write. Every accepted mutation recomputes the owning version's
 * `contentHash` (see `lib/version-content.ts`) so it always reflects the
 * live typed rows while the version is still mutable.
 */
import { and, asc, desc, eq, max } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { spedIepPlans, spedGoals, spedIepVersions, spedMeasurementPlans, spedObjectives, type Database } from "@aivo/db";
import type { IepGoalMeasurementPlan, IepObjective } from "@aivo/iep-contracts";
import { iepObjectiveLinksSchema, validateMeasurementPlan } from "@aivo/iep-contracts/schema";
import { authenticate, supportReasonFrom } from "../lib/auth.js";
import { requireStaffOnLearner } from "../lib/authz.js";
import { authorizeIepAction } from "../lib/iep-actions.js";
import { emitIepAudit } from "../lib/audit.js";
import { holdDraftVersion, refreshDraftContentHash } from "../lib/draft-lock.js";
import { checkSectionExpectedVersion, nextSectionUpdatedAt } from "../lib/section-version.js";
import { findInvalidNewSkillRefs, type SkillRefInput } from "../lib/serving-skills.js";
import {
  createIepGoalSchema,
  createIepMeasurementPlanSchema,
  createIepObjectiveSchema,
  getIepGoalSchema,
  listIepGoalMeasurementPlansSchema,
  listIepGoalObjectivesSchema,
  listIepVersionGoalsSchema,
  updateIepGoalSchema,
} from "./schemas.js";

interface GoalBody {
  statement: string;
  domain: string;
  standardRefs?: { framework: string; code: string; description?: string }[];
  skillRefs?: { skillGraphId: string; skillId: string }[];
  baselineStatement: string;
  targetStatement: string;
  objectivesRequired?: boolean;
  evidence?: unknown[];
}

interface ObjectiveBody extends Pick<IepObjective, "standardRefs" | "skillRefs"> {
  statement: string;
  sequence: number;
  criterion: string;
  targetDate?: string;
}

interface MeasurementPlanBody {
  objectiveId?: string;
  skillRefs?: { skillGraphId: string; skillId: string }[];
  standardRefs?: { framework: string; code: string }[];
  instrument: string;
  metricType: string;
  unit: string;
  direction: "increase" | "decrease" | "maintain";
  baseline: { value: number; asOf: string; note?: string };
  target: { value: number; by: string; note?: string };
  expectedTrajectory?: { at: string; value: number }[];
  decisionRule: { kind: string; params: Record<string, number | string | boolean> };
  cadence: { period: "daily" | "weekly" | "biweekly" | "monthly" | "quarterly"; perPeriod: number };
  settings?: string[];
  responsibleCollector: { personId?: string; role: string };
  minimumObservations: number;
  channels: ("independent" | "supported")[];
  generalizationSettings?: string[];
  maintenanceIntervalDays?: number;
  dataQualityRules?: string[];
  approvedByTeamAt?: string;
  effectivePeriod: { start: string; end?: string };
}

async function loadVersion(db: Database, tenantId: string, versionId: string) {
  const [version] = await db
    .select()
    .from(spedIepVersions)
    .where(and(eq(spedIepVersions.id, versionId), eq(spedIepVersions.tenantId, tenantId)));
  return version ?? null;
}

async function loadGoalWithVersion(db: Database, tenantId: string, goalId: string) {
  const [goal] = await db.select().from(spedGoals).where(and(eq(spedGoals.id, goalId), eq(spedGoals.tenantId, tenantId)));
  if (!goal) return null;
  const version = await loadVersion(db, tenantId, goal.versionId);
  return { goal, version };
}

/** Hold the version, require it to still be a draft, restamp its hash (`lib/draft-lock.ts`). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function refreshContentHash(tx: any, versionId: string): Promise<void> {
  await refreshDraftContentHash(tx, versionId);
}

export function registerGoalsRoutes(app: FastifyInstance, db: Database): void {
  app.post(
    "/api/iep/versions/:versionId/goals",
    { schema: createIepGoalSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { versionId } = req.params as { versionId: string };
      const body = req.body as GoalBody;

      const version = await loadVersion(db, claims.tenantId ?? "", versionId);
      if (!version) return reply.status(404).send({ error: "Not found" });

      const access = await authorizeIepAction(req, reply, db, "section.author", { learnerId: version.learnerId, planId: version.planId });
      if (!access) return;

      const [plan] = await db.select({ planType: spedIepPlans.planType }).from(spedIepPlans).where(and(eq(spedIepPlans.id, version.planId), eq(spedIepPlans.tenantId, version.tenantId))).limit(1);
      if (plan?.planType === "section_504") {
        return reply.status(409).send({
          error: "A Section 504 plan carries accommodations, not annual goals (D9).",
          code: "no_goals_on_504_plan",
        });
      }

      if (version.state !== "draft") {
        return reply.status(409).send({
          error: `Version is "${version.state}" — goals may only be added on a draft version.`,
          code: "version_not_draft",
        });
      }

      const invalidGoalSkills = findInvalidNewSkillRefs(body.skillRefs, []);
      if (invalidGoalSkills.length > 0) {
        return reply.status(400).send({
          error: "One or more skill references do not name a serving lesson skill.",
          code: "invalid_skill_refs",
          invalidSkillRefs: invalidGoalSkills,
        });
      }

      const goal = await db.transaction(async (tx) => {
        const [row] = await tx
          .insert(spedGoals)
          .values({
            tenantId: version.tenantId,
            districtId: version.districtId,
            schoolId: version.schoolId,
            learnerId: version.learnerId,
            planId: version.planId,
            versionId: version.id,
            statement: body.statement,
            domain: body.domain,
            standardRefs: body.standardRefs ?? [],
            skillRefs: body.skillRefs ?? [],
            baselineStatement: body.baselineStatement,
            targetStatement: body.targetStatement,
            objectivesRequired: body.objectivesRequired ?? false,
            evidence: body.evidence ?? [],
            createdBy: claims.sub,
            source: "human_entry",
          })
          .returning();
        await refreshContentHash(tx, version.id);
        return row!;
      });

      await emitIepAudit({
        db,
        request: req,
        eventType: "IEP_GOAL_CREATED",
        tenantId: version.tenantId,
        learnerId: version.learnerId,
        resourceId: goal.id,
        resourceType: "sped_goal",
      });
      return reply.status(201).send(goal);
    },
  );

  app.get(
    "/api/iep/versions/:versionId/goals",
    { schema: listIepVersionGoalsSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { versionId } = req.params as { versionId: string };
      const version = await loadVersion(db, claims.tenantId ?? "", versionId);
      if (!version) return reply.status(404).send({ error: "Not found" });

      const access = await requireStaffOnLearner(db, claims, version.learnerId, "iep_goal_list", {
        supportReason: supportReasonFrom(req),
      });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });

      const rows = await db.select().from(spedGoals).where(eq(spedGoals.versionId, versionId)).orderBy(asc(spedGoals.createdAt));
      return reply.send(rows);
    },
  );

  app.get("/api/iep/goals/:goalId", { schema: getIepGoalSchema, preHandler: authenticate }, async (req, reply) => {
    const claims = req.auth!;
    const { goalId } = req.params as { goalId: string };
    const loaded = await loadGoalWithVersion(db, claims.tenantId ?? "", goalId);
    if (!loaded) return reply.status(404).send({ error: "Not found" });

    const access = await requireStaffOnLearner(db, claims, loaded.goal.learnerId, "iep_goal_read", {
      supportReason: supportReasonFrom(req),
    });
    if (!access.allow) return reply.status(403).send({ error: "Forbidden" });
    return reply.send(loaded.goal);
  });

  app.patch(
    "/api/iep/goals/:goalId",
    { schema: updateIepGoalSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { goalId } = req.params as { goalId: string };
      const body = req.body as Partial<GoalBody>;

      const loaded = await loadGoalWithVersion(db, claims.tenantId ?? "", goalId);
      if (!loaded) return reply.status(404).send({ error: "Not found" });
      const { goal, version } = loaded;

      const access = await authorizeIepAction(req, reply, db, "section.author", { learnerId: goal.learnerId, planId: goal.planId });
      if (!access) return;

      if (!version || version.state !== "draft") {
        return reply.status(409).send({
          error: `Version is "${version?.state ?? "unknown"}" — goals may only be edited on a draft version.`,
          code: "version_not_draft",
        });
      }

      const outcome = await db.transaction(async (tx) => {
        const [lockedVersion] = await tx
          .select()
          .from(spedIepVersions)
          .where(eq(spedIepVersions.id, version.id))
          .for("update");
        if (!lockedVersion || lockedVersion.state !== "draft") {
          return { kind: "not_draft" as const, state: lockedVersion?.state ?? "unknown" };
        }
        const [lockedGoal] = await tx
          .select()
          .from(spedGoals)
          .where(eq(spedGoals.id, goalId))
          .for("update");
        if (!lockedGoal) return { kind: "not_found" as const };

        const stale = checkSectionExpectedVersion(req, lockedGoal, lockedVersion.contentHash);
        if (stale) return { kind: "stale" as const, stale };

        if (body.skillRefs !== undefined) {
          const existingRefs = Array.isArray(lockedGoal.skillRefs) ? (lockedGoal.skillRefs as SkillRefInput[]) : [];
          const invalidPatchSkills = findInvalidNewSkillRefs(body.skillRefs, existingRefs);
          if (invalidPatchSkills.length > 0) {
            return { kind: "invalid_skills" as const, invalidSkillRefs: invalidPatchSkills };
          }
        }

        const [row] = await tx
          .update(spedGoals)
          .set({
            ...(body.statement !== undefined ? { statement: body.statement } : {}),
            ...(body.domain !== undefined ? { domain: body.domain } : {}),
            ...(body.standardRefs !== undefined ? { standardRefs: body.standardRefs } : {}),
            ...(body.skillRefs !== undefined ? { skillRefs: body.skillRefs } : {}),
            ...(body.baselineStatement !== undefined ? { baselineStatement: body.baselineStatement } : {}),
            ...(body.targetStatement !== undefined ? { targetStatement: body.targetStatement } : {}),
            ...(body.objectivesRequired !== undefined ? { objectivesRequired: body.objectivesRequired } : {}),
            ...(body.evidence !== undefined ? { evidence: body.evidence } : {}),
            updatedBy: claims.sub,
            updatedAt: nextSectionUpdatedAt(lockedGoal.updatedAt),
          })
          .where(eq(spedGoals.id, goalId))
          .returning();
        await refreshContentHash(tx, version.id);
        return { kind: "ok" as const, row: row! };
      });

      if (outcome.kind === "not_found") return reply.status(404).send({ error: "Not found" });
      if (outcome.kind === "not_draft") {
        return reply.status(409).send({
          error: `Version is "${outcome.state}" — goals may only be edited on a draft version.`,
          code: "version_not_draft",
        });
      }
      if (outcome.kind === "stale") return reply.status(409).send(outcome.stale);
      if (outcome.kind === "invalid_skills") {
        return reply.status(400).send({
          error: "One or more skill references do not name a serving lesson skill.",
          code: "invalid_skill_refs",
          invalidSkillRefs: outcome.invalidSkillRefs,
        });
      }
      const updated = outcome.row;

      await emitIepAudit({
        db,
        request: req,
        eventType: "IEP_GOAL_UPDATED",
        tenantId: goal.tenantId,
        learnerId: goal.learnerId,
        resourceId: goalId,
        resourceType: "sped_goal",
      });
      return reply.send(updated);
    },
  );

  app.post(
    "/api/iep/goals/:goalId/objectives",
    { schema: createIepObjectiveSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { goalId } = req.params as { goalId: string };
      const body = req.body as ObjectiveBody;

      const loaded = await loadGoalWithVersion(db, claims.tenantId ?? "", goalId);
      if (!loaded) return reply.status(404).send({ error: "Not found" });
      const { goal, version } = loaded;

      const access = await authorizeIepAction(req, reply, db, "section.author", { learnerId: goal.learnerId, planId: goal.planId });
      if (!access) return;

      if (!version || version.state !== "draft") {
        return reply.status(409).send({
          error: `Version is "${version?.state ?? "unknown"}" — objectives may only be added on a draft version.`,
          code: "version_not_draft",
        });
      }
      const links = iepObjectiveLinksSchema.safeParse({ skillRefs: body.skillRefs, standardRefs: body.standardRefs });
      if (!links.success) return reply.status(400).send({ error: "Invalid objective links", code: "invalid_objective_links" });

      const goalStoredSkillRefs = Array.isArray(goal.skillRefs) ? (goal.skillRefs as SkillRefInput[]) : [];
      const invalidObjectiveSkills = findInvalidNewSkillRefs(links.data.skillRefs, goalStoredSkillRefs);
      if (invalidObjectiveSkills.length > 0) {
        return reply.status(400).send({
          error: "One or more skill references do not name a serving lesson skill.",
          code: "invalid_skill_refs",
          invalidSkillRefs: invalidObjectiveSkills,
        });
      }

      const objective = await db.transaction(async (tx) => {
        // Version row first, then the goal row, as the goal PATCH does. Today
        // the insert's foreign-key check on the version happens to block first;
        // taking the lock explicitly keeps the order from resting on that
        // (#607 review).
        await holdDraftVersion(tx, version.id);
        const [row] = await tx
          .insert(spedObjectives)
          .values({
            tenantId: goal.tenantId,
            districtId: goal.districtId,
            schoolId: goal.schoolId,
            learnerId: goal.learnerId,
            planId: goal.planId,
            versionId: goal.versionId,
            goalId,
            statement: body.statement,
            sequence: body.sequence,
            criterion: body.criterion,
            targetDate: body.targetDate,
            standardRefs: links.data.standardRefs ?? [],
            skillRefs: links.data.skillRefs ?? [],
            createdBy: claims.sub,
            source: "human_entry",
          })
          .returning();
        await refreshContentHash(tx, version.id);
        return row!;
      });

      await emitIepAudit({
        db,
        request: req,
        eventType: "IEP_OBJECTIVE_CREATED",
        tenantId: goal.tenantId,
        learnerId: goal.learnerId,
        resourceId: objective.id,
        resourceType: "sped_objective",
      });
      return reply.status(201).send(objective);
    },
  );

  app.get(
    "/api/iep/goals/:goalId/objectives",
    { schema: listIepGoalObjectivesSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { goalId } = req.params as { goalId: string };
      const loaded = await loadGoalWithVersion(db, claims.tenantId ?? "", goalId);
      if (!loaded) return reply.status(404).send({ error: "Not found" });

      const access = await requireStaffOnLearner(db, claims, loaded.goal.learnerId, "iep_objective_list", {
        supportReason: supportReasonFrom(req),
      });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });

      const rows = await db
        .select()
        .from(spedObjectives)
        .where(eq(spedObjectives.goalId, goalId))
        .orderBy(asc(spedObjectives.sequence));
      return reply.send(rows);
    },
  );

  app.post(
    "/api/iep/goals/:goalId/measurement-plans",
    { schema: createIepMeasurementPlanSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { goalId } = req.params as { goalId: string };
      const body = req.body as MeasurementPlanBody;

      const loaded = await loadGoalWithVersion(db, claims.tenantId ?? "", goalId);
      if (!loaded) return reply.status(404).send({ error: "Not found" });
      const { goal, version } = loaded;

      const access = await authorizeIepAction(req, reply, db, "section.author", { learnerId: goal.learnerId, planId: goal.planId });
      if (!access) return;

      if (!version || version.state !== "draft") {
        return reply.status(409).send({
          error: `Version is "${version?.state ?? "unknown"}" — measurement plans may only change on a draft version.`,
          code: "version_not_draft",
        });
      }

      const [maxRow] = await db
        .select({ max: max(spedMeasurementPlans.planVersion) })
        .from(spedMeasurementPlans)
        .where(eq(spedMeasurementPlans.goalId, goalId));
      const planVersion = (maxRow?.max ?? 0) + 1;

      // Validate against the frozen contracts gate BEFORE persisting —
      // structurally impossible to store a plan that fails its own
      // decision-rule/unit/window invariants.
      const candidate: IepGoalMeasurementPlan = {
        id: crypto.randomUUID(),
        tenantId: goal.tenantId,
        districtId: goal.districtId,
        schoolId: goal.schoolId,
        learnerId: goal.learnerId,
        planId: goal.planId,
        versionId: goal.versionId,
        goalId,
        objectiveId: body.objectiveId,
        planVersion,
        skillRefs: body.skillRefs ?? [],
        standardRefs: body.standardRefs ?? [],
        instrument: body.instrument,
        metricType: body.metricType as IepGoalMeasurementPlan["metricType"],
        unit: body.unit,
        direction: body.direction,
        baseline: body.baseline,
        target: body.target,
        expectedTrajectory: body.expectedTrajectory ?? [],
        decisionRule: body.decisionRule,
        cadence: body.cadence,
        settings: body.settings ?? [],
        responsibleCollector: body.responsibleCollector,
        minimumObservations: body.minimumObservations,
        channels: body.channels,
        generalizationSettings: body.generalizationSettings ?? [],
        maintenanceIntervalDays: body.maintenanceIntervalDays,
        dataQualityRules: body.dataQualityRules ?? [],
        approvedByTeamAt: body.approvedByTeamAt,
        effectivePeriod: body.effectivePeriod,
        dataClassification: "iep_legal_record",
        retentionClass: "legal_record_retention",
        createdAt: new Date().toISOString(),
        createdBy: claims.sub,
        source: "human_entry",
      };
      const issues = validateMeasurementPlan(candidate);
      if (issues.length > 0) {
        return reply.status(400).send({ error: "Measurement plan failed validation.", code: "invalid_plan", issues });
      }
      const goalStoredSkillRefs = Array.isArray(goal.skillRefs) ? (goal.skillRefs as SkillRefInput[]) : [];
      const invalidPlanSkills = findInvalidNewSkillRefs(body.skillRefs, goalStoredSkillRefs);
      if (invalidPlanSkills.length > 0) {
        return reply.status(400).send({
          error: "One or more skill references do not name a serving lesson skill.",
          code: "invalid_skill_refs",
          invalidSkillRefs: invalidPlanSkills,
        });
      }

      const plan = await db.transaction(async (tx) => {
        // Version row first, then the goal row, as the goal PATCH does. Today
        // the insert's foreign-key check on the version happens to block first;
        // taking the lock explicitly keeps the order from resting on that
        // (#607 review).
        await holdDraftVersion(tx, version.id);
        const [row] = await tx
          .insert(spedMeasurementPlans)
          .values({
            tenantId: goal.tenantId,
            districtId: goal.districtId,
            schoolId: goal.schoolId,
            learnerId: goal.learnerId,
            planId: goal.planId,
            versionId: goal.versionId,
            goalId,
            objectiveId: body.objectiveId,
            planVersion,
            skillRefs: body.skillRefs ?? [],
            standardRefs: body.standardRefs ?? [],
            instrument: body.instrument,
            metricType: body.metricType,
            unit: body.unit,
            direction: body.direction,
            baselineValue: body.baseline.value,
            baselineAsOf: body.baseline.asOf,
            baselineNote: body.baseline.note,
            targetValue: body.target.value,
            targetBy: body.target.by,
            targetNote: body.target.note,
            expectedTrajectory: body.expectedTrajectory ?? [],
            decisionRuleKind: body.decisionRule.kind,
            decisionRuleParams: body.decisionRule.params,
            cadencePeriod: body.cadence.period,
            cadencePerPeriod: body.cadence.perPeriod,
            settings: body.settings ?? [],
            responsibleCollectorId: body.responsibleCollector.personId,
            responsibleCollectorRole: body.responsibleCollector.role,
            minimumObservations: body.minimumObservations,
            channels: body.channels,
            generalizationSettings: body.generalizationSettings ?? [],
            maintenanceIntervalDays: body.maintenanceIntervalDays,
            dataQualityRules: body.dataQualityRules ?? [],
            approvedByTeamAt: body.approvedByTeamAt ? new Date(body.approvedByTeamAt) : undefined,
            effectiveStart: body.effectivePeriod.start,
            effectiveEnd: body.effectivePeriod.end,
            createdBy: claims.sub,
            source: "human_entry",
          })
          .returning();
        // The new plan version supersedes the goal's pointer immediately —
        // it is the CURRENT team-approved plan from this point on.
        await tx.update(spedGoals).set({ measurementPlanId: row!.id, updatedAt: new Date() }).where(eq(spedGoals.id, goalId));
        await refreshContentHash(tx, version.id);
        return row!;
      });

      await emitIepAudit({
        db,
        request: req,
        eventType: "IEP_MEASUREMENT_PLAN_CREATED",
        tenantId: goal.tenantId,
        learnerId: goal.learnerId,
        resourceId: plan.id,
        resourceType: "sped_measurement_plan",
        details: { goalId, planVersion },
      });
      return reply.status(201).send(plan);
    },
  );

  app.get(
    "/api/iep/goals/:goalId/measurement-plans",
    { schema: listIepGoalMeasurementPlansSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { goalId } = req.params as { goalId: string };
      const loaded = await loadGoalWithVersion(db, claims.tenantId ?? "", goalId);
      if (!loaded) return reply.status(404).send({ error: "Not found" });

      const access = await requireStaffOnLearner(db, claims, loaded.goal.learnerId, "iep_measurement_plan_list", {
        supportReason: supportReasonFrom(req),
      });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });

      const rows = await db
        .select()
        .from(spedMeasurementPlans)
        .where(eq(spedMeasurementPlans.goalId, goalId))
        .orderBy(desc(spedMeasurementPlans.planVersion));
      return reply.send(rows);
    },
  );
}
