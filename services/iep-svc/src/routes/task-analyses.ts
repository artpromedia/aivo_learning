/**
 * DV9 (TM6, DB-05): a learner's task analysis, the case manager's ordered
 * steps for one skill taught by forward, backward or total-task chaining.
 * Steps are fixed once written; a different sequence is a new analysis, and
 * the old one is retired. Trials name a step through `taskAnalysisStepId`
 * (routes/trials.ts). Both tables have FORCE ROW LEVEL SECURITY, so every
 * query runs inside `withTenantContext`.
 */
import type { FastifyInstance } from "fastify";
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { spedTaskAnalyses, spedTaskAnalysisSteps, withTenantContext, type Database } from "@aivo/db";
import { authenticate } from "../lib/auth.js";
import { authorizeIepAction } from "../lib/iep-actions.js";
import { emitIepAudit } from "../lib/audit.js";
import { inlineOperation } from "./schemas.js";

const obj = { type: "object", additionalProperties: true } as const;
const uuid = { type: "string", format: "uuid" } as const;
const learnerParams = { type: "object", required: ["learnerId"], properties: { learnerId: uuid } } as const;

type CreateBody = {
  planId?: string;
  goalId?: string;
  title: string;
  chaining: "forward" | "backward" | "total";
  steps: Array<{ description: string; masteryCriterion?: string }>;
};

export function registerTaskAnalysisRoutes(app: FastifyInstance, db: Database): void {
  app.post(
    "/api/iep/learners/:learnerId/task-analyses",
    {
      preHandler: authenticate,
      schema: {
        tags: ["Data collection"],
        operationId: inlineOperation("createTaskAnalysis"),
        summary: "Create a task analysis with its ordered steps",
        security: [{ bearerAuth: [] }],
        params: learnerParams,
        body: {
          type: "object",
          required: ["title", "chaining", "steps"],
          additionalProperties: false,
          properties: {
            planId: uuid,
            goalId: uuid,
            title: { type: "string", minLength: 1, maxLength: 200 },
            chaining: { type: "string", enum: ["forward", "backward", "total"] },
            steps: {
              type: "array",
              minItems: 1,
              maxItems: 60,
              items: {
                type: "object",
                required: ["description"],
                additionalProperties: false,
                properties: {
                  description: { type: "string", minLength: 1, maxLength: 1000 },
                  masteryCriterion: { type: "string", minLength: 1, maxLength: 500 },
                },
              },
            },
          },
        },
        response: { 201: obj, 400: obj, 403: obj },
      },
    },
    async (req, reply) => {
      const claims = req.auth!;
      const { learnerId } = req.params as { learnerId: string };
      const body = req.body as CreateBody;
      const access = await authorizeIepAction(req, reply, db, "progress.draft", { learnerId });
      if (!access) return;
      if (!access.learner) return reply.status(403).send({ error: "forbidden", code: "IEP_CAPABILITY_REQUIRED" });
      const tenantId = access.learner.tenantId;
      const created = await withTenantContext(db, tenantId, async (tx) => {
        const [analysis] = await tx
          .insert(spedTaskAnalyses)
          .values({ tenantId, learnerId, planId: body.planId ?? null, goalId: body.goalId ?? null, title: body.title, chaining: body.chaining, createdBy: claims.sub })
          .returning();
        const steps = await tx
          .insert(spedTaskAnalysisSteps)
          .values(body.steps.map((s, i) => ({ tenantId, learnerId, taskAnalysisId: analysis!.id, position: i + 1, description: s.description, masteryCriterion: s.masteryCriterion ?? null })))
          .returning();
        return { ...analysis!, steps: steps.sort((a, b) => a.position - b.position) };
      });
      await emitIepAudit({ db, request: req, eventType: "IEP_TASK_ANALYSIS_CREATED", tenantId, learnerId, resourceType: "sped_task_analysis", resourceId: created.id, details: { steps: created.steps.length, chaining: body.chaining } });
      return reply.status(201).send(created);
    },
  );

  app.get(
    "/api/iep/learners/:learnerId/task-analyses",
    {
      preHandler: authenticate,
      schema: {
        tags: ["Data collection"],
        operationId: inlineOperation("listTaskAnalyses"),
        summary: "List a learner's current task analyses with their steps",
        security: [{ bearerAuth: [] }],
        params: learnerParams,
        response: { 200: obj, 403: obj },
      },
    },
    async (req, reply) => {
      const { learnerId } = req.params as { learnerId: string };
      const access = await authorizeIepAction(req, reply, db, "implementation.read", { learnerId });
      if (!access) return;
      if (!access.learner) return reply.status(403).send({ error: "forbidden", code: "IEP_CAPABILITY_REQUIRED" });
      const tenantId = access.learner.tenantId;
      const analyses = await withTenantContext(db, tenantId, async (tx) => {
        const rows = await tx
          .select()
          .from(spedTaskAnalyses)
          .where(and(eq(spedTaskAnalyses.tenantId, tenantId), eq(spedTaskAnalyses.learnerId, learnerId), isNull(spedTaskAnalyses.retiredAt)));
        if (rows.length === 0) return [];
        const steps = await tx
          .select()
          .from(spedTaskAnalysisSteps)
          .where(inArray(spedTaskAnalysisSteps.taskAnalysisId, rows.map((r) => r.id)))
          .orderBy(asc(spedTaskAnalysisSteps.position));
        return rows.map((r) => ({ ...r, steps: steps.filter((s) => s.taskAnalysisId === r.id) }));
      });
      await emitIepAudit({ db, request: req, eventType: "IEP_TASK_ANALYSES_READ", tenantId, learnerId, details: { count: analyses.length } });
      reply.header("cache-control", "private, no-store");
      return { taskAnalyses: analyses };
    },
  );

  app.post(
    "/api/iep/learners/:learnerId/task-analyses/:taskAnalysisId/retire",
    {
      preHandler: authenticate,
      schema: {
        tags: ["Data collection"],
        operationId: inlineOperation("retireTaskAnalysis"),
        summary: "Retire a task analysis; its steps and trials stay on record",
        security: [{ bearerAuth: [] }],
        params: { type: "object", required: ["learnerId", "taskAnalysisId"], properties: { learnerId: uuid, taskAnalysisId: uuid } },
        response: { 200: obj, 403: obj, 404: obj },
      },
    },
    async (req, reply) => {
      const { learnerId, taskAnalysisId } = req.params as { learnerId: string; taskAnalysisId: string };
      const access = await authorizeIepAction(req, reply, db, "progress.draft", { learnerId });
      if (!access) return;
      if (!access.learner) return reply.status(403).send({ error: "forbidden", code: "IEP_CAPABILITY_REQUIRED" });
      const tenantId = access.learner.tenantId;
      const [row] = await withTenantContext(db, tenantId, (tx) =>
        tx
          .update(spedTaskAnalyses)
          .set({ retiredAt: new Date() })
          .where(and(eq(spedTaskAnalyses.id, taskAnalysisId), eq(spedTaskAnalyses.tenantId, tenantId), eq(spedTaskAnalyses.learnerId, learnerId), isNull(spedTaskAnalyses.retiredAt)))
          .returning({ id: spedTaskAnalyses.id }),
      );
      if (!row) return reply.status(404).send({ error: "task_analysis_not_found" });
      await emitIepAudit({ db, request: req, eventType: "IEP_TASK_ANALYSIS_RETIRED", tenantId, learnerId, resourceType: "sped_task_analysis", resourceId: row.id });
      return { id: row.id, retired: true };
    },
  );
}
