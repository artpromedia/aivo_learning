/**
 * DV9 (TM6, DB-04): trial-by-trial data with prompt level. Staff who
 * implement the plan record trials for a learner; each trial keeps who
 * recorded it and where. The database derives the evidence kind: an adult
 * observation is observational, a prompted response is prompt-level, and only
 * an independent learner response counts toward accuracy. Trials are never
 * edited; a correction is a new row naming the one it corrects. The table has
 * FORCE ROW LEVEL SECURITY, so every query runs inside `withTenantContext`.
 */
import type { FastifyInstance } from "fastify";
import { and, desc, eq } from "drizzle-orm";
import { learnerTrialRecords, withTenantContext, type Database } from "@aivo/db";
import { PROMPT_LEVELS, TRIAL_RESPONSES, TRIAL_SETTINGS, TRIAL_SOURCES } from "@aivo/aivo-intelligence-contracts";
import { authenticate } from "../lib/auth.js";
import { authorizeIepAction } from "../lib/iep-actions.js";
import { emitIepAudit } from "../lib/audit.js";
import { inlineOperation } from "./schemas.js";

const obj = { type: "object", additionalProperties: true } as const;
const uuid = { type: "string", format: "uuid" } as const;
const ref = { type: "string", minLength: 1, maxLength: 160 } as const;
const trialSchema = {
  type: "object",
  required: ["sessionId", "trialIndex", "promptLevel", "response", "setting", "source"],
  additionalProperties: false,
  properties: {
    sessionId: ref,
    activityId: ref,
    planId: uuid,
    goalId: uuid,
    objectiveId: uuid,
    skillId: ref,
    taskAnalysisStepId: uuid,
    trialIndex: { type: "integer", minimum: 0, maximum: 10000 },
    promptLevel: { type: "string", enum: [...PROMPT_LEVELS] },
    response: { type: "string", enum: [...TRIAL_RESPONSES] },
    latencyMs: { type: "integer", minimum: 0, maximum: 3_600_000 },
    setting: { type: "string", enum: [...TRIAL_SETTINGS] },
    source: { type: "string", enum: [...TRIAL_SOURCES] },
    recordedAt: { type: "string", format: "date-time" },
    correctsId: uuid,
  },
} as const;

type TrialBody = {
  sessionId: string; activityId?: string; planId?: string; goalId?: string; objectiveId?: string; skillId?: string;
  taskAnalysisStepId?: string; trialIndex: number; promptLevel: string; response: string; latencyMs?: number;
  setting: string; source: string; recordedAt?: string; correctsId?: string;
};

export function registerTrialRoutes(app: FastifyInstance, db: Database): void {
  app.post(
    "/api/iep/learners/:learnerId/trials",
    {
      preHandler: authenticate,
      schema: {
        tags: ["Data collection"],
        operationId: inlineOperation("recordLearnerTrials"),
        summary: "Record one or more trials with prompt level for a learner",
        security: [{ bearerAuth: [] }],
        params: { type: "object", required: ["learnerId"], properties: { learnerId: uuid } },
        body: { type: "object", required: ["trials"], additionalProperties: false, properties: { trials: { type: "array", minItems: 1, maxItems: 200, items: trialSchema } } },
        response: { 201: obj, 400: obj, 403: obj, 409: obj },
      },
    },
    async (req, reply) => {
      const claims = req.auth!;
      const { learnerId } = req.params as { learnerId: string };
      const { trials } = req.body as { trials: TrialBody[] };
      const access = await authorizeIepAction(req, reply, db, "observation.create", { learnerId });
      if (!access) return;
      if (!access.learner) return reply.status(403).send({ error: "forbidden", code: "IEP_CAPABILITY_REQUIRED" });
      const tenantId = access.learner.tenantId;
      const now = new Date();
      let rows;
      try {
        rows = await withTenantContext(db, tenantId, (tx) => tx
          .insert(learnerTrialRecords)
          .values(
            trials.map((t) => ({
              tenantId,
              learnerId,
              sessionId: t.sessionId,
              activityId: t.activityId ?? null,
              planId: t.planId ?? null,
              goalId: t.goalId ?? null,
              objectiveId: t.objectiveId ?? null,
              skillId: t.skillId ?? null,
              taskAnalysisStepId: t.taskAnalysisStepId ?? null,
              trialIndex: t.trialIndex,
              promptLevel: t.promptLevel,
              response: t.response,
              latencyMs: t.latencyMs ?? null,
              setting: t.setting,
              source: t.source,
              recorderRole: String(claims.role).toLowerCase(),
              recordedBy: claims.sub,
              recordedAt: t.recordedAt ? new Date(t.recordedAt) : now,
              correctsId: t.correctsId ?? null,
            })),
          )
          .returning({ id: learnerTrialRecords.id, evidenceKind: learnerTrialRecords.evidenceKind, trialIndex: learnerTrialRecords.trialIndex }));
      } catch (err) {
        const code = (err as { code?: string; cause?: { code?: string } }).code ?? (err as { cause?: { code?: string } }).cause?.code;
        if (code === "23505") return reply.status(409).send({ error: "trial_already_recorded", detail: "A trial with this session and index, or a correction of this trial, already exists." });
        if (code === "23503" || code === "23514") return reply.status(400).send({ error: "invalid_trial_reference" });
        throw err;
      }
      await emitIepAudit({ db, request: req, eventType: "IEP_TRIALS_RECORDED", tenantId, learnerId, details: { count: rows.length } });
      return reply.status(201).send({ trials: rows });
    },
  );

  app.get(
    "/api/iep/learners/:learnerId/trials",
    {
      preHandler: authenticate,
      schema: {
        tags: ["Data collection"],
        operationId: inlineOperation("listLearnerTrials"),
        summary: "List a learner's recorded trials, newest first",
        security: [{ bearerAuth: [] }],
        params: { type: "object", required: ["learnerId"], properties: { learnerId: uuid } },
        querystring: { type: "object", additionalProperties: false, properties: { goalId: uuid, objectiveId: uuid, limit: { type: "integer", minimum: 1, maximum: 500 } } },
        response: { 200: obj, 403: obj },
      },
    },
    async (req, reply) => {
      const { learnerId } = req.params as { learnerId: string };
      const q = req.query as { goalId?: string; objectiveId?: string; limit?: number };
      const access = await authorizeIepAction(req, reply, db, "implementation.read", { learnerId });
      if (!access) return;
      if (!access.learner) return reply.status(403).send({ error: "forbidden", code: "IEP_CAPABILITY_REQUIRED" });
      const conds = [eq(learnerTrialRecords.tenantId, access.learner.tenantId), eq(learnerTrialRecords.learnerId, learnerId)];
      if (q.goalId) conds.push(eq(learnerTrialRecords.goalId, q.goalId));
      if (q.objectiveId) conds.push(eq(learnerTrialRecords.objectiveId, q.objectiveId));
      const rows = await withTenantContext(db, access.learner.tenantId, (tx) =>
        tx.select().from(learnerTrialRecords).where(and(...conds)).orderBy(desc(learnerTrialRecords.recordedAt)).limit(q.limit ?? 200),
      );
      await emitIepAudit({ db, request: req, eventType: "IEP_TRIALS_READ", tenantId: access.learner.tenantId, learnerId, details: { count: rows.length } });
      reply.header("cache-control", "private, no-store");
      return { trials: rows };
    },
  );
}
